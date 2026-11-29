import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ApiError } from "../api";
import { BackLink, BigButton, ErrorText, Field, text } from "../components/Ui";
import { colors } from "../theme";
import { MOODS, type Mood } from "../types";

/**
 * "How are you feeling?" A senior fills it in for themselves, or a caregiver
 * fills it in after a call or visit. It sets today's mood and goes on the timeline.
 */
export function CheckIn({
  name,
  self,
  back,
  backLabel,
  onSave,
}: {
  /** The senior's name, as they like to be called. */
  name: string;
  /** True when the senior is checking in for themselves. */
  self: boolean;
  back: () => void;
  backLabel?: string;
  /** On the loved one's phone, "by" is the caregiver's name if they filled it in. */
  onSave: (mood: Mood, note: string, by?: string) => Promise<void>;
}) {
  const [mood, setMood] = useState<Mood>();
  const [note, setNote] = useState("");
  const [by, setBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const save = async () => {
    if (!mood || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await onSave(mood, note.trim(), self ? by.trim() || undefined : undefined);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That didn't save. Please try again.");
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <BackLink onPress={back} label={backLabel} />
        <Text style={text.title} accessibilityRole="header">
          {self ? "How are you feeling?" : `How is ${name} feeling?`}
        </Text>
        {!self && <Text style={text.body}>After you talk with {name}, note their mood and anything they told you.</Text>}

        <View style={styles.moods} accessibilityRole="radiogroup">
          {MOODS.map((m) => {
            const on = mood === m.mood;
            return (
              <Pressable
                key={m.mood}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={m.label}
                onPress={() => setMood(m.mood)}
                style={[styles.mood, on && styles.moodOn]}
              >
                <Text style={styles.moodEmoji}>{m.emoji}</Text>
                <Text style={[styles.moodLabel, on && { color: colors.white }]}>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Field
          label={self ? "Anything you'd like to say?" : "How do they feel? What did they say?"}
          hint="Optional. For example: knee is sore, slept well, missing the grandchildren."
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={500}
          style={[styles.note]}
        />

        {self && (
          <Field
            label={`Caregiver filling this in for ${name}?`}
            hint={`Type your name. Leave it empty if it's ${name}.`}
            value={by}
            onChangeText={setBy}
            placeholder="e.g. Maria"
            maxLength={60}
          />
        )}

        <ErrorText>{error}</ErrorText>
        {busy ? (
          <ActivityIndicator size="large" color={colors.primary} />
        ) : (
          <BigButton emoji="💾" label="Save" sublabel={mood ? undefined : "Pick a mood first"} onPress={save} disabled={!mood} />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 22, gap: 16, paddingBottom: 40 },
  moods: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" },
  mood: {
    width: 100,
    minHeight: 96,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.lavender,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  moodOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  moodEmoji: { fontSize: 36 },
  moodLabel: { fontSize: 17, fontWeight: "700", color: colors.ink },
  note: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.lavender,
    fontSize: 20,
    padding: 14,
    minHeight: 110,
    textAlignVertical: "top",
    color: colors.ink,
  },
});
