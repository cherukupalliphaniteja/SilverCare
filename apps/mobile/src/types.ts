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

export interface TodaySnapshot {
  senior: { id: string; preferredName: string; timeZone?: string; familyContacts: { name: string; relation: string; phone: string }[] };
  greeting: string;
  medications: MedicationDose[];
  health: HealthMetrics;
  appointments: { id: string; title: string; emoji: string; when: string }[];
  ariaPrompt: string;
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
