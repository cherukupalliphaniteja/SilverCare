/** Data shapes shared by the API, the family dashboard and the phone app. */

export interface Senior {
  id: string;
  name: string;
  preferredName: string;
  /** The senior's own phone, so family can call them from the dashboard. */
  phone?: string;
  familyContacts: FamilyContact[];
}

export interface FamilyContact {
  name: string;
  relation: string;
  phone: string;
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
