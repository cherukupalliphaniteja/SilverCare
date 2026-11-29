import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { LinkButton, text } from "./src/components/Ui";
import { SeniorApp } from "./src/SeniorApp";
import { Caregiver } from "./src/screens/Caregiver";
import { Welcome } from "./src/screens/Welcome";
import { clearSession, loadSession, saveSession, type Session } from "./src/session";
import { colors } from "./src/theme";

/**
 * One app for everyone. The first screen asks who is using the phone:
 * a caregiver (family member or carer) or a senior. Seniors either sign in
 * with their own account or connect with a code from their caregiver.
 */
export default function App() {
  const [session, setSession] = useState<Session | null>();

  useEffect(() => {
    loadSession().then((s) => setSession(s ?? null));
  }, []);

  const signedIn = async (s: Session) => {
    if (!(s.kind === "phone" && s.demo)) await saveSession(s);
    setSession(s);
  };

  const signOut = useCallback(async () => {
    await clearSession();
    setSession(null);
  }, []);

  let body;
  if (session === undefined) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  } else if (session === null) {
    body = <Welcome onSession={signedIn} />;
  } else if (session.kind === "account" && session.role === "caregiver") {
    body = <Caregiver session={session} onSignOut={signOut} />;
  } else if (session.seniorId) {
    body = <SeniorApp session={session} seniorId={session.seniorId} onSignOut={signOut} />;
  } else {
    // A senior account with no care profile: shouldn't happen, but don't leave them stuck.
    body = (
      <View style={styles.center}>
        <Text style={[text.body, { textAlign: "center" }]}>Your account isn't set up yet. Please sign out and sign up again.</Text>
        <LinkButton label="Sign out" onPress={signOut} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.app}>
        <StatusBar style="dark" />
        {body}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 20, padding: 24 },
});
