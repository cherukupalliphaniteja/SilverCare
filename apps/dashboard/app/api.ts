import type { TodaySnapshot } from "@silvercare/shared";

const API_URL = process.env.SILVERCARE_API_URL ?? "http://localhost:4000";

/** Server-side only: the key never reaches the browser. */
export async function getToday(seniorId: string): Promise<TodaySnapshot> {
  const res = await fetch(`${API_URL}/api/seniors/${encodeURIComponent(seniorId)}/today`, {
    cache: "no-store",
    headers: process.env.SILVERCARE_API_KEY ? { "x-silvercare-key": process.env.SILVERCARE_API_KEY } : {},
  });
  if (!res.ok) throw new Error(`SilverCare API answered ${res.status}`);
  return res.json();
}
