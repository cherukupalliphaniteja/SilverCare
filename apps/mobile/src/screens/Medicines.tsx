import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Aria } from "../components/Aria";
import { BackLink, BigButton, Card, text } from "../components/Ui";
import { colors } from "../theme";
import type { MedicationDose, TodaySnapshot } from "../types";

function timeOfDayEmoji(hhmm: string) {
  const h = Number(hhmm.split(":")[0]);
  if (h < 11) return "☀️";
  if (h < 17) return "🌤️";
  return "🌙";
}

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function Medicines({
  today,
  back,
  onTaken,
  busy,
  onAdd,
}: {
  today: TodaySnapshot;
  back: () => void;
  onTaken: (d: MedicationDose) => void;
  busy: boolean;
  /** Seniors with their own account can add medicines themselves. */
  onAdd?: () => void;
}) {
  const meds = today.medications;
  const now = meds.find((m) => m.status === "due" || m.status === "missed");
  const left = meds.filter((m) => m.status !== "taken").length;
  const cheer =
    left === 0 ? "All done for today! 🎉 Well done." : left === 1 ? "Great job today! 🌟 Just one more to go." : `You have ${left} medicines left today.`;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <BackLink onPress={back} />
      <Text style={text.title} accessibilityRole="header">💊 Today's medicines</Text>

      <View style={styles.cheer}>
        <View style={styles.avatar}><Aria size={60} faceOnly /></View>
        <View style={styles.bubble}><Text style={text.body}>{cheer}</Text></View>
      </View>

      {now && (
        <Card color={colors.peach} style={{ gap: 14 }}>
          <View style={{ gap: 4 }}>
            <Text style={styles.dueLabel}>{now.status === "missed" ? "⏰ MISSED" : "⏰ DUE NOW"} · {now.time}</Text>
            <Text style={styles.medName}>{now.name} {now.dose}</Text>
            <Text style={text.muted}>{now.instructions} 💧</Text>
          </View>
          <BigButton emoji="✅" label="I've taken it" onPress={() => onTaken(now)} disabled={busy} />
        </Card>
      )}

      {meds
        .filter((m) => m !== now)
        .map((m) => (
          <Card key={m.id} color={m.status === "taken" ? colors.mint : colors.white} style={styles.row}>
            <Text style={{ fontSize: 28 }}>{timeOfDayEmoji(m.time)}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={text.strong}>{m.name} {m.dose}</Text>
              <Text style={[text.muted, m.status === "taken" && styles.done]}>
                {m.status === "taken" && m.takenAt ? `Taken at ${clock(m.takenAt)} ✓` : `At ${m.time} · ${m.instructions}`}
              </Text>
            </View>
          </Card>
        ))}

      {onAdd ? <BigButton emoji="➕" label="Add a medicine" onPress={onAdd} color={colors.good} shadow="#123D2C" /> : null}

      <Text style={[text.muted, { textAlign: "center", marginTop: 8 }]}>You can also just tell Aria, "I took my pill."</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 22, gap: 14, paddingBottom: 40 },
  cheer: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { backgroundColor: colors.lavender, borderRadius: 32, padding: 2 },
  bubble: { flex: 1, backgroundColor: colors.white, borderRadius: 18, borderBottomLeftRadius: 6, padding: 12 },
  dueLabel: { fontSize: 16, fontWeight: "700", color: "#9A3412" },
  medName: { fontSize: 26, fontWeight: "900", color: colors.ink },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  done: { color: colors.good, fontWeight: "700" },
});
