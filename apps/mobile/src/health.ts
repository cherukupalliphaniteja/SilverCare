import { Platform } from "react-native";
import type { HealthMetrics } from "./types";

/**
 * Watch and fitness-band data: Apple Health on iPhone, Health Connect on Android.
 * Apple Watch, Fitbit, Samsung, Garmin, Withings and most other devices sync
 * into one of these two, so reading them covers almost every wearable.
 *
 * Read-only: SilverCare reads today's steps, the latest heart rate, last
 * night's sleep and the latest blood pressure. It never writes health data.
 *
 * Both need the custom SilverCare build (not Expo Go). In Expo Go,
 * `healthAvailable()` is false and the screen explains that.
 */

export function healthSourceName(): string {
  return Platform.OS === "ios" ? "Apple Health" : Platform.OS === "android" ? "Health Connect" : "Apple Health or Health Connect";
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Last night: from 6 pm yesterday until now. */
function sleepWindowStart(): Date {
  const d = startOfToday();
  d.setHours(-6);
  return d;
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

// ---- iPhone: Apple Health -------------------------------------------------

type HealthKit = typeof import("@kingstinct/react-native-healthkit");

function healthKit(): HealthKit | undefined {
  if (Platform.OS !== "ios") return undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("@kingstinct/react-native-healthkit") as HealthKit;
  } catch {
    return undefined;
  }
}

const HK_READ = [
  "HKQuantityTypeIdentifierStepCount",
  "HKQuantityTypeIdentifierHeartRate",
  "HKQuantityTypeIdentifierBloodPressureSystolic",
  "HKQuantityTypeIdentifierBloodPressureDiastolic",
  "HKCategoryTypeIdentifierSleepAnalysis",
] as const;

// HKCategoryValueSleepAnalysis: 0 in bed, 1 asleep, 2 awake, 3 core, 4 deep, 5 REM.
const ASLEEP = new Set([1, 3, 4, 5]);

async function readAppleHealth(hk: HealthKit): Promise<HealthMetrics> {
  const today = { startDate: startOfToday(), endDate: new Date() };
  const out: HealthMetrics = { source: "Apple Health" };

  const steps = await hk.queryStatisticsForQuantity("HKQuantityTypeIdentifierStepCount", ["cumulativeSum"], { filter: { date: today }, unit: "count" }).catch(() => undefined);
  if (steps?.sumQuantity) out.steps = Math.round(steps.sumQuantity.quantity);

  const latest = async (id: (typeof HK_READ)[number] & `HKQuantity${string}`, unit: string) => {
    const samples = await hk
      .queryQuantitySamples(id as "HKQuantityTypeIdentifierHeartRate", { limit: 1, ascending: false, unit: unit as "count/min", filter: { date: { startDate: daysAgo(2), endDate: new Date() } } })
      .catch(() => []);
    return samples[0]?.quantity;
  };
  const hr = await latest("HKQuantityTypeIdentifierHeartRate", "count/min");
  if (hr) out.heartRate = Math.round(hr);
  const sys = await latest("HKQuantityTypeIdentifierBloodPressureSystolic", "mmHg");
  const dia = await latest("HKQuantityTypeIdentifierBloodPressureDiastolic", "mmHg");
  if (sys && dia) out.bloodPressure = { systolic: Math.round(sys), diastolic: Math.round(dia) };

  const sleep = await hk
    .queryCategorySamples("HKCategoryTypeIdentifierSleepAnalysis", { limit: 500, ascending: true, filter: { date: { startDate: sleepWindowStart(), endDate: new Date() } } })
    .catch(() => []);
  const asleepMs = mergedMs(sleep.filter((s) => ASLEEP.has(Number(s.value))).map((s) => [new Date(s.startDate).getTime(), new Date(s.endDate).getTime()]));
  if (asleepMs > 0) out.sleepMinutes = Math.round(asleepMs / 60_000);
  return out;
}

// ---- Android: Health Connect ----------------------------------------------

type HC = typeof import("react-native-health-connect");

function healthConnect(): HC | undefined {
  if (Platform.OS !== "android") return undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("react-native-health-connect") as HC;
  } catch {
    return undefined;
  }
}

const HC_READ = ["Steps", "HeartRate", "SleepSession", "BloodPressure"] as const;

async function readHealthConnect(hc: HC): Promise<HealthMetrics> {
  const out: HealthMetrics = { source: "Health Connect" };
  const now = new Date().toISOString();
  const between = (from: Date) => ({ operator: "between" as const, startTime: from.toISOString(), endTime: now });

  const steps = await hc.aggregateRecord({ recordType: "Steps", timeRangeFilter: between(startOfToday()) }).catch(() => undefined);
  if (steps) out.steps = Math.round(steps.COUNT_TOTAL);

  const hr = await hc.readRecords("HeartRate", { timeRangeFilter: between(daysAgo(2)), ascendingOrder: false, pageSize: 1 }).catch(() => undefined);
  const samples = hr?.records[0]?.samples ?? [];
  const lastHr = samples[samples.length - 1];
  if (lastHr) out.heartRate = Math.round(lastHr.beatsPerMinute);

  const bp = await hc.readRecords("BloodPressure", { timeRangeFilter: between(daysAgo(7)), ascendingOrder: false, pageSize: 1 }).catch(() => undefined);
  const lastBp = bp?.records[0];
  if (lastBp) out.bloodPressure = { systolic: Math.round(lastBp.systolic.inMillimetersOfMercury), diastolic: Math.round(lastBp.diastolic.inMillimetersOfMercury) };

  const sleep = await hc.readRecords("SleepSession", { timeRangeFilter: between(sleepWindowStart()), pageSize: 20 }).catch(() => undefined);
  // Stage types 1 (awake), 3 (out of bed) and 7 (awake in bed) are not sleep.
  const AWAKE = new Set([1, 3, 7]);
  const spans: [number, number][] = [];
  for (const s of sleep?.records ?? []) {
    if (s.stages?.length) {
      for (const st of s.stages) if (!AWAKE.has(st.stage)) spans.push([new Date(st.startTime).getTime(), new Date(st.endTime).getTime()]);
    } else spans.push([new Date(s.startTime).getTime(), new Date(s.endTime).getTime()]);
  }
  const ms = mergedMs(spans);
  if (ms > 0) out.sleepMinutes = Math.round(ms / 60_000);
  return out;
}

/** Total length of possibly overlapping time spans (watch and phone can both record sleep). */
export function mergedMs(spans: [number, number][]): number {
  const sorted = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let total = 0;
  let cur: [number, number] | undefined;
  for (const s of sorted) {
    if (!cur || s[0] > cur[1]) {
      if (cur) total += cur[1] - cur[0];
      cur = [...s];
    } else cur[1] = Math.max(cur[1], s[1]);
  }
  if (cur) total += cur[1] - cur[0];
  return total;
}

// ---- Shared ----------------------------------------------------------------

/** True when this build can talk to Apple Health / Health Connect. */
export async function healthAvailable(): Promise<boolean> {
  const hk = healthKit();
  if (hk) return hk.isHealthDataAvailable();
  const hc = healthConnect();
  if (hc) {
    try {
      return (await hc.getSdkStatus()) === hc.SdkAvailabilityStatus.SDK_AVAILABLE;
    } catch {
      return false;
    }
  }
  return false;
}

/** Asks permission to read. Returns false if the person said no or it isn't available. */
export async function connectHealth(): Promise<boolean> {
  const hk = healthKit();
  if (hk) {
    // iOS never says whether reading was allowed; a successful request is the best we get.
    return hk.requestAuthorization({ toRead: HK_READ });
  }
  const hc = healthConnect();
  if (hc) {
    if (!(await hc.initialize())) return false;
    const granted = await hc.requestPermission(HC_READ.map((recordType) => ({ accessType: "read" as const, recordType })));
    return granted.some((p) => p.recordType === "Steps");
  }
  return false;
}

/** Reads today's numbers. Returns undefined when nothing could be read. */
export async function readHealth(): Promise<HealthMetrics | undefined> {
  const hk = healthKit();
  if (hk) return readAppleHealth(hk);
  const hc = healthConnect();
  if (hc) {
    if (!(await hc.initialize())) return undefined;
    return readHealthConnect(hc);
  }
  return undefined;
}

export function openHealthSettings(): void {
  const hc = healthConnect();
  if (hc) hc.openHealthConnectSettings();
}
