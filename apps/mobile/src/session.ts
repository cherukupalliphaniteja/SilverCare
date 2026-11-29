import * as SecureStore from "expo-secure-store";

/**
 * This phone's link to SilverCare: the token it got when it was paired, kept
 * in the phone's secure storage (Keychain on iPhone, Keystore on Android).
 * "demo" means the phone is showing the demo senior and has no token.
 */
export interface Session {
  seniorId: string;
  preferredName: string;
  token?: string;
  demo?: boolean;
}

const KEY = "silvercare.session";
const HEALTH_KEY = "silvercare.health";

export async function loadSession(): Promise<Session | undefined> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Session) : undefined;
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
