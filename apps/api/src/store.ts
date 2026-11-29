import { randomUUID } from "node:crypto";
import type {
  AlertLevel,
  Appointment,
  AppointmentInput,
  ChatMessage,
  DoseStatus,
  FamilyAlert,
  FamilyContact,
  HealthMetrics,
  MedicationDose,
  MedicineInput,
  Mood,
  Senior,
  SeniorInput,
  TimelineEntry,
  TodaySnapshot,
} from "@silvercare/shared";

/** A scheduled medicine, before today's status is worked out. */
interface ScheduledDose {
  id: string;
  name: string;
  dose: string;
  instructions: string;
  time: string;
  takenAt?: string;
  /** When the family added it. A dose added today after its time is not "missed". */
  createdAt?: string;
}

interface Concern {
  topic: string;
  /** Distinct local dates (YYYY-MM-DD) the concern came up. */
  days: string[];
  lastDetail: string;
  alerted: boolean;
}

export interface SeniorRecord {
  senior: Senior;
  doses: ScheduledDose[];
  health: HealthMetrics;
  /** Daily step totals by local date, for working out her usual. */
  stepHistory?: Record<string, number>;
  appointments: Appointment[];
  timeline: TimelineEntry[];
  alerts: FamilyAlert[];
  concerns: Concern[];
  mood: { mood: Mood; note: string };
  chat: ChatMessage[];
  lastTalkedAt?: string;
  /** Dose id -> local date a "missed" alert went out, so it goes out once a day. */
  missedAlerts?: Record<string, string>;
}

/** How many separate days a complaint must come up before the family hears about it. */
export const CONCERN_DAYS_BEFORE_ALERT = 3;
/** A dose is "due" from its time until this many minutes later, then "missed". */
export const DUE_WINDOW_MINUTES = 120;
const MAX_CHAT_HISTORY = 30;
const MAX_TIMELINE = 200;
const MAX_ALERTS = 100;
const STEP_HISTORY_DAYS = 14;

export function isTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The local date (YYYY-MM-DD) and minutes since midnight in a time zone (system zone when unset). */
export function localParts(d: Date, timeZone?: string): { date: string; minutes: number; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const hour = Number(p.hour) % 24;
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: hour * 60 + Number(p.minute), hour };
}

function minutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function isClockTime(v: unknown): v is string {
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

export function doseStatus(dose: { time: string; takenAt?: string; createdAt?: string }, now: Date, timeZone?: string): DoseStatus {
  const today = localParts(now, timeZone);
  if (dose.takenAt && localParts(new Date(dose.takenAt), timeZone).date === today.date) return "taken";
  const at = minutesOfDay(dose.time);
  if (today.minutes < at - 30) return "upcoming";
  if (today.minutes <= at + DUE_WINDOW_MINUTES) return "due";
  // Added today after its time had passed: the first one is tomorrow, so it isn't "missed".
  if (dose.createdAt) {
    const added = localParts(new Date(dose.createdAt), timeZone);
    if (added.date === today.date && added.minutes > at + DUE_WINDOW_MINUTES) return "upcoming";
  }
  return "missed";
}

function greetingFor(now: Date, timeZone?: string): string {
  const h = localParts(now, timeZone).hour;
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export interface StoreEvents {
  /** A senior's record changed and should be saved. */
  changed?: (seniorId: string) => void;
  /** A watch or urgent alert was raised and the family should be told. */
  alert?: (senior: Senior, alert: FamilyAlert) => void;
}

export class Store {
  private records = new Map<string, SeniorRecord>();
  events: StoreEvents = {};

  constructor(private clock: () => Date = () => new Date()) {}

  now(): Date {
    return this.clock();
  }

  add(record: SeniorRecord): void {
    this.records.set(record.senior.id, record);
    this.touch(record.senior.id);
  }

  /** Loads a saved record without marking it changed. */
  load(record: SeniorRecord): void {
    this.records.set(record.senior.id, record);
  }

  /** The raw record, for saving. */
  record(seniorId: string): SeniorRecord | undefined {
    return this.records.get(seniorId);
  }

  has(seniorId: string): boolean {
    return this.records.has(seniorId);
  }

  listSeniors(): Senior[] {
    return [...this.records.values()].map((r) => r.senior);
  }

  private touch(seniorId: string): void {
    this.events.changed?.(seniorId);
  }

  private get(seniorId: string): SeniorRecord {
    const r = this.records.get(seniorId);
    if (!r) throw new NotFoundError(`No senior with id ${seniorId}`);
    return r;
  }

  private tz(seniorId: string): string | undefined {
    return this.get(seniorId).senior.timeZone;
  }

  /** Today's local date for this senior. */
  localDate(seniorId: string): string {
    return localParts(this.now(), this.tz(seniorId)).date;
  }

  senior(seniorId: string): Senior {
    return this.get(seniorId).senior;
  }

  // ---- Profile -------------------------------------------------------------

  createSenior(input: SeniorInput): Senior {
    const senior: Senior = {
      id: randomUUID(),
      name: input.name,
      preferredName: input.preferredName || input.name.split(" ")[0],
      phone: input.phone,
      timeZone: input.timeZone,
      familyContacts: input.familyContacts ?? [],
    };
    this.add({
      senior,
      doses: [],
      health: {},
      stepHistory: {},
      appointments: [],
      timeline: [],
      alerts: [],
      concerns: [],
      mood: { mood: "calm", note: "Hasn't talked to Aria yet" },
      chat: [],
      missedAlerts: {},
    });
    return senior;
  }

  updateSenior(seniorId: string, patch: Partial<Omit<Senior, "id">>): Senior {
    const r = this.get(seniorId);
    const next = { ...r.senior };
    if (patch.name !== undefined) next.name = patch.name;
    if (patch.preferredName !== undefined) next.preferredName = patch.preferredName;
    if (patch.phone !== undefined) next.phone = patch.phone || undefined;
    if (patch.timeZone !== undefined) next.timeZone = patch.timeZone || undefined;
    if (patch.familyContacts !== undefined) next.familyContacts = patch.familyContacts as FamilyContact[];
    r.senior = next;
    this.touch(seniorId);
    return next;
  }

  // ---- Medicines -----------------------------------------------------------

  medications(seniorId: string): MedicationDose[] {
    const now = this.now();
    const tz = this.tz(seniorId);
    return this.get(seniorId)
      .doses.map(({ createdAt, ...d }) => ({ ...d, status: doseStatus({ ...d, createdAt }, now, tz) }))
      .sort((a, b) => minutesOfDay(a.time) - minutesOfDay(b.time));
  }

  addMedicine(seniorId: string, input: MedicineInput): MedicationDose {
    const r = this.get(seniorId);
    const dose: ScheduledDose = { id: randomUUID(), ...input, createdAt: this.now().toISOString() };
    r.doses.push(dose);
    this.touch(seniorId);
    return { ...input, id: dose.id, status: doseStatus(dose, this.now(), this.tz(seniorId)) };
  }

  updateMedicine(seniorId: string, doseId: string, patch: Partial<MedicineInput>): MedicationDose {
    const r = this.get(seniorId);
    const dose = r.doses.find((d) => d.id === doseId);
    if (!dose) throw new NotFoundError("No medicine with that id.");
    Object.assign(dose, patch);
    this.touch(seniorId);
    const { createdAt: _c, ...rest } = dose;
    return { ...rest, status: doseStatus(dose, this.now(), this.tz(seniorId)) };
  }

  removeMedicine(seniorId: string, doseId: string): void {
    const r = this.get(seniorId);
    const before = r.doses.length;
    r.doses = r.doses.filter((d) => d.id !== doseId);
    if (r.doses.length === before) throw new NotFoundError("No medicine with that id.");
    this.touch(seniorId);
  }

  /** Marks a dose taken. Accepts the dose id or a (partial, case-insensitive) medicine name. */
  markTaken(seniorId: string, idOrName: string): MedicationDose | undefined {
    const r = this.get(seniorId);
    const now = this.now();
    const tz = this.tz(seniorId);
    const needle = idOrName.trim().toLowerCase();
    if (!needle) return undefined;
    const notTaken = r.doses.filter((d) => doseStatus(d, now, tz) !== "taken");
    const byName = (d: ScheduledDose) =>
      d.id === idOrName || d.name.toLowerCase().includes(needle) || needle.includes(d.name.toLowerCase());
    // Prefer one that is due now, then a missed one, then the earliest untaken one.
    const match =
      notTaken.find((d) => byName(d) && doseStatus(d, now, tz) === "due") ??
      notTaken.find((d) => byName(d) && doseStatus(d, now, tz) === "missed") ??
      notTaken.find(byName);
    if (!match) return undefined;
    match.takenAt = now.toISOString();
    this.addTimeline(seniorId, "💊", `Took ${match.name} ${match.dose}.`);
    const { createdAt: _c, ...rest } = match;
    return { ...rest, status: "taken" };
  }

  /** The dose that is due right now, if any, for "I took my pill" with no name. */
  dueDose(seniorId: string): MedicationDose | undefined {
    return this.medications(seniorId).find((d) => d.status === "due");
  }

  /**
   * Raises one "watch" alert per missed dose per day. Run every few minutes.
   */
  checkMissedDoses(): FamilyAlert[] {
    const raised: FamilyAlert[] = [];
    for (const r of this.records.values()) {
      const id = r.senior.id;
      const tz = r.senior.timeZone;
      const today = localParts(this.now(), tz).date;
      r.missedAlerts ??= {};
      for (const d of r.doses) {
        if (doseStatus(d, this.now(), tz) !== "missed") continue;
        if (r.missedAlerts[d.id] === today) continue;
        r.missedAlerts[d.id] = today;
        raised.push(
          this.raiseAlert(
            id,
            "watch",
            "💊",
            `${r.senior.preferredName} hasn't taken ${d.name}`,
            `It was due at ${d.time}. Aria will give a gentle reminder too.`,
          ),
        );
      }
    }
    return raised;
  }

  // ---- Health --------------------------------------------------------------

  updateHealth(seniorId: string, metrics: HealthMetrics): HealthMetrics {
    const r = this.get(seniorId);
    const today = this.localDate(seniorId);
    const next: HealthMetrics = { ...r.health, ...metrics, updatedAt: this.now().toISOString() };
    if (metrics.steps !== undefined) {
      r.stepHistory ??= {};
      r.stepHistory[today] = metrics.steps;
      const days = Object.keys(r.stepHistory).sort();
      for (const old of days.slice(0, Math.max(0, days.length - STEP_HISTORY_DAYS))) delete r.stepHistory[old];
      const previous = Object.entries(r.stepHistory)
        .filter(([day]) => day < today)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 7)
        .map(([, n]) => n);
      if (previous.length) next.usualSteps = Math.round(previous.reduce((a, b) => a + b, 0) / previous.length);
    }
    r.health = next;
    this.touch(seniorId);
    return r.health;
  }

  // ---- Appointments --------------------------------------------------------

  addAppointment(seniorId: string, input: AppointmentInput): Appointment {
    const r = this.get(seniorId);
    const appt: Appointment = { id: randomUUID(), title: input.title, emoji: input.emoji || "📅", when: input.when };
    r.appointments.push(appt);
    r.appointments.sort((a, b) => a.when.localeCompare(b.when));
    this.touch(seniorId);
    return appt;
  }

  removeAppointment(seniorId: string, appointmentId: string): void {
    const r = this.get(seniorId);
    const before = r.appointments.length;
    r.appointments = r.appointments.filter((a) => a.id !== appointmentId);
    if (r.appointments.length === before) throw new NotFoundError("No appointment with that id.");
    this.touch(seniorId);
  }

  /** Appointments from the start of today onwards. */
  private upcoming(r: SeniorRecord): Appointment[] {
    const cutoff = this.now().getTime() - 12 * 60 * 60 * 1000;
    return r.appointments.filter((a) => new Date(a.when).getTime() >= cutoff);
  }

  // ---- Timeline, alerts, concerns, mood -------------------------------------

  addTimeline(seniorId: string, emoji: string, text: string): TimelineEntry {
    const entry = { id: randomUUID(), at: this.now().toISOString(), emoji, text };
    const r = this.get(seniorId);
    r.timeline.unshift(entry);
    if (r.timeline.length > MAX_TIMELINE) r.timeline.length = MAX_TIMELINE;
    this.touch(seniorId);
    return entry;
  }

  raiseAlert(seniorId: string, level: AlertLevel, emoji: string, title: string, detail: string): FamilyAlert {
    const alert: FamilyAlert = { id: randomUUID(), at: this.now().toISOString(), level, emoji, title, detail };
    const r = this.get(seniorId);
    r.alerts.unshift(alert);
    if (r.alerts.length > MAX_ALERTS) r.alerts.length = MAX_ALERTS;
    this.touch(seniorId);
    if (level !== "info") this.events.alert?.(r.senior, alert);
    return alert;
  }

  /** Records who an alert reached, shown on the dashboard. */
  markAlertSent(seniorId: string, alertId: string, names: string[]): void {
    const alert = this.records.get(seniorId)?.alerts.find((a) => a.id === alertId);
    if (!alert || !names.length) return;
    alert.sentTo = [...new Set([...(alert.sentTo ?? []), ...names])];
    this.touch(seniorId);
  }

  resolveAlert(seniorId: string, alertId: string, by: string): FamilyAlert {
    const alert = this.get(seniorId).alerts.find((a) => a.id === alertId);
    if (!alert) throw new NotFoundError("No alert with that id.");
    alert.resolvedAt ??= this.now().toISOString();
    alert.resolvedBy ??= by;
    this.touch(seniorId);
    return alert;
  }

  /**
   * Records a health complaint. When the same topic comes up on
   * CONCERN_DAYS_BEFORE_ALERT separate days, the family gets one "watch" alert.
   */
  noteConcern(seniorId: string, topic: string, detail: string): { days: number; alert?: FamilyAlert } {
    const r = this.get(seniorId);
    const key = topic.trim().toLowerCase();
    const today = this.localDate(seniorId);
    let concern = r.concerns.find((c) => c.topic === key);
    if (!concern) {
      concern = { topic: key, days: [], lastDetail: detail, alerted: false };
      r.concerns.push(concern);
    }
    if (!concern.days.includes(today)) concern.days.push(today);
    concern.lastDetail = detail;
    this.touch(seniorId);
    let alert: FamilyAlert | undefined;
    if (!concern.alerted && concern.days.length >= CONCERN_DAYS_BEFORE_ALERT) {
      concern.alerted = true;
      alert = this.raiseAlert(
        seniorId,
        "watch",
        "🩺",
        `${capitalize(topic)} mentioned on ${concern.days.length} days`,
        `Latest: "${detail}". It may be worth booking a check-up.`,
      );
    }
    return { days: concern.days.length, alert };
  }

  setMood(seniorId: string, mood: Mood, note: string): void {
    this.get(seniorId).mood = { mood, note };
    this.touch(seniorId);
  }

  chatHistory(seniorId: string): ChatMessage[] {
    return this.get(seniorId).chat;
  }

  addChat(seniorId: string, role: ChatMessage["role"], text: string): void {
    const r = this.get(seniorId);
    r.chat.push({ role, text, at: this.now().toISOString() });
    if (r.chat.length > MAX_CHAT_HISTORY) r.chat.splice(0, r.chat.length - MAX_CHAT_HISTORY);
    if (role === "senior") r.lastTalkedAt = this.now().toISOString();
    this.touch(seniorId);
  }

  today(seniorId: string): TodaySnapshot {
    const r = this.get(seniorId);
    const tz = r.senior.timeZone;
    const meds = this.medications(seniorId);
    const due = meds.find((m) => m.status === "due");
    const today = localParts(this.now(), tz).date;
    const lastAria = [...r.chat].reverse().find((m) => m.role === "aria" && localParts(new Date(m.at), tz).date === today);
    // Unhandled alerts always show; handled ones show for the rest of the day.
    const alerts = r.alerts.filter((a) => !a.resolvedAt || localParts(new Date(a.at), tz).date === today).slice(0, 10);
    return {
      senior: r.senior,
      greeting: greetingFor(this.now(), tz),
      medications: meds,
      health: r.health,
      appointments: this.upcoming(r),
      timeline: [...r.timeline].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12),
      alerts,
      mood: r.mood,
      lastTalkedAt: r.lastTalkedAt,
      ariaPrompt:
        lastAria?.text ??
        (due
          ? `Hi ${r.senior.preferredName}! 😊 Your ${due.name} is due. Have you taken it?`
          : `Hi ${r.senior.preferredName}! 😊 How are you feeling today?`),
    };
  }
}

export class NotFoundError extends Error {}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const DEMO_SENIOR_ID = "dorothy";

/** Demo data: Dorothy and her daughter Sarah. Used when no database is configured. */
export function seedDemo(store: Store): void {
  const now = store.now();
  const at = (h: number, m: number) => {
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  const daysFromNow = (days: number, h: number, m: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  store.add({
    senior: {
      id: DEMO_SENIOR_ID,
      name: "Dorothy Miller",
      preferredName: "Dorothy",
      phone: "+15555550100",
      familyContacts: [{ name: "Sarah", relation: "Daughter", phone: "+15555550123", textAlerts: false }],
    },
    doses: [
      { id: "metformin-am", name: "Metformin", dose: "500 mg", instructions: "1 tablet with breakfast", time: "08:00", takenAt: now.getHours() >= 8 ? at(8, 12) : undefined, createdAt: yesterday },
      { id: "lisinopril", name: "Lisinopril", dose: "10 mg", instructions: "1 tablet with lunch", time: "13:00", createdAt: yesterday },
      { id: "atorvastatin", name: "Atorvastatin", dose: "20 mg", instructions: "1 white tablet, with water", time: "20:00", createdAt: yesterday },
    ],
    health: { steps: 2140, usualSteps: 3500, heartRate: 72, sleepMinutes: 440, bloodPressure: { systolic: 128, diastolic: 82 }, source: "Demo watch", updatedAt: now.toISOString() },
    stepHistory: {},
    appointments: [
      { id: "nurse", title: "Nurse visit", emoji: "👩‍⚕️", when: daysFromNow(3, 10, 0) },
      { id: "gp", title: "GP check-up", emoji: "🏥", when: daysFromNow(13, 14, 30) },
    ],
    timeline:
      now.getHours() >= 8
        ? [{ id: "t1", at: at(8, 12), emoji: "☕", text: "Morning check-in. Slept well, took Metformin with breakfast." }]
        : [],
    alerts: [],
    concerns: [],
    mood: { mood: "cheerful", note: "Looking forward to her walk with Margaret" },
    chat: [],
    missedAlerts: {},
  });
}
