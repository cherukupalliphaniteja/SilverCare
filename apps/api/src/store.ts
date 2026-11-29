import { randomUUID } from "node:crypto";
import type {
  AlertLevel,
  Appointment,
  ChatMessage,
  DoseStatus,
  FamilyAlert,
  HealthMetrics,
  MedicationDose,
  Mood,
  Senior,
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
}

interface Concern {
  topic: string;
  /** Distinct local dates (YYYY-MM-DD) the concern came up. */
  days: string[];
  lastDetail: string;
  alerted: boolean;
}

interface SeniorRecord {
  senior: Senior;
  doses: ScheduledDose[];
  health: HealthMetrics;
  appointments: Appointment[];
  timeline: TimelineEntry[];
  alerts: FamilyAlert[];
  concerns: Concern[];
  mood: { mood: Mood; note: string };
  chat: ChatMessage[];
  lastTalkedAt?: string;
}

/** How many separate days a complaint must come up before the family hears about it. */
export const CONCERN_DAYS_BEFORE_ALERT = 3;
/** A dose is "due" from its time until this many minutes later, then "missed". */
const DUE_WINDOW_MINUTES = 120;
const MAX_CHAT_HISTORY = 30;

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function minutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function doseStatus(dose: { time: string; takenAt?: string }, now: Date): DoseStatus {
  if (dose.takenAt && dateKey(new Date(dose.takenAt)) === dateKey(now)) return "taken";
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const at = minutesOfDay(dose.time);
  if (nowMin < at - 30) return "upcoming";
  if (nowMin <= at + DUE_WINDOW_MINUTES) return "due";
  return "missed";
}

function greetingFor(now: Date): string {
  const h = now.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export class Store {
  private records = new Map<string, SeniorRecord>();

  constructor(private clock: () => Date = () => new Date()) {}

  now(): Date {
    return this.clock();
  }

  add(record: SeniorRecord): void {
    this.records.set(record.senior.id, record);
  }

  has(seniorId: string): boolean {
    return this.records.has(seniorId);
  }

  listSeniors(): Senior[] {
    return [...this.records.values()].map((r) => r.senior);
  }

  private get(seniorId: string): SeniorRecord {
    const r = this.records.get(seniorId);
    if (!r) throw new NotFoundError(`No senior with id ${seniorId}`);
    return r;
  }

  senior(seniorId: string): Senior {
    return this.get(seniorId).senior;
  }

  medications(seniorId: string): MedicationDose[] {
    const now = this.now();
    return this.get(seniorId)
      .doses.map((d) => ({ ...d, status: doseStatus(d, now) }))
      .sort((a, b) => minutesOfDay(a.time) - minutesOfDay(b.time));
  }

  /** Marks a dose taken. Accepts the dose id or a (partial, case-insensitive) medicine name. */
  markTaken(seniorId: string, idOrName: string): MedicationDose | undefined {
    const r = this.get(seniorId);
    const now = this.now();
    const needle = idOrName.trim().toLowerCase();
    const notTaken = r.doses.filter((d) => doseStatus(d, now) !== "taken");
    const byName = (d: ScheduledDose) =>
      d.id === idOrName || d.name.toLowerCase().includes(needle) || needle.includes(d.name.toLowerCase());
    // Prefer one that is due now, then the earliest untaken one.
    const match =
      notTaken.find((d) => byName(d) && doseStatus(d, now) === "due") ?? notTaken.find(byName);
    if (!match) return undefined;
    match.takenAt = now.toISOString();
    this.addTimeline(seniorId, "💊", `Took ${match.name} ${match.dose}.`);
    return { ...match, status: "taken" };
  }

  /** The dose that is due right now, if any, for "I took my pill" with no name. */
  dueDose(seniorId: string): MedicationDose | undefined {
    return this.medications(seniorId).find((d) => d.status === "due");
  }

  updateHealth(seniorId: string, metrics: HealthMetrics): HealthMetrics {
    const r = this.get(seniorId);
    r.health = { ...r.health, ...metrics, updatedAt: this.now().toISOString() };
    return r.health;
  }

  addTimeline(seniorId: string, emoji: string, text: string): TimelineEntry {
    const entry = { id: randomUUID(), at: this.now().toISOString(), emoji, text };
    this.get(seniorId).timeline.unshift(entry);
    return entry;
  }

  raiseAlert(seniorId: string, level: AlertLevel, emoji: string, title: string, detail: string): FamilyAlert {
    const alert = { id: randomUUID(), at: this.now().toISOString(), level, emoji, title, detail };
    this.get(seniorId).alerts.unshift(alert);
    return alert;
  }

  /**
   * Records a health complaint. When the same topic comes up on
   * CONCERN_DAYS_BEFORE_ALERT separate days, the family gets one "watch" alert.
   */
  noteConcern(seniorId: string, topic: string, detail: string): { days: number; alert?: FamilyAlert } {
    const r = this.get(seniorId);
    const key = topic.trim().toLowerCase();
    const today = dateKey(this.now());
    let concern = r.concerns.find((c) => c.topic === key);
    if (!concern) {
      concern = { topic: key, days: [], lastDetail: detail, alerted: false };
      r.concerns.push(concern);
    }
    if (!concern.days.includes(today)) concern.days.push(today);
    concern.lastDetail = detail;
    let alert: FamilyAlert | undefined;
    if (!concern.alerted && concern.days.length >= CONCERN_DAYS_BEFORE_ALERT) {
      concern.alerted = true;
      alert = this.raiseAlert(
        seniorId,
        "watch",
        "🩺",
        `${capitalize(topic)} mentioned ${concern.days.length} days in a row`,
        `Latest: "${detail}". It may be worth booking a check-up.`,
      );
    }
    return { days: concern.days.length, alert };
  }

  setMood(seniorId: string, mood: Mood, note: string): void {
    this.get(seniorId).mood = { mood, note };
  }

  chatHistory(seniorId: string): ChatMessage[] {
    return this.get(seniorId).chat;
  }

  addChat(seniorId: string, role: ChatMessage["role"], text: string): void {
    const r = this.get(seniorId);
    r.chat.push({ role, text, at: this.now().toISOString() });
    if (r.chat.length > MAX_CHAT_HISTORY) r.chat.splice(0, r.chat.length - MAX_CHAT_HISTORY);
    if (role === "senior") r.lastTalkedAt = this.now().toISOString();
  }

  today(seniorId: string): TodaySnapshot {
    const r = this.get(seniorId);
    const meds = this.medications(seniorId);
    const due = meds.find((m) => m.status === "due");
    const lastAria = [...r.chat].reverse().find((m) => m.role === "aria");
    return {
      senior: r.senior,
      greeting: greetingFor(this.now()),
      medications: meds,
      health: r.health,
      appointments: r.appointments,
      timeline: [...r.timeline].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12),
      alerts: r.alerts.slice(0, 10),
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
  store.add({
    senior: {
      id: "dorothy",
      name: "Dorothy Miller",
      preferredName: "Dorothy",
      phone: "+15555550100",
      familyContacts: [{ name: "Sarah", relation: "Daughter", phone: "+15555550123" }],
    },
    doses: [
      { id: "metformin-am", name: "Metformin", dose: "500 mg", instructions: "1 tablet with breakfast", time: "08:00", takenAt: now.getHours() >= 8 ? at(8, 12) : undefined },
      { id: "lisinopril", name: "Lisinopril", dose: "10 mg", instructions: "1 tablet with lunch", time: "13:00" },
      { id: "atorvastatin", name: "Atorvastatin", dose: "20 mg", instructions: "1 white tablet, with water", time: "20:00" },
    ],
    health: { steps: 2140, usualSteps: 3500, heartRate: 72, sleepMinutes: 440, bloodPressure: { systolic: 128, diastolic: 82 }, source: "Demo watch", updatedAt: now.toISOString() },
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
  });
}
