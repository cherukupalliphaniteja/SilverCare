import { useEffect, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BackLink, BigButton, Card, text } from "../components/Ui";
import { connectHealth, healthAvailable, healthSourceName, openHealthSettings } from "../health";
import { colors } from "../theme";
import type { TodaySnapshot } from "../types";

function Stat({ emoji, label, value, color }: { emoji: string; label: string; value: string; color: string }) {
  return (
    <Card color={color} style={{ flex: 1, gap: 2 }}>
      <Text style={{ fontSize: 26 }}>{emoji}</Text>
      <Text style={text.muted}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </Card>
  );
}

export function Health({
  today,
  back,
  connected,
  onConnected,
  onSync,
  onDisconnectPhone,
  demo,
  account,
}: {
  today: TodaySnapshot;
  back: () => void;
  connected: boolean;
  onConnected: () => void;
  onSync: () => Promise<void>;
  onDisconnectPhone: () => void;
  demo: boolean;
  /** Signed in with email and password, rather than connected with a code. */
  account?: boolean;
}) {
  const [available, setAvailable] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    healthAvailable().then(setAvailable, () => setAvailable(false));
  }, []);

  const connect = async () => {
    if (!available) {
      Alert.alert(
        `${healthSourceName()} isn't available`,
        Platform.OS === "android"
          ? "Please install or update the Health Connect app from the Play Store, then try again."
          : "Connecting a watch needs the full SilverCare app (not Expo Go).",
      );
      return;
    }
    setBusy(true);
    try {
      if (await connectHealth()) {
        onConnected();
        await onSync();
      } else {
        Alert.alert("Not connected", `SilverCare wasn't allowed to read ${healthSourceName()}. You can change this in your phone's settings.`);
      }
    } catch {
      Alert.alert("Sorry", "That didn't work. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const sync = async () => {
    setBusy(true);
    try {
      await onSync();
    } finally {
      setBusy(false);
    }
  };

  const confirmDisconnect = () =>
    Alert.alert(
      account ? "Sign out?" : "Disconnect this phone?",
      account ? "You can sign in again with your email and password." : "Your family will need to give you a new code to connect again.",
      [
      { text: "Cancel", style: "cancel" },
      { text: account ? "Sign out" : "Disconnect", style: "destructive", onPress: onDisconnectPhone },
    ]);

  const h = today.health;
  const sleep = h.sleepMinutes !== undefined ? `${Math.floor(h.sleepMinutes / 60)} h ${h.sleepMinutes % 60} m` : "–";
  const bp = h.bloodPressure ? `${h.bloodPressure.systolic}/${h.bloodPressure.diastolic}` : "–";
  const synced = h.updatedAt ? new Date(h.updatedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : undefined;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <BackLink onPress={back} />
      <Text style={text.title} accessibilityRole="header">❤️ My health</Text>

      <View style={styles.row}>
        <Stat emoji="👟" label="Steps today" value={h.steps?.toLocaleString() ?? "–"} color={colors.sky} />
        <Stat emoji="💓" label="Heart rate" value={h.heartRate ? `${h.heartRate} bpm` : "–"} color={colors.pink} />
      </View>
      <View style={styles.row}>
        <Stat emoji="😴" label="Sleep" value={sleep} color={colors.lavender} />
        <Stat emoji="🩺" label="Blood pressure" value={bp} color={colors.sun} />
      </View>

      <Text style={[text.strong, { fontSize: 22, marginTop: 4 }]}>My devices</Text>
      <Card style={styles.device}>
        <Text style={{ fontSize: 30 }}>⌚</Text>
        <View style={{ flex: 1 }}>
          <Text style={text.strong}>{h.source ?? "No device yet"}</Text>
          <Text style={[text.muted, synced && { color: colors.good, fontWeight: "700" }]}>
            {synced ? `🟢 Synced at ${synced}` : "Connect a watch to share your steps"}
          </Text>
        </View>
      </Card>

      {connected ? (
        <BigButton emoji="🔄" label={busy ? "Syncing…" : "Sync now"} onPress={sync} disabled={busy} />
      ) : (
        <BigButton emoji="⌚" label={busy ? "Connecting…" : `Connect ${healthSourceName()}`} sublabel="Steps, heart, sleep" onPress={connect} disabled={busy || available === undefined} />
      )}
      <Text style={[text.muted, { textAlign: "center" }]}>
        {connected
          ? `Reading from ${healthSourceName()} when SilverCare is open.`
          : `Works with Apple Watch, Fitbit, Samsung, Garmin and others that save to ${healthSourceName()}.`}
      </Text>
      {connected && Platform.OS === "android" && (
        <Pressable accessibilityRole="button" onPress={openHealthSettings} style={styles.link}>
          <Text style={styles.linkText}>Health Connect settings</Text>
        </Pressable>
      )}

      <Pressable accessibilityRole="button" onPress={confirmDisconnect} style={[styles.link, { marginTop: 24 }]}>
        <Text style={[styles.linkText, { color: colors.muted }]}>{demo ? "Leave the demo" : account ? "Sign out" : "Disconnect this phone from SilverCare"}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 22, gap: 12, paddingBottom: 40 },
  row: { flexDirection: "row", gap: 12 },
  value: { fontSize: 28, fontWeight: "900", color: colors.ink },
  device: { flexDirection: "row", alignItems: "center", gap: 14 },
  link: { alignSelf: "center", padding: 12, minHeight: 48 },
  linkText: { color: colors.primary, fontSize: 18, textDecorationLine: "underline" },
});
