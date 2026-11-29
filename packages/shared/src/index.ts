/** Data shapes shared by the API, the family dashboard and the phone app. */

export interface Senior {
  id: string;
  name: string;
  preferredName: string;
  /** The senior's own phone, so family can call them from the dashboard. */
  phone?: string;
  /** IANA time zone, e.g. "America/Chicago". Medicine times are in this zone. */
  timeZone?: string;
  familyContacts: FamilyContact[];
}

export interface FamilyContact {
  name: string;
  relation: string;
  phone: string;
  /** Text this person when something needs the family (needs Twilio). Default true. */
  textAlerts?: boolean;
}

export type DoseStatus = "taken" | "due" | "upcoming" | "missed";

export interface MedicationDose {
  id: string;
  name: string;
  dose: string;
  instructions: string;
  /** Scheduled time as "HH:MM", 24-hour, in the senior's local time. */
  time: string;
  status: DoseStatus;
  takenAt?: string;
}

export interface HealthMetrics {
  steps?: number;
  usualSteps?: number;
  heartRate?: number;
  sleepMinutes?: number;
  bloodPressure?: { systolic: number; diastolic: number };
  source?: string;
  updatedAt?: string;
}

export interface Appointment {
  id: string;
  title: string;
  emoji: string;
  when: string;
}

export interface TimelineEntry {
  id: string;
  at: string;
  emoji: string;
  text: string;
}

export type AlertLevel = "info" | "watch" | "urgent";

export interface FamilyAlert {
  id: string;
  at: string;
  level: AlertLevel;
  emoji: string;
  title: string;
  detail: string;
  /** Who was told, e.g. "Sarah (text)", "Phani (notification)". */
  sentTo?: string[];
  /** Set when someone in the family marked it as handled. */
  resolvedAt?: string;
  resolvedBy?: string;
}

export type Mood = "cheerful" | "calm" | "tired" | "low" | "worried";

export interface ChatMessage {
  role: "senior" | "aria";
  text: string;
  at: string;
}

export interface TodaySnapshot {
  senior: Senior;
  greeting: string;
  medications: MedicationDose[];
  health: HealthMetrics;
  appointments: Appointment[];
  timeline: TimelineEntry[];
  alerts: FamilyAlert[];
  mood: { mood: Mood; note: string };
  lastTalkedAt?: string;
  ariaPrompt: string;
}

export interface ChatReply {
  reply: string;
  /** True when Aria answered from the scripted stand-in (no API key configured). */
  scripted: boolean;
}

export const MOOD_EMOJI: Record<Mood, string> = {
  cheerful: "😊",
  calm: "🙂",
  tired: "😴",
  low: "😔",
  worried: "😟",
};

export interface User {
  id: string;
  email: string;
  name: string;
}

/** What a signed-in family member can see. */
export interface Me {
  user: User;
  seniors: Senior[];
}

export interface AuthResult {
  token: string;
  user: User;
}

/** A short-lived code: a phone pairing code (6 digits) or a family invite. */
export interface ShareCode {
  code: string;
  expiresAt: string;
}

export interface PairResult {
  token: string;
  seniorId: string;
  preferredName: string;
}

export interface Device {
  id: string;
  name: string;
  pairedAt: string;
  lastSeenAt?: string;
}

export interface MedicineInput {
  name: string;
  dose: string;
  instructions: string;
  /** "HH:MM", 24-hour. */
  time: string;
}

export interface AppointmentInput {
  title: string;
  emoji?: string;
  /** ISO date-time. */
  when: string;
}

export interface SeniorInput {
  name: string;
  preferredName?: string;
  phone?: string;
  timeZone?: string;
  familyContacts?: FamilyContact[];
}

export interface ServerInfo {
  ok: boolean;
  aria: "claude" | "scripted";
  /** True when the API runs on demo data with no database. */
  demo: boolean;
  /** Which alert channels are switched on. */
  channels: { push: boolean; email: boolean; text: boolean };
  /** Public key the dashboard needs to turn on browser notifications. */
  vapidPublicKey?: string;
}
