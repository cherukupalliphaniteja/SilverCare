// The shapes this app reads from the SilverCare API (kept in step with packages/shared in the main workspace).

export type DoseStatus = "taken" | "due" | "upcoming" | "missed";

export interface MedicationDose {
  id: string;
  name: string;
  dose: string;
  instructions: string;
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

export type Role = "caregiver" | "senior";
export type Mood = "cheerful" | "calm" | "tired" | "low" | "worried";

export const MOODS: { mood: Mood; emoji: string; label: string }[] = [
  { mood: "cheerful", emoji: "😊", label: "Happy" },
  { mood: "calm", emoji: "🙂", label: "Okay" },
  { mood: "tired", emoji: "😴", label: "Tired" },
  { mood: "low", emoji: "😔", label: "Low" },
  { mood: "worried", emoji: "😟", label: "Worried" },
];

export function moodEmoji(mood: Mood): string {
  return MOODS.find((m) => m.mood === mood)?.emoji ?? "🙂";
}

export interface TimelineEntry {
  id: string;
  at: string;
  emoji: string;
  text: string;
}

export interface FamilyAlert {
  id: string;
  at: string;
  level: "info" | "watch" | "urgent";
  emoji: string;
  title: string;
  detail: string;
  resolvedAt?: string;
}

export interface TodaySnapshot {
  senior: { id: string; preferredName: string; timeZone?: string; familyContacts: { name: string; relation: string; phone: string }[] };
  greeting: string;
  medications: MedicationDose[];
  health: HealthMetrics;
  appointments: { id: string; title: string; emoji: string; when: string }[];
  ariaPrompt: string;
  timeline: TimelineEntry[];
  alerts: FamilyAlert[];
  mood: { mood: Mood; note: string };
  lastTalkedAt?: string;
}

export interface ChatReply {
  reply: string;
  scripted: boolean;
}

export interface PairResult {
  token: string;
  seniorId: string;
  preferredName: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role?: Role;
}

export interface SeniorSummary {
  id: string;
  name: string;
  preferredName: string;
}

export interface Me {
  user: User;
  seniors: SeniorSummary[];
}

export interface AuthResult {
  token: string;
  user: User;
  /** Set when a senior signs up: their own care profile. */
  seniorId?: string;
}

export interface ShareCode {
  code: string;
  expiresAt: string;
}

export interface MedicineInput {
  name: string;
  dose: string;
  instructions: string;
  time: string;
}
