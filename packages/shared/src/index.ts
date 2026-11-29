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

/**
 * Who an account is for (shown as two choices at sign-up):
 * - "caregiver" is shown as **Family**: follows and manages one or more loved
 *   ones from the dashboard. Accounts made before roles existed are this.
 * - "senior" is shown as **Loved one or caregiver**: the loved one's own account,
 *   used by them and by the caregiver who is with them day to day.
 */
export type Role = "caregiver" | "senior";

export interface User {
  id: string;
  email: string;
  name: string;
  role?: Role;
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

/** A check-in: how the senior is feeling, logged by them or by a caregiver after talking with them. */
export interface CheckInInput {
  mood: Mood;
  /** How they feel, in a sentence or two. */
  note?: string;
  /** Name of the caregiver filling it in on the loved one's account or phone. */
  by?: string;
}

export const MOODS: Mood[] = ["cheerful", "calm", "tired", "low", "worried"];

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
