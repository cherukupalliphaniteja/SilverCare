import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from "react-native";
import { accountApi, ApiError, forgotPassword, resetPassword } from "../api";
import { BackLink, BigButton, Card, ErrorText, Field, LinkButton, text } from "../components/Ui";
import type { AccountSession } from "../session";
import { colors } from "../theme";

/** Forgot password: email a 6-digit code, then type it with a new password. Signs in when done. */
export function ForgotPassword({ onDone, onBack }: { onDone: (s: AccountSession) => void; onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<"email" | "server-log">();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const ask = () =>
    run(async () => {
      if (!email.trim()) throw new ApiError("Please type your email.", 400);
      const r = await forgotPassword(email.trim());
      setSent(r.delivery);
    });

  const finish = () =>
    run(async () => {
      const r = await resetPassword(email.trim(), code, password);
      const role = r.user.role ?? "caregiver";
      const seniorId = role === "senior" ? (await accountApi(r.token).me()).seniors[0]?.id : undefined;
      onDone({ kind: "account", token: r.token, role, name: r.user.name, seniorId });
    });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <BackLink onPress={onBack} label="Back" />
        <Text style={text.title} accessibilityRole="header">Forgot your password? 🔑</Text>
        {!sent ? (
          <>
            <Text style={text.body}>Type your email and we'll send you a 6-digit code to set a new password.</Text>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              placeholder="you@example.com"
              onSubmitEditing={ask}
            />
            <ErrorText>{error}</ErrorText>
            {busy ? <ActivityIndicator size="large" color={colors.primary} /> : <BigButton emoji="📧" label="Email me a code" onPress={ask} />}
          </>
        ) : (
          <>
            <Card color={colors.sun}>
              <Text style={text.body}>
                {sent === "server-log"
                  ? "Email isn't set up on this SilverCare server yet, so the code was written to the server's log. Ask whoever runs it for the code."
                  : `If ${email.trim()} has an account, a code is on its way. Check your inbox (and spam).`}
              </Text>
            </Card>
            <Field
              label="6-digit code"
              value={code}
              onChangeText={(v) => setCode(v.replace(/[^\d]/g, "").slice(0, 6))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              placeholder="123456"
            />
            <Field
              label="New password"
              hint="At least 8 characters."
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              onSubmitEditing={finish}
            />
            <ErrorText>{error}</ErrorText>
            {busy ? (
              <ActivityIndicator size="large" color={colors.primary} />
            ) : (
              <BigButton emoji="✅" label="Set new password" onPress={finish} disabled={code.length !== 6 || password.length < 8} />
            )}
            <LinkButton label="Send a new code" onPress={ask} />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 16, paddingBottom: 40 },
});
