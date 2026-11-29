import type { ChatReply, HealthMetrics, MedicationDose, TodaySnapshot } from "./types";

/**
 * Where the SilverCare API lives. On a real phone, "localhost" is the phone itself,
 * so set EXPO_PUBLIC_API_URL to your computer's address, e.g. http://192.168.1.20:4000
 */
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";
export const SENIOR_ID = process.env.EXPO_PUBLIC_SENIOR_ID ?? "dorothy";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}/api/seniors/${SENIOR_ID}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`SilverCare answered ${res.status}`);
  return res.json() as Promise<T>;
}

export const api = {
  today: () => call<TodaySnapshot>("/today"),
  chat: (message: string) => call<ChatReply>("/chat", { method: "POST", body: JSON.stringify({ message }) }),
  taken: (doseId: string) => call<MedicationDose>(`/medications/${encodeURIComponent(doseId)}/taken`, { method: "POST" }),
  help: () => call<unknown>("/help", { method: "POST" }),
  sendHealth: (metrics: HealthMetrics) => call<HealthMetrics>("/health", { method: "POST", body: JSON.stringify(metrics) }),
};
