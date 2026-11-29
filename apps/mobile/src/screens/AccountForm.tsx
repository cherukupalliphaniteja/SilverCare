import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from "react-native";
import { accountApi, ApiError, signIn, signUp } from "../api";
import { BackLink, BigButton, ErrorText, Field, LinkButton, text } from "../components/Ui";
import type { AccountSession } from "../session";
import { colors } from "../theme";
import type { Role } from "../types";

/**
 * Sign up or sign in with email and password. role "caregiver" is shown as Family;
 * "senior" is the loved one's account, shared with their day-to-day caregiver.
 */
export function AccountForm({
  role,
  initialMode = "signin",
  onDone,
  onBack,
  onForgot,
}: {
  role: Role;
  initialMode?: "signup" | "signin";
  onDone: (s: AccountSession) => void;
  onBack: () => void;
  onForgot: () => void;
}) {
  const [mode, setMode] = useState<"signup" | "signin">(initialMode);
  const [name, setName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const senior = role === "senior";

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const r =
        mode === "signup"
          ? await signUp({ name, email, password, role, preferredName: senior ? preferredName : undefined })
          : await signIn(email, password);
      const actualRole = r.user.role ?? "caregiver";
      let seniorId = r.seniorId;
      if (actualRole === "senior" && !seniorId) seniorId = (await accountApi(r.token).me()).seniors[0]?.id;
      onDone({ kind: "account", token: r.token, role: actualRole, name: r.user.name, seniorId });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <BackLink onPress={onBack} label="Back" />
        <Text style={text.title} accessibilityRole="header">
          {mode === "signup" ? (senior ? "Set up SilverCare" : "Family sign up") : "Welcome back"}
        </Text>
        <Text style={text.body}>
          {mode === "signup"
            ? senior
              ? "Make the loved one's account. They, or their caregiver, can add medicines and tell SilverCare how they feel. Family sees every update."
              : "Make an account to follow someone you love: their medicines, how they feel, and alerts."
            : "Sign in with your email and password."}
        </Text>

        {mode === "signup" && (
          <Field label={senior ? "Loved one's full name" : "Your full name"} value={name} onChangeText={setName} autoComplete="name" textContentType="name" placeholder="e.g. Rose Patel" />
        )}
        {mode === "signup" && senior && (
          <Field
            label="What should Aria call them?"
            hint="Optional. We'll use your first name if you leave it empty."
            value={preferredName}
            onChangeText={setPreferredName}
            placeholder="e.g. Rosie"
          />
        )}
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          placeholder="you@example.com"
        />
        <Field
          label="Password"
          hint={mode === "signup" ? "At least 8 characters." : undefined}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          textContentType={mode === "signup" ? "newPassword" : "password"}
          onSubmitEditing={submit}
        />

        <ErrorText>{error}</ErrorText>
        {mode === "signin" && <LinkButton label="Forgot your password?" onPress={onForgot} />}
        {busy ? (
          <ActivityIndicator size="large" color={colors.primary} />
        ) : (
          <BigButton emoji={mode === "signup" ? "✨" : "🔑"} label={mode === "signup" ? "Create account" : "Sign in"} onPress={submit} />
        )}
        <LinkButton
          label={mode === "signup" ? "I already have an account" : "I'm new here: make an account"}
          onPress={() => {
            setError(undefined);
            setMode(mode === "signup" ? "signin" : "signup");
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 16, paddingBottom: 40 },
});
