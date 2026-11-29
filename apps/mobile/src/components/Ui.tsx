import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from "react-native";
import { colors, radius, type } from "../theme";

export function BigButton({
  emoji,
  label,
  sublabel,
  onPress,
  color = colors.primary,
  shadow = colors.primaryShadow,
  disabled,
}: {
  emoji: string;
  label: string;
  sublabel?: string;
  onPress: () => void;
  color?: string;
  shadow?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sublabel ? `${label}. ${sublabel}` : label}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.big,
        { backgroundColor: color, borderBottomColor: shadow, opacity: disabled ? 0.6 : 1 },
        pressed && { transform: [{ translateY: 3 }], borderBottomWidth: 3 },
      ]}
    >
      <Text style={styles.bigEmoji}>{emoji}</Text>
      <View>
        <Text style={styles.bigLabel}>{label}</Text>
        {sublabel ? <Text style={styles.bigSub}>{sublabel}</Text> : null}
      </View>
    </Pressable>
  );
}

export function Tile({ emoji, title, note, color, onPress }: { emoji: string; title: string; note: string; color: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${note}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, { backgroundColor: color }, pressed && { opacity: 0.8 }]}
    >
      <Text style={styles.tileEmoji}>{emoji}</Text>
      <Text style={styles.tileTitle}>{title}</Text>
      <Text style={styles.tileNote}>{note}</Text>
    </Pressable>
  );
}

export function BackLink({ onPress, label = "Home" }: { onPress: () => void; label?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${label}`} onPress={onPress} style={styles.back} hitSlop={12}>
      <Text style={styles.backText}>‹ {label}</Text>
    </Pressable>
  );
}

export function Card({ children, color = colors.white, style }: { children: ReactNode; color?: string; style?: ViewStyle }) {
  return <View style={[styles.card, { backgroundColor: color }, style]}>{children}</View>;
}

/** A labelled text box with big, readable text. */
export function Field({ label, hint, ...input }: { label: string; hint?: string } & TextInputProps) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} accessibilityLabel={label} style={styles.field} {...input} />
      {hint ? <Text style={text.muted}>{hint}</Text> : null}
    </View>
  );
}

/** A quieter button for secondary actions. */
export function LinkButton({ label, onPress, color = colors.primary }: { label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.link} hitSlop={8}>
      <Text style={[styles.linkText, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function ErrorText({ children }: { children?: string }) {
  return children ? <Text style={styles.error}>{children}</Text> : null;
}

export const text = StyleSheet.create({
  title: { fontSize: type.title, fontWeight: "900", color: colors.ink },
  body: { fontSize: type.body, color: colors.ink, lineHeight: 27 },
  muted: { fontSize: type.small, color: colors.muted },
  strong: { fontSize: type.body, fontWeight: "700", color: colors.ink },
});

const styles = StyleSheet.create({
  big: {
    borderRadius: radius.button,
    paddingVertical: 18,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    borderBottomWidth: 6,
    minHeight: 64,
  },
  bigEmoji: { fontSize: 34 },
  bigLabel: { fontSize: 26, fontWeight: "900", color: colors.white },
  bigSub: { fontSize: type.small, color: colors.onPrimarySoft },
  tile: { flex: 1, borderRadius: radius.card, padding: 16, gap: 4, minHeight: 112 },
  tileEmoji: { fontSize: 30 },
  tileTitle: { fontSize: 20, fontWeight: "700", color: colors.ink },
  tileNote: { fontSize: 16, color: colors.muted },
  back: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  backText: { fontSize: 22, fontWeight: "700", color: colors.primary },
  card: { borderRadius: radius.card, padding: 16 },
  fieldLabel: { fontSize: 18, fontWeight: "700", color: colors.ink },
  field: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.lavender,
    fontSize: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 56,
    color: colors.ink,
  },
  link: { alignSelf: "center", padding: 10, minHeight: 48, justifyContent: "center" },
  linkText: { fontSize: 18, fontWeight: "700", textDecorationLine: "underline" },
  error: { color: colors.danger, fontSize: 18, fontWeight: "700", textAlign: "center" },
});
