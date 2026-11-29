import { Alert, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { Aria } from "../components/Aria";
import { BigButton, LinkButton, Tile, text } from "../components/Ui";
import { colors } from "../theme";
import { moodEmoji, type TodaySnapshot } from "../types";
import type { Screen } from "./types";

export function Home({
  today,
  go,
  onHelp,
  onInvite,
  onSignOut,
  signOutLabel = "Sign out",
}: {
  today: TodaySnapshot;
  go: (s: Screen) => void;
  onHelp: () => void;
  /** Seniors with their own account can invite a caregiver. */
  onInvite?: () => void;
  onSignOut: () => void;
  /** "Sign out" for an account, "Disconnect this phone" for a phone connected with a code. */
  signOutLabel?: string;
}) {
  const name = today.senior.preferredName;
  const due = today.medications.find((m) => m.status === "due" || m.status === "missed");
  const left = today.medications.filter((m) => m.status !== "taken").length;
  const family = today.senior.familyContacts[0];
  const next = today.appointments[0];
  const dateLine = new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" });

  const confirmHelp = () =>
    Alert.alert("Get help?", "Aria will tell your family right away.", [
      { text: "Cancel", style: "cancel" },
      { text: "Yes, get help", style: "destructive", onPress: onHelp },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View>
        <Text style={text.muted}>{dateLine}</Text>
        <Text style={text.title} accessibilityRole="header">
          {today.greeting}, {name} 👋
        </Text>
      </View>

      <View style={styles.ariaCard}>
        <Aria size={130} waving />
        <View style={styles.bubble}>
          <Text style={styles.bubbleName}>Aria</Text>
          <Text style={text.body}>{today.ariaPrompt}</Text>
        </View>
      </View>

      <BigButton emoji="🎤" label="Talk to Aria" sublabel="Tap and say hello" onPress={() => go("chat")} />

      <View style={styles.row}>
        <Tile
          emoji="💊"
          title="Medicines"
          note={due ? `${due.name} due ${due.time}` : left ? `${left} left today` : "All done! 🎉"}
          color={colors.peach}
          onPress={() => go("medicines")}
        />
        <Tile
          emoji="📞"
          title={family ? `Call ${family.name}` : "Call family"}
          note={family?.relation ?? "Add a contact"}
          color={colors.mint}
          onPress={() => family && Linking.openURL(`tel:${family.phone}`)}
        />
      </View>
      <View style={styles.row}>
        <Tile
          emoji="❤️"
          title="My health"
          note={today.health.steps !== undefined ? `${today.health.steps.toLocaleString()} steps` : "Connect a watch"}
          color={colors.pink}
          onPress={() => go("health")}
        />
        <Tile
          emoji="📅"
          title="My day"
          note={next ? `${next.title}, ${new Date(next.when).toLocaleDateString("en-US", { weekday: "short" })}` : "Nothing planned"}
          color={colors.sky}
          onPress={() => go("chat")}
        />
      </View>

      <View style={styles.row}>
        <Tile
          emoji={moodEmoji(today.mood.mood)}
          title="How I feel"
          note="Tell SilverCare"
          color={colors.sun}
          onPress={() => go("checkin")}
        />
        {onInvite ? <Tile emoji="🤝" title="Add family" note="Share a code with family" color={colors.lavender} onPress={onInvite} /> : null}
      </View>

      <BigButton emoji="🆘" label="I need help" onPress={confirmHelp} color={colors.danger} shadow="#912018" />

      <LinkButton
        label={signOutLabel}
        color={colors.muted}
        onPress={() =>
          Alert.alert(`${signOutLabel}?`, signOutLabel === "Sign out" ? "You can sign in again with your email and password." : "Family will need to give you a new code to connect again.", [
            { text: "Cancel", style: "cancel" },
            { text: signOutLabel, style: "destructive", onPress: onSignOut },
          ])
        }
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 22, gap: 16, paddingBottom: 40 },
  ariaCard: {
    backgroundColor: colors.lavender,
    borderRadius: 28,
    paddingTop: 14,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "flex-end",
    overflow: "hidden",
  },
  bubble: { flex: 1, backgroundColor: colors.white, borderRadius: 20, borderBottomLeftRadius: 6, padding: 14, marginBottom: 20, gap: 4 },
  bubbleName: { fontSize: 15, fontWeight: "700", color: colors.primary },
  row: { flexDirection: "row", gap: 12 },
});
