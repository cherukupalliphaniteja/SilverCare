"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { AuthResult, FamilyContact, Senior, ShareCode } from "@silvercare/shared";
import { ApiError, SESSION_COOKIE, api, sessionToken } from "./lib/api";
import { zonedToIso } from "./lib/format";

/**
 * Every action re-checks the session: the API decides what this person may
 * change, using the token from their cookie.
 */

export interface FormState {
  error?: string;
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

async function token(): Promise<string> {
  const t = await sessionToken();
  if (!t) redirect("/login");
  return t;
}

async function startSession(result: AuthResult) {
  (await cookies()).set(SESSION_COOKIE, result.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 60,
  });
}

function message(err: unknown): string {
  return err instanceof ApiError ? err.message : "Something went wrong. Please try again.";
}

/** Runs an API change, then goes back to a page with any error in the address. */
async function change(back: string, run: (t: string) => Promise<unknown>) {
  const t = await token();
  let error: string | undefined;
  try {
    await run(t);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) redirect("/login?expired=1");
    error = message(err);
  }
  revalidatePath("/", "layout");
  const sep = back.includes("?") ? "&" : "?";
  redirect(error ? `${back}${sep}error=${encodeURIComponent(error)}` : back);
}

// ---- Signing in -------------------------------------------------------------

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    await startSession(await api<AuthResult>("/api/auth/login", { method: "POST", body: { email: field(form, "email"), password: String(form.get("password") ?? "") } }));
  } catch (err) {
    return { error: message(err) };
  }
  redirect("/");
}

export async function signUp(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    await startSession(
      await api<AuthResult>("/api/auth/signup", {
        method: "POST",
        body: { name: field(form, "name"), email: field(form, "email"), password: String(form.get("password") ?? "") },
      }),
    );
  } catch (err) {
    return { error: message(err) };
  }
  redirect("/setup");
}

export async function signOut() {
  const t = await sessionToken();
  if (t) await api("/api/auth/logout", { method: "POST", token: t }).catch(() => undefined);
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// ---- Setting up ------------------------------------------------------------

export async function createSenior(_prev: FormState, form: FormData): Promise<FormState> {
  const t = await token();
  const contacts: FamilyContact[] = [];
  if (field(form, "myPhone")) {
    contacts.push({ name: field(form, "myName") || "Me", relation: field(form, "myRelation") || "Family", phone: field(form, "myPhone"), textAlerts: true });
  }
  let senior: Senior;
  try {
    senior = await api<Senior>("/api/seniors", {
      method: "POST",
      token: t,
      body: {
        name: field(form, "name"),
        preferredName: field(form, "preferredName") || undefined,
        phone: field(form, "phone") || undefined,
        timeZone: field(form, "timeZone") || undefined,
        familyContacts: contacts,
      },
    });
  } catch (err) {
    return { error: message(err) };
  }
  redirect(`/manage?s=${senior.id}&welcome=1`);
}

export async function joinFamily(_prev: FormState, form: FormData): Promise<FormState> {
  const t = await token();
  let senior: Senior;
  try {
    senior = await api<Senior>("/api/invites/accept", { method: "POST", token: t, body: { code: field(form, "code") } });
  } catch (err) {
    return { error: message(err) };
  }
  redirect(`/?s=${senior.id}`);
}

// ---- Managing the care plan --------------------------------------------------

export async function updateProfile(form: FormData) {
  const id = field(form, "seniorId");
  const names = form.getAll("contactName").map(String);
  const relations = form.getAll("contactRelation").map(String);
  const phones = form.getAll("contactPhone").map(String);
  // The text-alert boxes only show when text messages are set up.
  const textsShown = field(form, "textsShown") === "1";
  const texts = new Set(form.getAll("contactText").map(String));
  const familyContacts = names
    .map((name, i) => ({ name: name.trim(), relation: relations[i]?.trim() || "Family", phone: phones[i]?.trim() ?? "", textAlerts: textsShown ? texts.has(String(i)) : true }))
    .filter((c) => c.name);
  await change(`/manage?s=${id}&saved=profile`, (t) =>
    api(`/api/seniors/${id}`, {
      method: "PATCH",
      token: t,
      body: { name: field(form, "name"), preferredName: field(form, "preferredName"), phone: field(form, "phone"), timeZone: field(form, "timeZone"), familyContacts },
    }),
  );
}

export async function addMedicine(form: FormData) {
  const id = field(form, "seniorId");
  await change(`/manage?s=${id}#medicines`, (t) =>
    api(`/api/seniors/${id}/medicines`, {
      method: "POST",
      token: t,
      body: { name: field(form, "name"), dose: field(form, "dose"), instructions: field(form, "instructions"), time: field(form, "time") },
    }),
  );
}

export async function removeMedicine(form: FormData) {
  const id = field(form, "seniorId");
  await change(`/manage?s=${id}#medicines`, (t) => api(`/api/seniors/${id}/medicines/${encodeURIComponent(field(form, "doseId"))}`, { method: "DELETE", token: t }));
}

export async function addAppointment(form: FormData) {
  const id = field(form, "seniorId");
  // The date and time are typed in the senior's own time zone.
  const local = field(form, "when");
  const when = local ? zonedToIso(local, field(form, "timeZone") || undefined) : "";
  await change(`/manage?s=${id}#visits`, (t) =>
    api(`/api/seniors/${id}/appointments`, {
      method: "POST",
      token: t,
      body: { title: field(form, "title"), emoji: field(form, "emoji") || undefined, when },
    }),
  );
}

export async function removeAppointment(form: FormData) {
  const id = field(form, "seniorId");
  await change(`/manage?s=${id}#visits`, (t) => api(`/api/seniors/${id}/appointments/${encodeURIComponent(field(form, "appointmentId"))}`, { method: "DELETE", token: t }));
}

export async function removePhone(form: FormData) {
  const id = field(form, "seniorId");
  await change(`/manage?s=${id}#phone`, (t) => api(`/api/seniors/${id}/phones/${encodeURIComponent(field(form, "deviceId"))}`, { method: "DELETE", token: t }));
}

export async function resolveAlert(form: FormData) {
  const id = field(form, "seniorId");
  await change(`/?s=${id}`, (t) => api(`/api/seniors/${id}/alerts/${encodeURIComponent(field(form, "alertId"))}/resolve`, { method: "POST", token: t }));
}

export interface CodeState extends FormState {
  code?: ShareCode;
}

export async function makePairingCode(_prev: CodeState, form: FormData): Promise<CodeState> {
  try {
    return { code: await api<ShareCode>(`/api/seniors/${field(form, "seniorId")}/pairing-code`, { method: "POST", token: await token() }) };
  } catch (err) {
    return { error: message(err) };
  }
}

export async function makeInvite(_prev: CodeState, form: FormData): Promise<CodeState> {
  try {
    return { code: await api<ShareCode>(`/api/seniors/${field(form, "seniorId")}/invite`, { method: "POST", token: await token() }) };
  } catch (err) {
    return { error: message(err) };
  }
}
