import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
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

export function BackLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back to home" onPress={onPress} style={styles.back} hitSlop={12}>
      <Text style={styles.backText}>‹ Home</Text>
    </Pressable>
  );
}

export function Card({ children, color = colors.white, style }: { children: ReactNode; color?: string; style?: ViewStyle }) {
  return <View style={[styles.card, { backgroundColor: color }, style]}>{children}</View>;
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
});
