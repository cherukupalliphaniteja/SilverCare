import { Alert, Platform } from "react-native";

/**
 * Wearable data: Apple Health (HealthKit) on iPhone, Health Connect on Android.
 * Apple Watch, Fitbit, Samsung, Withings and most other devices sync into one of these two.
 *
 * NOT BUILT YET. Both need native modules, so they only work in a custom
 * development build (`npx expo run:ios` / `run:android`, or EAS Build), not in
 * Expo Go, and they must be tested on a real phone. When adding them:
 *   1. iOS: add a HealthKit library and the HealthKit entitlement plus
 *      NSHealthShareUsageDescription in app.json; ask for steps, heart rate,
 *      sleep and blood pressure read access.
 *   2. Android: add a Health Connect library and its permissions in app.json.
 *   3. Read today's totals here and send them with api.sendHealth(...).
 */
export function healthSourceName(): string {
  return Platform.OS === "ios" ? "Apple Health" : Platform.OS === "android" ? "Health Connect" : "Apple Health and Health Connect";
}

export async function connectHealthSource(): Promise<boolean> {
  Alert.alert(
    "Coming soon",
    `Connecting to ${healthSourceName()} needs the full SilverCare app build. Your family can still see what Aria hears from you.`,
  );
  return false;
}
