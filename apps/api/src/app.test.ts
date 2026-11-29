import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { Accounts } from "./accounts.js";
import { Aria } from "./aria.js";
import { createApp } from "./app.js";
import { Notifier } from "./notify.js";
import { Store, seedDemo } from "./store.js";

const servers: Server[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
});

async function start(opts: { demo?: boolean; apiKey?: string } = {}) {
  const store = new Store();
  const accounts = new Accounts();
  const sent: string[] = [];
  const notifier = new Notifier({}, (id) => accounts.familyOf(id));
  store.events.alert = (_s, a) => sent.push(a.title);
  if (opts.demo) seedDemo(store);
  const app = createApp({ store, aria: new Aria(store, ""), accounts, notifier, demo: opts.demo, apiKey: opts.apiKey });
  const server = app.listen(0);
  servers.push(server);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (method: string, path: string, body?: unknown, token?: string) => {
    const res = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined };
  };
  return { call, store, accounts, sent, base };
}

describe("demo mode", () => {
  it("lets anyone reach the demo senior, and nobody else", async () => {
    const { call } = await start({ demo: true });
    expect((await call("GET", "/api/seniors/dorothy/today")).status).toBe(200);
    expect((await call("GET", "/api/seniors/someone-else/today")).status).toBe(401);
  });
  it("keeps the demo senior private when demo mode is off", async () => {
    const { call } = await start({ demo: false });
    expect((await call("GET", "/api/seniors/dorothy/today")).status).toBe(401);
  });
});

describe("family accounts", () => {
  it("signs up, sets up a senior, and only that family can see them", async () => {
    const { call } = await start();
    const sarah = (await call("POST", "/api/auth/signup", { name: "Sarah", email: "Sarah@Example.com", password: "correct horse" })).body;
    expect(sarah.token).toMatch(/^scs_/);
    const mum = await call("POST", "/api/seniors", { name: "Rose Patel", timeZone: "America/Chicago", familyContacts: [{ name: "Sarah", relation: "Daughter", phone: "+1 (555) 010-0123" }] }, sarah.token);
    expect(mum.status).toBe(201);
    expect(mum.body.preferredName).toBe("Rose");
    expect(mum.body.familyContacts[0].phone).toBe("+15550100123");

    const me = await call("GET", "/api/me", undefined, sarah.token);
    expect(me.body.seniors.map((s: { id: string }) => s.id)).toEqual([mum.body.id]);

    const stranger = (await call("POST", "/api/auth/signup", { name: "Eve", email: "eve@example.com", password: "password123" })).body;
    expect((await call("GET", `/api/seniors/${mum.body.id}/today`, undefined, stranger.token)).status).toBe(403);
  });

  it("rejects a wrong password and a duplicate email", async () => {
    const { call } = await start();
    await call("POST", "/api/auth/signup", { name: "Sarah", email: "s@example.com", password: "password123" });
    expect((await call("POST", "/api/auth/login", { email: "s@example.com", password: "nope-nope" })).status).toBe(401);
    expect((await call("POST", "/api/auth/login", { email: "S@example.com", password: "password123" })).status).toBe(200);
    expect((await call("POST", "/api/auth/signup", { name: "Again", email: "s@example.com", password: "password123" })).status).toBe(409);
  });

  it("signs out", async () => {
    const { call } = await start();
    const { token } = (await call("POST", "/api/auth/signup", { name: "Sarah", email: "s@example.com", password: "password123" })).body;
    await call("POST", "/api/auth/logout", undefined, token);
    expect((await call("GET", "/api/me", undefined, token)).status).toBe(401);
  });

  it("invites a second family member with a code that works once", async () => {
    const { call } = await start();
    const a = (await call("POST", "/api/auth/signup", { name: "Sarah", email: "a@example.com", password: "password123" })).body;
    const b = (await call("POST", "/api/auth/signup", { name: "Tom", email: "b@example.com", password: "password123" })).body;
    const senior = (await call("POST", "/api/seniors", { name: "Rose" }, a.token)).body;
    const { code } = (await call("POST", `/api/seniors/${senior.id}/invite`, {}, a.token)).body;
    expect((await call("POST", "/api/invites/accept", { code }, b.token)).status).toBe(200);
    expect((await call("GET", `/api/seniors/${senior.id}/today`, undefined, b.token)).status).toBe(200);
    expect((await call("POST", "/api/invites/accept", { code }, b.token)).status).toBe(400);
  });
});

describe("pairing the senior's phone", () => {
  it("trades a 6-digit code for a phone token limited to that senior", async () => {
    const { call } = await start();
    const fam = (await call("POST", "/api/auth/signup", { name: "Sarah", email: "a@example.com", password: "password123" })).body;
    const rose = (await call("POST", "/api/seniors", { name: "Rose" }, fam.token)).body;
    const other = (await call("POST", "/api/seniors", { name: "Arthur" }, fam.token)).body;
    const { code } = (await call("POST", `/api/seniors/${rose.id}/pairing-code`, {}, fam.token)).body;
    expect(code).toMatch(/^\d{6}$/);

    const paired = await call("POST", "/api/pair", { code: `${code.slice(0, 3)} ${code.slice(3)}`, deviceName: "Rose's iPhone" });
    expect(paired.status).toBe(201);
    expect(paired.body.seniorId).toBe(rose.id);
    const phone = paired.body.token;

    expect((await call("GET", `/api/seniors/${rose.id}/today`, undefined, phone)).status).toBe(200);
    expect((await call("POST", `/api/seniors/${rose.id}/chat`, { message: "I feel good today" }, phone)).status).toBe(200);
    expect((await call("GET", `/api/seniors/${other.id}/today`, undefined, phone)).status).toBe(403);
    // The phone can't change the care plan.
    expect((await call("POST", `/api/seniors/${rose.id}/medicines`, { name: "X", time: "08:00" }, phone)).status).toBe(403);
    // The code only works once.
    expect((await call("POST", "/api/pair", { code })).status).toBe(400);

    const fam2 = (await call("GET", `/api/seniors/${rose.id}/family`, undefined, fam.token)).body;
    expect(fam2.phones).toHaveLength(1);
    await call("DELETE", `/api/seniors/${rose.id}/phones/${fam2.phones[0].id}`, undefined, fam.token);
    expect((await call("GET", `/api/seniors/${rose.id}/today`, undefined, phone)).status).toBe(401);
  });
});

describe("care plan", () => {
  it("adds, edits and removes medicines and visits", async () => {
    const { call } = await start();
    const fam = (await call("POST", "/api/auth/signup", { name: "Sarah", email: "a@example.com", password: "password123" })).body;
    const rose = (await call("POST", "/api/seniors", { name: "Rose" }, fam.token)).body;
    const base = `/api/seniors/${rose.id}`;
    expect((await call("POST", `${base}/medicines`, { name: "Aspirin", time: "8am" }, fam.token)).status).toBe(400);
    const med = (await call("POST", `${base}/medicines`, { name: "Aspirin", dose: "75 mg", instructions: "with food", time: "08:00" }, fam.token)).body;
    await call("PATCH", `${base}/medicines/${med.id}`, { time: "09:30" }, fam.token);
    let today = (await call("GET", `${base}/today`, undefined, fam.token)).body;
    expect(today.medications[0].time).toBe("09:30");
    await call("DELETE", `${base}/medicines/${med.id}`, undefined, fam.token);

    const when = new Date(Date.now() + 86_400_000).toISOString();
    const visit = (await call("POST", `${base}/appointments`, { title: "Eye test", emoji: "👓", when }, fam.token)).body;
    today = (await call("GET", `${base}/today`, undefined, fam.token)).body;
    expect(today.medications).toHaveLength(0);
    expect(today.appointments.map((a: { id: string }) => a.id)).toEqual([visit.id]);
  });

  it("raises an urgent alert on 'I need help' and lets the family mark it handled", async () => {
    const { call, sent } = await start();
    const fam = (await call("POST", "/api/auth/signup", { name: "Sarah", email: "a@example.com", password: "password123" })).body;
    const rose = (await call("POST", "/api/seniors", { name: "Rose" }, fam.token)).body;
    const alert = (await call("POST", `/api/seniors/${rose.id}/help`, {}, fam.token)).body;
    expect(sent).toEqual([`Rose pressed "I need help"`]);
    const resolved = (await call("POST", `/api/seniors/${rose.id}/alerts/${alert.id}/resolve`, {}, fam.token)).body;
    expect(resolved.resolvedBy).toBe("Sarah");
  });
});

describe("roles and check-ins", () => {
  it("a senior can sign up and manage their own care", async () => {
    const { call } = await start();
    const rose = (await call("POST", "/api/auth/signup", { name: "Rose Patel", email: "rose@example.com", password: "correct horse", role: "senior", preferredName: "Rosie" })).body;
    expect(rose.user.role).toBe("senior");
    expect(rose.seniorId).toBeTruthy();
    const me = (await call("GET", "/api/me", undefined, rose.token)).body;
    expect(me.seniors.map((s: { id: string }) => s.id)).toEqual([rose.seniorId]);
    expect(me.seniors[0].preferredName).toBe("Rosie");
    expect((await call("POST", `/api/seniors/${rose.seniorId}/medicines`, { name: "Aspirin", dose: "75mg", instructions: "With food", time: "08:00" }, rose.token)).status).toBe(201);
    const checkin = await call("POST", `/api/seniors/${rose.seniorId}/checkins`, { mood: "cheerful", note: "Slept well" }, rose.token);
    expect(checkin.status).toBe(201);
    expect(checkin.body.text).toBe('Checked in, feeling cheerful: "Slept well"');
    const byCarer = await call("POST", `/api/seniors/${rose.seniorId}/checkins`, { mood: "tired", note: "Short walk only", by: "Maria" }, rose.token);
    expect(byCarer.body.text).toBe('Maria (caregiver) checked in for Rosie, feeling tired: "Short walk only"');
  });

  it("a caregiver logs how the senior feels, and the mood shows on today", async () => {
    const { call } = await start();
    const sarah = (await call("POST", "/api/auth/signup", { name: "Sarah", email: "sarah@example.com", password: "correct horse" })).body;
    expect(sarah.user.role).toBe("caregiver");
    expect(sarah.seniorId).toBeUndefined();
    const mum = (await call("POST", "/api/seniors", { name: "Rose Patel" }, sarah.token)).body;
    expect((await call("POST", `/api/seniors/${mum.id}/checkins`, { mood: "grumpy" }, sarah.token)).status).toBe(400);
    const c = await call("POST", `/api/seniors/${mum.id}/checkins`, { mood: "tired", note: "Knee is sore today" }, sarah.token);
    expect(c.body.text).toBe('Sarah checked in with Rose, feeling tired: "Knee is sore today"');
    const today = (await call("GET", `/api/seniors/${mum.id}/today`, undefined, sarah.token)).body;
    expect(today.mood).toEqual({ mood: "tired", note: "Knee is sore today" });
    const stranger = (await call("POST", "/api/auth/signup", { name: "Eve", email: "eve@example.com", password: "correct horse" })).body;
    expect((await call("POST", `/api/seniors/${mum.id}/checkins`, { mood: "calm" }, stranger.token)).status).toBe(403);
  });
});

describe("forgotten password", () => {
  it("resets with the code, signs out old sessions, and limits guesses", async () => {
    const { call, accounts } = await start();
    const old = (await call("POST", "/api/auth/signup", { name: "Sam", email: "sam@example.com", password: "first password" })).body;
    // Unknown emails get the same answer.
    expect((await call("POST", "/api/auth/forgot", { email: "nobody@example.com" })).body).toEqual({ ok: true, delivery: "server-log" });
    const reset = accounts.startReset("SAM@example.com")!;
    expect(reset.code).toMatch(/^\d{6}$/);
    const wrong = reset.code === "000000" ? "111111" : "000000";
    expect((await call("POST", "/api/auth/reset", { email: "sam@example.com", code: wrong, password: "second password" })).status).toBe(400);
    const ok = await call("POST", "/api/auth/reset", { email: "sam@example.com", code: reset.code, password: "second password" });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toMatch(/^scs_/);
    expect((await call("GET", "/api/me", undefined, old.token)).status).toBe(401);
    expect((await call("POST", "/api/auth/login", { email: "sam@example.com", password: "second password" })).status).toBe(200);
    // The code works once.
    expect((await call("POST", "/api/auth/reset", { email: "sam@example.com", code: reset.code, password: "third password" })).status).toBe(400);
    // Five wrong guesses use up a code.
    const again = accounts.startReset("sam@example.com")!;
    const miss = again.code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) await call("POST", "/api/auth/reset", { email: "sam@example.com", code: miss, password: "third password" });
    expect((await call("POST", "/api/auth/reset", { email: "sam@example.com", code: again.code, password: "third password" })).status).toBe(400);
  });
});
