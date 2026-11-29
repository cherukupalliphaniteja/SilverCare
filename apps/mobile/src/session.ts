import * as SecureStore from "expo-secure-store";
import type { Role } from "./types";

/**
 * How this phone is signed in to SilverCare, kept in the phone's secure storage
 * (Keychain on iPhone, Keystore on Android).
 *
 * - "phone": a senior's phone connected with a 6-digit code from a caregiver.
 *   No password; the token only works for that one senior. "demo" means the
 *   phone is showing the demo senior and has no token.
 * - "account": someone who signed in with email and password: a caregiver
 *   looking after one or more seniors, or a senior managing their own care.
 */
export type PhoneSession = { kind: "phone"; seniorId: string; preferredName: string; token?: string; demo?: boolean };
export type AccountSession = { kind: "account"; token: string; role: Role; name: string; seniorId?: string };
export type Session = PhoneSession | AccountSession;

const KEY = "silvercare.session";
const HEALTH_KEY = "silvercare.health";

export async function loadSession(): Promise<Session | undefined> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return undefined;
    const s = JSON.parse(raw) as Partial<Session> & { seniorId?: string; preferredName?: string };
    // Phones paired before accounts existed saved no "kind".
    return s.kind ? (s as Session) : ({ ...s, kind: "phone" } as PhoneSession);
  } catch {
    return undefined;
  }
}

export async function saveSession(s: Session): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(s));
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
  await SecureStore.deleteItemAsync(HEALTH_KEY);
}

/** Whether the senior has connected Apple Health / Health Connect on this phone. */
export async function healthConnected(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(HEALTH_KEY)) === "1";
  } catch {
    return false;
  }
}

export async function setHealthConnected(on: boolean): Promise<void> {
  if (on) await SecureStore.setItemAsync(HEALTH_KEY, "1");
  else await SecureStore.deleteItemAsync(HEALTH_KEY);
}
