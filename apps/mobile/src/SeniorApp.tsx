import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { ApiError, accountApi, apiFor } from "./api";
import { Aria } from "./components/Aria";
import { text } from "./components/Ui";
import { readHealth } from "./health";
import { Chat } from "./screens/Chat";
import { CheckIn } from "./screens/CheckIn";
import { Health } from "./screens/Health";
import { Home } from "./screens/Home";
import { MedicineForm } from "./screens/MedicineForm";
import { Medicines } from "./screens/Medicines";
import type { Screen } from "./screens/types";
import { healthConnected, setHealthConnected, type AccountSession, type PhoneSession } from "./session";
import { colors } from "./theme";
import type { MedicationDose, TodaySnapshot } from "./types";

/** Watch data is read when the app opens or comes back, at most this often. */
const HEALTH_SYNC_MS = 15 * 60_000;

/**
 * The senior's side of the app: Aria, medicines, how they feel, watch data and
 * "I need help". Used by a phone connected with a code, and by a senior who
 * signed in with their own account (who can also add medicines and invite family).
 */
export function SeniorApp({
  session,
  seniorId,
  onSignOut,
}: {
  session: PhoneSession | AccountSession;
  seniorId: string;
  onSignOut: () => void;
}) {
  const [screen, setScreen] = useState<Screen>("home");
  const [today, setToday] = useState<TodaySnapshot>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [watch, setWatch] = useState(false);
  const lastSync = useRef(0);

  const account = session.kind === "account";
  const demo = session.kind === "phone" && Boolean(session.demo);
  const api = useMemo(() => apiFor({ seniorId, token: session.token }), [seniorId, session.token]);

  useEffect(() => {
    healthConnected().then(setWatch);
  }, []);

  const signOut = useCallback(async () => {
    if (session.kind === "account") await accountApi(session.token).signOut();
    setWatch(false);
    onSignOut();
  }, [session, onSignOut]);

  const refresh = useCallback(async () => {
    try {
      setToday(await api.today());
      setError(undefined);
    } catch (e) {
      // The family disconnected this phone, the sign-in expired, or the demo isn't running.
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        onSignOut();
        Alert.alert(
          account ? "Please sign in again" : "Please connect again",
          account ? "Your sign-in has expired." : "This phone isn't connected to SilverCare any more. Ask your family for a new code.",
        );
        return;
      }
      setError((e as Error).message);
    }
  }, [api, account, onSignOut]);

  const syncHealth = useCallback(
    async (force = false) => {
      if (!force && Date.now() - lastSync.current < HEALTH_SYNC_MS) return;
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
  }, [refresh, syncHealth, watch]);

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

  const invite = async () => {
    try {
      const c = await api.inviteCode();
      const until = new Date(c.expiresAt).toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" });
      Alert.alert(
        "Invite a caregiver",
        `Your code is\n\n${c.code}\n\nAsk them to open SilverCare, choose "Family", sign up, then tap "I have an invite code". It works until ${until}.`,
      );
    } catch (e) {
      Alert.alert("Sorry", e instanceof ApiError ? e.message : "Couldn't make a code. Please try again.");
    }
  };

  if (!today) {
    return (
      <View style={styles.center}>
        <Aria size={150} waving />
        {error ? (
          <>
            <Text style={[text.body, { textAlign: "center" }]}>Aria can't connect right now. 😕</Text>
            <Text style={[text.muted, { textAlign: "center" }]}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={refresh} style={styles.retry}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
            {(demo || account) && (
              <Pressable accessibilityRole="button" onPress={signOut} style={{ padding: 12 }}>
                <Text style={[text.muted, { textDecorationLine: "underline" }]}>{demo ? "Leave the demo" : "Sign out"}</Text>
              </Pressable>
            )}
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.primary} />
        )}
      </View>
    );
  }

  const home = () => setScreen("home");

  switch (screen) {
    case "chat":
      return <Chat api={api} name={today.senior.preferredName} opening={today.ariaPrompt} back={home} onChanged={refresh} />;
    case "medicines":
      return <Medicines today={today} back={home} onTaken={markTaken} busy={busy} onAdd={account ? () => setScreen("add-medicine") : undefined} />;
    case "add-medicine":
      return (
        <MedicineForm
          forName="you"
          back={() => setScreen("medicines")}
          onSave={async (m) => {
            await api.addMedicine(m);
            await refresh();
            setScreen("medicines");
          }}
        />
      );
    case "checkin":
      return (
        <CheckIn
          name={today.senior.preferredName}
          self
          back={home}
          onSave={async (mood, note, by) => {
            await api.checkIn(mood, note, by);
            await refresh();
            setScreen("home");
            Alert.alert("Thank you 💜", "I've saved how you're feeling.");
          }}
        />
      );
    case "health":
      return (
        <Health
          today={today}
          back={home}
          connected={watch}
          demo={demo}
          account={account}
          onConnected={() => {
            setWatch(true);
            setHealthConnected(true);
          }}
          onSync={() => syncHealth(true)}
          onDisconnectPhone={signOut}
        />
      );
    default:
      return (
        <Home
          today={today}
          go={setScreen}
          onHelp={help}
          onInvite={account ? invite : undefined}
          onSignOut={signOut}
          signOutLabel={account ? "Sign out" : demo ? "Leave the demo" : "Disconnect this phone"}
        />
      );
  }
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 20, padding: 24 },
  retry: { backgroundColor: colors.primary, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 28, minHeight: 52 },
  retryText: { color: colors.white, fontSize: 20, fontWeight: "700" },
});
