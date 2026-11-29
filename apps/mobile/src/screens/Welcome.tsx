import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Aria } from "../components/Aria";
import { BackLink, BigButton, LinkButton, text } from "../components/Ui";
import type { Session } from "../session";
import { colors } from "../theme";
import type { Role } from "../types";
import { AccountForm } from "./AccountForm";
import { ForgotPassword } from "./ForgotPassword";
import { Pair } from "./Pair";

type Side = "loved" | "family";
type Step =
  | { at: "start" }
  | { at: "side"; side: Side }
  | { at: "account"; side: Side; mode: "signin" | "signup" }
  | { at: "forgot"; side: Side }
  | { at: "code" };

const roleOf = (side: Side): Role => (side === "loved" ? "senior" : "caregiver");

/**
 * The front door. First: who is using this phone?
 * - "Loved one or caregiver": the loved one's own phone, used by them and by the
 *   caregiver who is with them. Sign in, sign up, or connect with a code from family.
 * - "Family": sign in or sign up to follow and manage one or more loved ones.
 */
export function Welcome({ onSession }: { onSession: (s: Session) => void }) {
  const [step, setStep] = useState<Step>({ at: "start" });

  if (step.at === "account") {
    return (
      <AccountForm
        key={`${step.side}-${step.mode}`}
        role={roleOf(step.side)}
        initialMode={step.mode}
        onDone={onSession}
        onBack={() => setStep({ at: "side", side: step.side })}
        onForgot={() => setStep({ at: "forgot", side: step.side })}
      />
    );
  }
  if (step.at === "forgot") return <ForgotPassword onDone={onSession} onBack={() => setStep({ at: "account", side: step.side, mode: "signin" })} />;
  if (step.at === "code") return <Pair onPaired={onSession} onBack={() => setStep({ at: "side", side: "loved" })} />;

  if (step.at === "side") {
    const loved = step.side === "loved";
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <BackLink onPress={() => setStep({ at: "start" })} label="Back" />
        <Text style={[text.title, { textAlign: "center" }]} accessibilityRole="header">
          {loved ? "Loved one or caregiver" : "Family"}
        </Text>
        <Text style={[text.body, { textAlign: "center" }]}>
          {loved ? "Welcome! 💜 Already have an account?" : "Follow how your loved one is doing. Already have an account?"}
        </Text>
        <BigButton emoji="🔑" label="Sign in" onPress={() => setStep({ at: "account", side: step.side, mode: "signin" })} />
        <BigButton
          emoji="✨"
          label="Create an account"
          sublabel={loved ? "For the loved one" : "For a family member"}
          onPress={() => setStep({ at: "account", side: step.side, mode: "signup" })}
          color={colors.good}
          shadow="#123D2C"
        />
        {loved && (
          <BigButton emoji="🔢" label="I have a code" sublabel="From family, to connect this phone" onPress={() => setStep({ at: "code" })} color={colors.ink} shadow="#000" />
        )}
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
      <BigButton emoji="👵" label="Loved one or caregiver" sublabel="Talk with Aria, medicines, how I feel" onPress={() => setStep({ at: "side", side: "loved" })} />
      <BigButton
        emoji="👨‍👩‍👧"
        label="Family"
        sublabel="See how they're doing, get alerts"
        onPress={() => setStep({ at: "side", side: "family" })}
        color={colors.good}
        shadow="#123D2C"
      />
      <LinkButton label="Just looking? Try the demo" onPress={() => setStep({ at: "code" })} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 18, paddingBottom: 40, flexGrow: 1, justifyContent: "center" },
});
