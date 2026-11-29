import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { MOODS, MOOD_EMOJI, type FamilyContact, type HealthMetrics, type MedicineInput, type Mood, type ServerInfo } from "@silvercare/shared";
import { AuthError, publicUser, type Accounts, type UserRecord } from "./accounts.js";
import { Aria } from "./aria.js";
import type { Notifier } from "./notify.js";
import { DEMO_SENIOR_ID, NotFoundError, isClockTime, isTimeZone, type Store } from "./store.js";

export interface AppOptions {
  store: Store;
  aria: Aria;
  accounts: Accounts;
  notifier: Notifier;
  /** Optional admin key: a request with it in x-silvercare-key can reach every senior. */
  apiKey?: string;
  /** Demo mode: the demo senior can be reached without signing in. Never on with a database. */
  demo?: boolean;
  /** Browser origins allowed to call the API (the dashboard calls it from its server, so usually none). */
  corsOrigins?: string[];
}

/** Who is making a request. */
type Caller =
  | { kind: "admin" }
  | { kind: "family"; user: UserRecord }
  | { kind: "phone"; seniorId: string }
  | { kind: "guest" };

class BadRequest extends Error {}

const str = (v: unknown, max = 200): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;

function need(v: unknown, field: string, max = 200): string {
  const s = str(v, max);
  if (!s) throw new BadRequest(`Please fill in ${field}.`);
  return s;
}

function phone(v: unknown): string | undefined {
  const s = str(v, 30);
  if (!s) return undefined;
  const clean = s.replace(/[\s().-]/g, "");
  if (!/^\+?\d{7,15}$/.test(clean)) throw new BadRequest(`"${s}" doesn't look like a phone number. Use the full number, like +15551234567.`);
  return clean;
}

function contacts(v: unknown): FamilyContact[] {
  if (!Array.isArray(v)) throw new BadRequest("familyContacts must be a list.");
  return v.slice(0, 10).map((c) => ({
    name: need(c?.name, "the contact's name", 60),
    relation: str(c?.relation, 40) ?? "Family",
    phone: phone(c?.phone) ?? "",
    textAlerts: c?.textAlerts !== false,
  }));
}

function medicine(body: Record<string, unknown>, partial = false): Partial<MedicineInput> {
  const out: Partial<MedicineInput> = {};
  if (!partial || body.name !== undefined) out.name = need(body.name, "the medicine name", 60);
  if (!partial || body.dose !== undefined) out.dose = str(body.dose, 40) ?? "";
  if (!partial || body.instructions !== undefined) out.instructions = str(body.instructions, 120) ?? "";
  if (!partial || body.time !== undefined) {
    if (!isClockTime(body.time)) throw new BadRequest("The time must look like 08:00 or 20:30.");
    out.time = body.time;
  }
  return out;
}

/** A small in-memory limiter for sign-in and pairing attempts. */
function limiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; until: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const h = hits.get(key);
    if (!h || h.until < now) hits.set(key, { n: 1, until: now + windowMs });
    else if (++h.n > max) {
      res.status(429).json({ error: "Too many tries. Please wait a few minutes and try again." });
      return;
    }
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
    next();
  };
}

export function createApp({ store, aria, accounts, notifier, apiKey, demo = false, corsOrigins = [] }: AppOptions) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(cors({ origin: corsOrigins.length ? corsOrigins : false }));
  app.use(express.json({ limit: "64kb" }));

  const authLimit = limiter(20, 15 * 60_000);

  app.get("/health", (_req, res) => {
    const info: ServerInfo = {
      ok: true,
      aria: aria.live ? "claude" : "scripted",
      demo,
      channels: notifier.channels,
      vapidPublicKey: notifier.vapidPublicKey,
    };
    res.json(info);
  });

  // ---- Who is calling ------------------------------------------------------

  app.use("/api", (req, res, next) => {
    let caller: Caller = { kind: "guest" };
    const bearer = req.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (apiKey && req.get("x-silvercare-key") === apiKey) caller = { kind: "admin" };
    else if (bearer?.startsWith("scs_")) {
      const user = accounts.userForToken(bearer);
      if (user) caller = { kind: "family", user };
    } else if (bearer?.startsWith("scd_")) {
      const device = accounts.deviceForToken(bearer);
      if (device) caller = { kind: "phone", seniorId: device.seniorId };
    }
    if (bearer && caller.kind === "guest") {
      res.status(401).json({ error: "Your sign-in has expired. Please sign in again.", code: "signed_out" });
      return;
    }
    res.locals.caller = caller;
    next();
  });

  const caller = (res: Response): Caller => res.locals.caller as Caller;

  const family = (res: Response): UserRecord => {
    const c = caller(res);
    if (c.kind !== "family") throw new AuthError("Please sign in.");
    return c.user;
  };

  /** The senior in the URL, if this caller may see them. */
  const seniorFor = (req: Request, res: Response, opts: { familyOnly?: boolean } = {}): string => {
    const id = String(req.params.seniorId);
    const c = caller(res);
    const allowed =
      c.kind === "admin" ||
      (c.kind === "family" && c.user.seniorIds.includes(id)) ||
      (!opts.familyOnly && c.kind === "phone" && c.seniorId === id) ||
      (!opts.familyOnly && c.kind === "guest" && demo && id === DEMO_SENIOR_ID);
    if (!allowed) {
      if (c.kind === "guest") throw new AuthError("Please sign in.", 401);
      throw new AuthError("You don't have access to this person.", 403);
    }
    if (!store.has(id)) throw new NotFoundError(`No senior with id ${id}`);
    return id;
  };

  // ---- Family accounts -----------------------------------------------------

  /**
   * Sign up as a caregiver (the default) or as a senior. A senior gets their own
   * care profile straight away, so they can add medicines and check-ins themselves.
   */
  app.post("/api/auth/signup", authLimit, async (req, res) => {
    const b = req.body ?? {};
    const role = b.role === "senior" ? "senior" : "caregiver";
    if (role === "senior" && b.timeZone !== undefined && b.timeZone !== "" && !isTimeZone(b.timeZone)) throw new BadRequest("Unknown time zone.");
    const result = await accounts.signUp(String(b.name ?? ""), String(b.email ?? ""), String(b.password ?? ""), role);
    let seniorId: string | undefined;
    if (role === "senior") {
      const senior = store.createSenior({
        name: result.user.name,
        preferredName: str(b.preferredName, 40),
        timeZone: b.timeZone || undefined,
        familyContacts: [],
      });
      accounts.grant(result.user.id, senior.id);
      store.addTimeline(senior.id, "🌱", `${senior.preferredName} started using SilverCare.`);
      seniorId = senior.id;
    }
    res.status(201).json({ ...result, seniorId });
  });

  app.post("/api/auth/login", authLimit, async (req, res) => {
    const b = req.body ?? {};
    res.json(await accounts.signIn(String(b.email ?? ""), String(b.password ?? "")));
  });

  /**
   * Forgot password: emails a 6-digit code. Always answers the same way, so it
   * doesn't reveal which emails have accounts. Without email set up (testing),
   * the code is written to the server log instead.
   */
  app.post("/api/auth/forgot", authLimit, async (req, res) => {
    const email = String(req.body?.email ?? "");
    const reset = accounts.startReset(email);
    let delivery: "email" | "server-log" = notifier.channels.email ? "email" : "server-log";
    if (reset) {
      const text = [
        `Hello ${reset.user.name},`,
        "",
        `Your SilverCare code to reset your password is: ${reset.code}`,
        "",
        "It works for 30 minutes. If you didn't ask for this, you can ignore this email.",
      ].join("\n");
      try {
        const sent = await notifier.sendEmail(reset.user.email, "Your SilverCare password reset code", text);
        if (!sent) {
          delivery = "server-log";
          console.log(`[reset] Email isn't set up (RESEND_API_KEY), so here is the reset code for ${reset.user.email}: ${reset.code}`);
        }
      } catch (err) {
        console.error(`[reset] email to ${reset.user.email} failed: ${(err as Error).message}`);
      }
    }
    res.json({ ok: true, delivery });
  });

  app.post("/api/auth/reset", authLimit, async (req, res) => {
    const b = req.body ?? {};
    res.json(await accounts.finishReset(String(b.email ?? ""), String(b.code ?? ""), String(b.password ?? "")));
  });

  app.post("/api/auth/logout", (req, res) => {
    const bearer = req.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (bearer) accounts.signOut(bearer);
    res.status(204).end();
  });

  app.get("/api/me", (_req, res) => {
    const user = family(res);
    res.json({
      user: publicUser(user),
      seniors: user.seniorIds.filter((id) => store.has(id)).map((id) => store.senior(id)),
      pushOn: notifier.hasPush(user.id),
    });
  });

  app.post("/api/me/push", (req, res) => {
    const user = family(res);
    try {
      notifier.subscribe(user.id, req.body?.subscription);
    } catch (err) {
      throw new BadRequest((err as Error).message);
    }
    res.status(204).end();
  });

  app.delete("/api/me/push", (req, res) => {
    notifier.unsubscribe(family(res).id, String(req.body?.endpoint ?? ""));
    res.status(204).end();
  });

  /** A family member sets up the person they care for. */
  app.post("/api/seniors", (req, res) => {
    const c = caller(res);
    if (c.kind !== "family" && c.kind !== "admin") throw new AuthError("Please sign in.");
    const b = req.body ?? {};
    if (b.timeZone !== undefined && !isTimeZone(b.timeZone)) throw new BadRequest("Unknown time zone.");
    const senior = store.createSenior({
      name: need(b.name, "their name", 80),
      preferredName: str(b.preferredName, 40),
      phone: phone(b.phone),
      timeZone: b.timeZone,
      familyContacts: b.familyContacts !== undefined ? contacts(b.familyContacts) : [],
    });
    if (c.kind === "family") accounts.grant(c.user.id, senior.id);
    store.addTimeline(senior.id, "🌱", `${c.kind === "family" ? c.user.name : "Someone"} set up SilverCare for ${senior.preferredName}.`);
    res.status(201).json(senior);
  });

  app.post("/api/invites/accept", authLimit, (req, res) => {
    const user = family(res);
    const seniorId = accounts.acceptInvite(user.id, String(req.body?.code ?? ""));
    store.addTimeline(seniorId, "👋", `${user.name} joined the family on SilverCare.`);
    res.json(store.senior(seniorId));
  });

  /** The senior's phone trades a pairing code for its own sign-in. */
  app.post("/api/pair", authLimit, (req, res) => {
    const { token, seniorId } = accounts.pairDevice(String(req.body?.code ?? ""), String(req.body?.deviceName ?? "Phone"));
    store.addTimeline(seniorId, "📱", `${store.senior(seniorId).preferredName}'s phone is connected.`);
    res.status(201).json({ token, seniorId, preferredName: store.senior(seniorId).preferredName });
  });

  // ---- Senior: shared by family and the senior's phone -----------------------

  app.get("/api/seniors", (_req, res) => {
    if (caller(res).kind !== "admin") throw new AuthError("Only the admin key can list everyone.", 403);
    res.json(store.listSeniors());
  });

  app.get("/api/seniors/:seniorId/today", (req, res) => {
    res.json(store.today(seniorFor(req, res)));
  });

  app.post("/api/seniors/:seniorId/chat", async (req, res) => {
    const id = seniorFor(req, res);
    const text = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!text) throw new BadRequest("Send { message: string }.");
    if (text.length > 2000) throw new BadRequest("Message is too long.");
    res.json(await aria.chat(id, text));
  });

  app.post("/api/seniors/:seniorId/medications/:doseId/taken", (req, res) => {
    const dose = store.markTaken(seniorFor(req, res), String(req.params.doseId));
    if (!dose) {
      res.status(404).json({ error: "No untaken dose with that id today." });
      return;
    }
    res.json(dose);
  });

  app.post("/api/seniors/:seniorId/health", (req, res) => {
    const id = seniorFor(req, res);
    const body = req.body ?? {};
    const metrics: HealthMetrics = {};
    const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined);
    if (num(body.steps, 200_000) !== undefined) metrics.steps = Math.round(body.steps);
    if (num(body.heartRate, 300) !== undefined) metrics.heartRate = Math.round(body.heartRate);
    if (num(body.sleepMinutes, 24 * 60) !== undefined) metrics.sleepMinutes = Math.round(body.sleepMinutes);
    if (num(body.bloodPressure?.systolic, 300) !== undefined && num(body.bloodPressure?.diastolic, 200) !== undefined) {
      metrics.bloodPressure = { systolic: Math.round(body.bloodPressure.systolic), diastolic: Math.round(body.bloodPressure.diastolic) };
    }
    if (typeof body.source === "string") metrics.source = body.source.slice(0, 60);
    res.json(store.updateHealth(id, metrics));
  });

  /**
   * How the loved one is feeling. Logged by the loved one, by the caregiver who is
   * with them (on the loved one's account or phone, with "by" set to their name),
   * or by family after a call.
   */
  app.post("/api/seniors/:seniorId/checkins", (req, res) => {
    const id = seniorFor(req, res);
    const b = req.body ?? {};
    if (!MOODS.includes(b.mood)) throw new BadRequest(`Pick a mood: ${MOODS.join(", ")}.`);
    const mood = b.mood as Mood;
    const note = str(b.note, 500) ?? "";
    const c = caller(res);
    const senior = store.senior(id);
    const self = c.kind === "phone" || (c.kind === "family" && c.user.role === "senior");
    const by = self ? str(b.by, 60) : undefined;
    const who = self ? senior.preferredName : c.kind === "family" ? c.user.name : "Someone";
    store.setMood(id, mood, note || `Feeling ${mood}`);
    const said = note ? `: "${note}"` : ".";
    const entry = store.addTimeline(
      id,
      MOOD_EMOJI[mood],
      by
        ? `${by} (caregiver) checked in for ${senior.preferredName}, feeling ${mood}${said}`
        : self
          ? `Checked in, feeling ${mood}${said}`
          : `${who} checked in with ${senior.preferredName}, feeling ${mood}${said}`,
    );
    res.status(201).json(entry);
  });

  app.post("/api/seniors/:seniorId/help", (req, res) => {
    const id = seniorFor(req, res);
    const name = store.senior(id).preferredName;
    const alert = store.raiseAlert(id, "urgent", "🆘", `${name} pressed "I need help"`, `Please call ${name} now.`);
    store.addTimeline(id, "🆘", `Pressed "I need help".`);
    res.status(201).json(alert);
  });

  // ---- Senior: family only -------------------------------------------------

  app.patch("/api/seniors/:seniorId", (req, res) => {
    const id = seniorFor(req, res, { familyOnly: true });
    const b = req.body ?? {};
    if (b.timeZone !== undefined && b.timeZone !== "" && !isTimeZone(b.timeZone)) throw new BadRequest("Unknown time zone.");
    res.json(
      store.updateSenior(id, {
        name: b.name !== undefined ? need(b.name, "their name", 80) : undefined,
        preferredName: b.preferredName !== undefined ? need(b.preferredName, "what they like to be called", 40) : undefined,
        phone: b.phone !== undefined ? (phone(b.phone) ?? "") : undefined,
        timeZone: b.timeZone,
        familyContacts: b.familyContacts !== undefined ? contacts(b.familyContacts) : undefined,
      }),
    );
  });

  app.get("/api/seniors/:seniorId/family", (req, res) => {
    const id = seniorFor(req, res, { familyOnly: true });
    res.json({ members: accounts.familyOf(id), phones: accounts.listDevices(id) });
  });

  app.post("/api/seniors/:seniorId/medicines", (req, res) => {
    const id = seniorFor(req, res, { familyOnly: true });
    res.status(201).json(store.addMedicine(id, medicine(req.body ?? {}) as MedicineInput));
  });

  app.patch("/api/seniors/:seniorId/medicines/:doseId", (req, res) => {
    const id = seniorFor(req, res, { familyOnly: true });
    res.json(store.updateMedicine(id, String(req.params.doseId), medicine(req.body ?? {}, true)));
  });

  app.delete("/api/seniors/:seniorId/medicines/:doseId", (req, res) => {
    store.removeMedicine(seniorFor(req, res, { familyOnly: true }), String(req.params.doseId));
    res.status(204).end();
  });

  app.post("/api/seniors/:seniorId/appointments", (req, res) => {
    const id = seniorFor(req, res, { familyOnly: true });
    const b = req.body ?? {};
    const when = new Date(String(b.when ?? ""));
    if (Number.isNaN(when.getTime())) throw new BadRequest("Please pick a date and time.");
    res.status(201).json(store.addAppointment(id, { title: need(b.title, "what the visit is", 80), emoji: str(b.emoji, 8), when: when.toISOString() }));
  });

  app.delete("/api/seniors/:seniorId/appointments/:appointmentId", (req, res) => {
    store.removeAppointment(seniorFor(req, res, { familyOnly: true }), String(req.params.appointmentId));
    res.status(204).end();
  });

  app.post("/api/seniors/:seniorId/alerts/:alertId/resolve", (req, res) => {
    const id = seniorFor(req, res, { familyOnly: true });
    const c = caller(res);
    res.json(store.resolveAlert(id, String(req.params.alertId), c.kind === "family" ? c.user.name : "Admin"));
  });

  app.post("/api/seniors/:seniorId/pairing-code", (req, res) => {
    const id = seniorFor(req, res, { familyOnly: true });
    const c = caller(res);
    res.status(201).json(accounts.pairingCode(id, c.kind === "family" ? c.user.id : "admin"));
  });

  app.post("/api/seniors/:seniorId/invite", (req, res) => {
    const id = seniorFor(req, res, { familyOnly: true });
    const c = caller(res);
    res.status(201).json(accounts.inviteCode(id, c.kind === "family" ? c.user.id : "admin"));
  });

  app.delete("/api/seniors/:seniorId/phones/:deviceId", (req, res) => {
    accounts.revokeDevice(seniorFor(req, res, { familyOnly: true }), String(req.params.deviceId));
    res.status(204).end();
  });

  // ---- Errors --------------------------------------------------------------

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof NotFoundError) {
      res.status(404).json({ error: err.message });
      return;
    }
    if (err instanceof AuthError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    if (err instanceof BadRequest || (err as { type?: string })?.type === "entity.parse.failed") {
      res.status(400).json({ error: (err as Error).message });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Something went wrong." });
  });

  return app;
}
