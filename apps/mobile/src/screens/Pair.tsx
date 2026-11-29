import * as Device from "expo-device";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ApiError, DEMO_SENIOR_ID, pair } from "../api";
import { Aria } from "../components/Aria";
import { BackLink, BigButton, text } from "../components/Ui";
import type { PhoneSession } from "../session";
import { colors } from "../theme";

/**
 * A senior connects their phone with the 6-digit code a caregiver made in SilverCare.
 * "Try the demo" opens the demo senior, which only works while the API runs without a database.
 */
export function Pair({ onPaired, onBack }: { onPaired: (s: PhoneSession) => void; onBack?: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const digits = code.replace(/\D/g, "");

  const submit = async () => {
    if (digits.length !== 6 || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const name = Device.deviceName || `${Device.manufacturer ?? ""} ${Device.modelName ?? "phone"}`.trim();
      const r = await pair(digits, name);
      onPaired({ kind: "phone", seniorId: r.seniorId, preferredName: r.preferredName, token: r.token });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        {onBack ? <BackLink onPress={onBack} label="Back" /> : null}
        <View style={{ alignItems: "center" }}>
          <Aria size={150} waving />
        </View>
        <Text style={[text.title, { textAlign: "center" }]} accessibilityRole="header">
          Hello! I'm Aria 👋
        </Text>
        <Text style={[text.body, { textAlign: "center" }]}>
          Let's connect this phone to your family. Please type the 6 numbers your caregiver gave you.
        </Text>
        <TextInput
          value={code}
          onChangeText={(v) => setCode(v.replace(/[^\d ]/g, "").slice(0, 7))}
          keyboardType="number-pad"
          placeholder="123 456"
          placeholderTextColor={colors.muted}
          style={styles.code}
          accessibilityLabel="Six digit code from your family"
          maxLength={7}
          
          onSubmitEditing={submit}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {busy ? (
          <ActivityIndicator size="large" color={colors.primary} />
        ) : (
          <BigButton emoji="🔗" label="Connect" onPress={submit} disabled={digits.length !== 6} />
        )}
        <Text style={[text.muted, { textAlign: "center" }]}>
          Caregivers: open SilverCare, pick this person, and press “Connect their phone” to get the code.
        </Text>
        <Pressable accessibilityRole="button" onPress={() => onPaired({ kind: "phone", seniorId: DEMO_SENIOR_ID, preferredName: "Dorothy", demo: true })} style={styles.demo}>
          <Text style={styles.demoText}>Just looking? Try the demo</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 18, paddingBottom: 40 },
  code: {
    backgroundColor: colors.white,
    borderRadius: 22,
    fontSize: 40,
    fontWeight: "900",
    letterSpacing: 6,
    textAlign: "center",
    minHeight: 80,
    color: colors.ink,
    borderWidth: 3,
    borderColor: colors.lavender,
  },
  error: { color: colors.danger, fontSize: 18, fontWeight: "700", textAlign: "center" },
  demo: { alignSelf: "center", padding: 12, minHeight: 48 },
  demoText: { color: colors.primary, fontSize: 18, textDecorationLine: "underline" },
});
