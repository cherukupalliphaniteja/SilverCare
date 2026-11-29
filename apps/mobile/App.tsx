import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { api } from "./src/api";
import { Aria } from "./src/components/Aria";
import { text } from "./src/components/Ui";
import { Chat } from "./src/screens/Chat";
import { Health } from "./src/screens/Health";
import { Home } from "./src/screens/Home";
import { Medicines } from "./src/screens/Medicines";
import type { Screen } from "./src/screens/types";
import { colors } from "./src/theme";
import type { MedicationDose, TodaySnapshot } from "./src/types";

export default function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [today, setToday] = useState<TodaySnapshot>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setToday(await api.today());
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 60_000);
    return () => clearInterval(id);
  }, [refresh]);

  const markTaken = async (dose: MedicationDose) => {
    setBusy(true);
    try {
      await api.taken(dose.id);
      await refresh();
    } catch {
      Alert.alert("Sorry", "That didn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const help = async () => {
    try {
      await api.help();
      Alert.alert("Help is on the way 💜", "Your family has been told. Stay where you are.");
    } catch {
      Alert.alert("Couldn't reach your family", "Please call them or emergency services directly.");
    }
  };

  let body;
  if (!today) {
    body = (
      <View style={styles.center}>
        <Aria size={150} waving />
        {error ? (
          <>
            <Text style={[text.body, { textAlign: "center" }]}>Aria can't connect right now. 😕</Text>
            <Pressable accessibilityRole="button" onPress={refresh} style={styles.retry}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.primary} />
        )}
      </View>
    );
  } else if (screen === "chat") {
    body = <Chat name={today.senior.preferredName} opening={today.ariaPrompt} back={() => setScreen("home")} onChanged={refresh} />;
  } else if (screen === "medicines") {
    body = <Medicines today={today} back={() => setScreen("home")} onTaken={markTaken} busy={busy} />;
  } else if (screen === "health") {
    body = <Health today={today} back={() => setScreen("home")} onConnected={refresh} />;
  } else {
    body = <Home today={today} go={setScreen} onHelp={help} />;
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
  retry: { backgroundColor: colors.primary, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 28, minHeight: 52 },
  retryText: { color: colors.white, fontSize: 20, fontWeight: "700" },
});
