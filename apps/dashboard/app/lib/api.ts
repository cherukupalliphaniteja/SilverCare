import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Me, ServerInfo } from "@silvercare/shared";

/** Where the SilverCare API lives. The dashboard only ever calls it from the server. */
export const API_URL = (process.env.SILVERCARE_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
export const SESSION_COOKIE = "sc_session";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError("Can't reach the SilverCare API. Is it running?", 503);
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) throw new ApiError(data?.error ?? `SilverCare API answered ${res.status}`, res.status);
  return data as T;
}

export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/** The signed-in family member, or a redirect to the sign-in page. */
export async function requireMe(): Promise<{ me: Me & { pushOn: boolean }; token: string }> {
  const token = await sessionToken();
  if (!token) redirect("/login");
  try {
    return { me: await api<Me & { pushOn: boolean }>("/api/me", { token }), token };
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) redirect("/login?expired=1");
    throw err;
  }
}

/** Picks the senior from ?s=, else the first one. Sends people with nobody set up to /setup. */
export function pickSenior(me: Me, wanted?: string) {
  if (!me.seniors.length) redirect("/setup");
  return me.seniors.find((s) => s.id === wanted) ?? me.seniors[0];
}

export async function serverInfo(): Promise<ServerInfo | undefined> {
  try {
    return await api<ServerInfo>("/health");
  } catch {
    return undefined;
  }
}
