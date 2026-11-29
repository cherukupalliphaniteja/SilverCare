import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Aria } from "../components/Aria";
import { BackLink, BigButton, LinkButton, text } from "../components/Ui";
import type { Session } from "../session";
import { colors } from "../theme";
import { AccountForm } from "./AccountForm";
import { Pair } from "./Pair";

type Step = "start" | "caregiver" | "senior" | "senior-account" | "senior-code";

/**
 * The first screen on a new phone. Everyone uses the same app:
 * - "Loved one or caregiver": the loved one's own phone, used by them and by
 *   the caregiver who is with them. Sign in, or connect with a code from family.
 * - "Family": sign in to follow and manage one or more loved ones.
 */
export function Welcome({ onSession }: { onSession: (s: Session) => void }) {
  const [step, setStep] = useState<Step>("start");

  if (step === "caregiver") return <AccountForm role="caregiver" onDone={onSession} onBack={() => setStep("start")} />;
  if (step === "senior-account") return <AccountForm role="senior" onDone={onSession} onBack={() => setStep("senior")} />;
  if (step === "senior-code") return <Pair onPaired={onSession} onBack={() => setStep("senior")} />;

  if (step === "senior") {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <BackLink onPress={() => setStep("start")} label="Back" />
        <Text style={[text.title, { textAlign: "center" }]} accessibilityRole="header">
          Welcome! 💜
        </Text>
        <Text style={[text.body, { textAlign: "center" }]}>How would you like to start?</Text>
        <BigButton emoji="🔢" label="I have a code" sublabel="From family, to connect this phone" onPress={() => setStep("senior-code")} />
        <BigButton
          emoji="✍️"
          label="Set it up myself"
          sublabel="Sign up or sign in with email"
          onPress={() => setStep("senior-account")}
          color={colors.good}
          shadow="#123D2C"
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={{ alignItems: "center" }}>
        <Aria size={150} waving />
      </View>
      <Text style={[text.title, { textAlign: "center" }]} accessibilityRole="header">
        Welcome to SilverCare
      </Text>
      <Text style={[text.body, { textAlign: "center" }]}>Who is using this phone?</Text>
      <BigButton emoji="👵" label="Loved one or caregiver" sublabel="Their phone, updated by them or their carer" onPress={() => setStep("senior")} />
      <BigButton
        emoji="👨‍👩‍👧"
        label="Family"
        sublabel="Follow how they're doing, get alerts"
        onPress={() => setStep("caregiver")}
        color={colors.good}
        shadow="#123D2C"
      />
      <LinkButton label="Just looking? Try the demo" onPress={() => setStep("senior-code")} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 18, paddingBottom: 40, flexGrow: 1, justifyContent: "center" },
});
