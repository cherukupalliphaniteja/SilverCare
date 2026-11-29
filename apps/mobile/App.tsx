import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ApiError, apiFor } from "./src/api";
import { Aria } from "./src/components/Aria";
import { text } from "./src/components/Ui";
import { readHealth } from "./src/health";
import { Chat } from "./src/screens/Chat";
import { Health } from "./src/screens/Health";
import { Home } from "./src/screens/Home";
import { Medicines } from "./src/screens/Medicines";
import { Pair } from "./src/screens/Pair";
import type { Screen } from "./src/screens/types";
import { clearSession, healthConnected, loadSession, saveSession, setHealthConnected, type Session } from "./src/session";
import { colors } from "./src/theme";
import type { MedicationDose, TodaySnapshot } from "./src/types";

/** Watch data is read when the app opens or comes back, at most this often. */
const HEALTH_SYNC_MS = 15 * 60_000;

export default function App() {
  const [session, setSession] = useState<Session | null>();
  const [screen, setScreen] = useState<Screen>("home");
  const [today, setToday] = useState<TodaySnapshot>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [watch, setWatch] = useState(false);
  const lastSync = useRef(0);

  const api = useMemo(() => (session ? apiFor(session) : undefined), [session]);

  useEffect(() => {
    loadSession().then((s) => setSession(s ?? null));
    healthConnected().then(setWatch);
  }, []);

  const signOut = useCallback(async () => {
    await clearSession();
    setToday(undefined);
    setWatch(false);
    setScreen("home");
    setSession(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!api) return;
    try {
      setToday(await api.today());
      setError(undefined);
    } catch (e) {
      // The family disconnected this phone, or the demo isn't running.
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        await signOut();
        Alert.alert("Please connect again", "This phone isn't connected to SilverCare any more. Ask your family for a new code.");
        return;
      }
      setError((e as Error).message);
    }
  }, [api, signOut]);

  const syncHealth = useCallback(
    async (force = false) => {
      if (!api || (!force && Date.now() - lastSync.current < HEALTH_SYNC_MS)) return;
      lastSync.current = Date.now();
      try {
        const metrics = await readHealth();
        if (metrics && Object.keys(metrics).length > 1) {
          await api.sendHealth(metrics);
          await refresh();
        }
      } catch {
        // Keep going: the family still sees everything else.
      }
    },
    [api, refresh],
  );

  useEffect(() => {
    if (!api) return;
    refresh();
    if (watch) syncHealth();
    const id = setInterval(refresh, 60_000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        refresh();
        if (watch) syncHealth();
      }
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [api, refresh, syncHealth, watch]);

  const paired = async (s: Session) => {
    if (!s.demo) await saveSession(s);
    setSession(s);
  };

  const markTaken = async (dose: MedicationDose) => {
    if (!api) return;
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
    if (!api) return;
    try {
      await api.help();
      Alert.alert("Help is on the way 💜", "Your family has been told. Stay where you are.");
    } catch {
      Alert.alert("Couldn't reach your family", "Please call them or emergency services directly.");
    }
  };

  let body;
  if (session === undefined) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  } else if (session === null || !api) {
    body = <Pair onPaired={paired} />;
  } else if (!today) {
    body = (
      <View style={styles.center}>
        <Aria size={150} waving />
        {error ? (
          <>
            <Text style={[text.body, { textAlign: "center" }]}>Aria can't connect right now. 😕</Text>
            <Text style={[text.muted, { textAlign: "center" }]}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={refresh} style={styles.retry}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
            {session.demo && (
              <Pressable accessibilityRole="button" onPress={signOut} style={{ padding: 12 }}>
                <Text style={[text.muted, { textDecorationLine: "underline" }]}>Leave the demo</Text>
              </Pressable>
            )}
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.primary} />
        )}
      </View>
    );
  } else if (screen === "chat") {
    body = <Chat api={api} name={today.senior.preferredName} opening={today.ariaPrompt} back={() => setScreen("home")} onChanged={refresh} />;
  } else if (screen === "medicines") {
    body = <Medicines today={today} back={() => setScreen("home")} onTaken={markTaken} busy={busy} />;
  } else if (screen === "health") {
    body = (
      <Health
        today={today}
        back={() => setScreen("home")}
        connected={watch}
        demo={Boolean(session.demo)}
        onConnected={() => {
          setWatch(true);
          setHealthConnected(true);
        }}
        onSync={() => syncHealth(true)}
        onDisconnectPhone={signOut}
      />
    );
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
