import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from "react-native";
import { ApiError } from "../api";
import { BackLink, BigButton, ErrorText, Field, text } from "../components/Ui";
import { colors } from "../theme";
import type { MedicineInput } from "../types";

/** Turns "8", "8:00", "0800", "8.30" or "20:15" into "HH:MM", or undefined if it isn't a time. */
export function parseTime(raw: string): string | undefined {
  const t = raw.trim().replace(".", ":");
  const m = t.match(/^(\d{1,2})(?::?(\d{2}))?$/);
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return undefined;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Add a daily medicine. One medicine taken twice a day is added twice, once per time. */
export function MedicineForm({ forName, back, onSave }: { forName: string; back: () => void; onSave: (m: MedicineInput) => Promise<void> }) {
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [time, setTime] = useState("");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const save = async () => {
    if (busy) return;
    const hhmm = parseTime(time);
    if (!name.trim()) return setError("Please type the medicine's name.");
    if (!hhmm) return setError("Please type a time like 8:00 or 20:30 (24-hour).");
    setBusy(true);
    setError(undefined);
    try {
      await onSave({ name: name.trim(), dose: dose.trim(), time: hhmm, instructions: instructions.trim() });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That didn't save. Please try again.");
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <BackLink onPress={back} label="Back" />
        <Text style={text.title} accessibilityRole="header">💊 Add a medicine</Text>
        <Text style={text.body}>For {forName}. Taken more than once a day? Add it once for each time.</Text>
        <Field label="Medicine name" value={name} onChangeText={setName} placeholder="e.g. Lisinopril" />
        <Field label="Dose" value={dose} onChangeText={setDose} placeholder="e.g. 10mg, 1 tablet" />
        <Field
          label="Time of day"
          hint="24-hour clock, e.g. 8:00 or 20:30."
          value={time}
          onChangeText={setTime}
          keyboardType="numbers-and-punctuation"
          placeholder="8:00"
        />
        <Field label="Instructions" value={instructions} onChangeText={setInstructions} placeholder="e.g. With breakfast" />
        <ErrorText>{error}</ErrorText>
        {busy ? <ActivityIndicator size="large" color={colors.primary} /> : <BigButton emoji="➕" label="Add medicine" onPress={save} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 22, gap: 16, paddingBottom: 40 },
});
