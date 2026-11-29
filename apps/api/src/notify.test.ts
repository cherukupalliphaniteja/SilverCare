import { describe, expect, it } from "vitest";
import type { FamilyAlert, Senior } from "@silvercare/shared";
import { Notifier } from "./notify.js";

const senior: Senior = {
  id: "rose",
  name: "Rose Patel",
  preferredName: "Rose",
  familyContacts: [
    { name: "Sarah", relation: "Daughter", phone: "+15550100123" },
    { name: "Tom", relation: "Son", phone: "+15550100124", textAlerts: false },
  ],
};
const alert: FamilyAlert = { id: "a1", at: new Date().toISOString(), level: "urgent", emoji: "🆘", title: 'Rose pressed "I need help"', detail: "Please call Rose now." };
const family = () => [{ id: "u1", name: "Sarah", email: "sarah@example.com" }];

function fakeFetch() {
  const calls: { url: string; body: string }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body) });
    return new Response("{}", { status: 200 });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe("Notifier", () => {
  it("only uses the channels that are set up", async () => {
    const { f, calls } = fakeFetch();
    const n = new Notifier({}, family, f, async () => ({}) as never);
    expect(n.channels).toEqual({ push: true, email: false, text: false });
    expect(await n.send(senior, alert)).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("emails the family and texts contacts who want texts", async () => {
    const { f, calls } = fakeFetch();
    const n = new Notifier(
      { resendApiKey: "re_test", emailFrom: "SilverCare <a@b.c>", twilio: { accountSid: "AC1", authToken: "t", from: "+15550000000" } },
      family,
      f,
    );
    const reached = await n.send(senior, alert);
    expect(reached.sort()).toEqual(["Sarah (email)", "Sarah (text)"]);
    expect(calls.find((c) => c.url.includes("resend"))?.body).toContain("sarah@example.com");
    const sms = calls.find((c) => c.url.includes("twilio"))!;
    expect(new URLSearchParams(sms.body).get("To")).toBe("+15550100123");
  });

  it("sends browser notifications to subscribed family and forgets dead subscriptions", async () => {
    const pushed: string[] = [];
    let gone = false;
    const n = new Notifier({}, family, fakeFetch().f, (async (sub: { endpoint: string }) => {
      if (gone) throw Object.assign(new Error("gone"), { statusCode: 410 });
      pushed.push(sub.endpoint);
      return {};
    }) as never);
    n.subscribe("u1", { endpoint: "https://push.example.com/abc", keys: { p256dh: "k", auth: "a" } });
    n.subscribe("stranger", { endpoint: "https://push.example.com/xyz", keys: { p256dh: "k", auth: "a" } });
    expect(await n.send(senior, alert)).toEqual(["Sarah (notification)"]);
    expect(pushed).toEqual(["https://push.example.com/abc"]);
    gone = true;
    await n.send(senior, alert);
    expect(n.hasPush("u1")).toBe(false);
  });
});
