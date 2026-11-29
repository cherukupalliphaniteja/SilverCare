import type { ChatReply, HealthMetrics, MedicationDose, PairResult, TodaySnapshot } from "./types";
import type { Session } from "./session";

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

/** Trades the 6-digit code from the family dashboard for this phone's own sign-in. */
export function pair(code: string, deviceName: string): Promise<PairResult> {
  return request<PairResult>("/api/pair", { method: "POST", body: JSON.stringify({ code, deviceName }) });
}

/** Calls for the senior this phone is paired with. */
export function apiFor(session: Session) {
  const call = <T>(path: string, init: RequestInit = {}) =>
    request<T>(`/api/seniors/${encodeURIComponent(session.seniorId)}${path}`, { ...init, token: session.token });
  return {
    today: () => call<TodaySnapshot>("/today"),
    chat: (message: string) => call<ChatReply>("/chat", { method: "POST", body: JSON.stringify({ message }) }),
    taken: (doseId: string) => call<MedicationDose>(`/medications/${encodeURIComponent(doseId)}/taken`, { method: "POST" }),
    help: () => call<unknown>("/help", { method: "POST" }),
    sendHealth: (metrics: HealthMetrics) => call<HealthMetrics>("/health", { method: "POST", body: JSON.stringify(metrics) }),
  };
}

export type Api = ReturnType<typeof apiFor>;
