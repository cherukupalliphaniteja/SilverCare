import type {
  AuthResult,
  ChatReply,
  FamilyAlert,
  HealthMetrics,
  Me,
  MedicationDose,
  MedicineInput,
  Mood,
  PairResult,
  Role,
  SeniorSummary,
  ShareCode,
  TimelineEntry,
  TodaySnapshot,
} from "./types";

/**
 * Where the SilverCare API lives. On a real phone, "localhost" is the phone itself,
 * so set EXPO_PUBLIC_API_URL to your computer's address (e.g. http://192.168.1.20:4000)
 * or to the hosted API (e.g. https://silvercare-api.onrender.com).
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
export const DEMO_SENIOR_ID = "dorothy";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const { token, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...(rest.headers ?? {}) },
    });
  } catch {
    throw new ApiError("Can't reach SilverCare. Check the internet connection.", 0);
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) throw new ApiError(data?.error ?? `SilverCare answered ${res.status}`, res.status);
  return data as T;
}

function deviceTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/** Trades the 6-digit code from a caregiver for this phone's own sign-in. */
export function pair(code: string, deviceName: string): Promise<PairResult> {
  return request<PairResult>("/api/pair", { method: "POST", body: JSON.stringify({ code, deviceName }) });
}

/** Creates an account. A senior also gets their own care profile (returned as seniorId). */
export function signUp(input: { name: string; email: string; password: string; role: Role; preferredName?: string }): Promise<AuthResult> {
  return request<AuthResult>("/api/auth/signup", { method: "POST", body: JSON.stringify({ ...input, timeZone: deviceTimeZone() }) });
}

export function signIn(email: string, password: string): Promise<AuthResult> {
  return request<AuthResult>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
}

/** Forgot password, step 1: email a 6-digit code. Answers the same whether or not the account exists. */
export function forgotPassword(email: string): Promise<{ ok: boolean; delivery: "email" | "server-log" }> {
  return request("/api/auth/forgot", { method: "POST", body: JSON.stringify({ email }) });
}

/** Forgot password, step 2: the code and a new password. Signs in. */
export function resetPassword(email: string, code: string, password: string): Promise<AuthResult> {
  return request<AuthResult>("/api/auth/reset", { method: "POST", body: JSON.stringify({ email, code, password }) });
}

/** Calls for a signed-in account (caregiver or senior). */
export function accountApi(token: string) {
  return {
    me: () => request<Me>("/api/me", { token }),
    signOut: () => request<void>("/api/auth/logout", { method: "POST", token }).catch(() => undefined),
    addSenior: (name: string, preferredName?: string) =>
      request<SeniorSummary>("/api/seniors", { method: "POST", token, body: JSON.stringify({ name, preferredName, timeZone: deviceTimeZone() }) }),
    acceptInvite: (code: string) => request<SeniorSummary>("/api/invites/accept", { method: "POST", token, body: JSON.stringify({ code }) }),
  };
}

export type AccountApi = ReturnType<typeof accountApi>;

/** Calls about one senior. Works with a paired phone's token or an account's token. */
export function apiFor(session: { seniorId: string; token?: string }) {
  const call = <T>(path: string, init: RequestInit = {}) =>
    request<T>(`/api/seniors/${encodeURIComponent(session.seniorId)}${path}`, { ...init, token: session.token });
  return {
    today: () => call<TodaySnapshot>("/today"),
    chat: (message: string) => call<ChatReply>("/chat", { method: "POST", body: JSON.stringify({ message }) }),
    taken: (doseId: string) => call<MedicationDose>(`/medications/${encodeURIComponent(doseId)}/taken`, { method: "POST" }),
    help: () => call<unknown>("/help", { method: "POST" }),
    sendHealth: (metrics: HealthMetrics) => call<HealthMetrics>("/health", { method: "POST", body: JSON.stringify(metrics) }),
    /** "by" is the caregiver's name when they fill it in on the loved one's phone. */
    checkIn: (mood: Mood, note: string, by?: string) =>
      call<TimelineEntry>("/checkins", { method: "POST", body: JSON.stringify({ mood, note, by: by || undefined }) }),
    // The rest need an account (a paired phone can't do them):
    addMedicine: (m: MedicineInput) => call<MedicationDose>("/medicines", { method: "POST", body: JSON.stringify(m) }),
    removeMedicine: (doseId: string) => call<void>(`/medicines/${encodeURIComponent(doseId)}`, { method: "DELETE" }),
    resolveAlert: (alertId: string) => call<FamilyAlert>(`/alerts/${encodeURIComponent(alertId)}/resolve`, { method: "POST" }),
    pairingCode: () => call<ShareCode>("/pairing-code", { method: "POST" }),
    inviteCode: () => call<ShareCode>("/invite", { method: "POST" }),
  };
}

export type Api = ReturnType<typeof apiFor>;
