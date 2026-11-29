import { ScrollView, StyleSheet, Text, View } from "react-native";
import { BackLink, BigButton, Card, text } from "../components/Ui";
import { connectHealthSource, healthSourceName } from "../health";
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

export function Health({ today, back, onConnected }: { today: TodaySnapshot; back: () => void; onConnected: () => void }) {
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

      <BigButton
        emoji="➕"
        label="Connect a device"
        onPress={async () => {
          if (await connectHealthSource()) onConnected();
        }}
      />
      <Text style={[text.muted, { textAlign: "center" }]}>Works with {healthSourceName()}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 22, gap: 12, paddingBottom: 40 },
  row: { flexDirection: "row", gap: 12 },
  value: { fontSize: 28, fontWeight: "900", color: colors.ink },
  device: { flexDirection: "row", alignItems: "center", gap: 14 },
});
