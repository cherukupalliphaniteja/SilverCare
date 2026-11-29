import * as Speech from "expo-speech";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from "react-native";
import { api } from "../api";
import { Aria } from "../components/Aria";
import { BackLink, text } from "../components/Ui";
import { colors } from "../theme";

interface Line {
  from: "me" | "aria";
  text: string;
}

const QUICK = ["I took my pill 💊", "I feel good today 😊", "My knee hurts 🦵", "I feel lonely 💜"];

export function Chat({ name, opening, back, onChanged }: { name: string; opening: string; back: () => void; onChanged: () => void }) {
  const [lines, setLines] = useState<Line[]>([{ from: "aria", text: opening }]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  const say = (words: string) => {
    Speech.stop();
    setSpeaking(true);
    // Strip emoji so the voice doesn't read them out.
    Speech.speak(words.replace(/\p{Extended_Pictographic}/gu, ""), {
      rate: 0.9,
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  useEffect(() => {
    say(opening);
    return () => {
      Speech.stop();
    };
    // Only greet once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async (message: string) => {
    const clean = message.trim();
    if (!clean || thinking) return;
    setDraft("");
    setLines((l) => [...l, { from: "me", text: clean }]);
    setThinking(true);
    try {
      const { reply } = await api.chat(clean);
      setLines((l) => [...l, { from: "aria", text: reply }]);
      say(reply);
      onChanged();
    } catch {
      const sorry = `Sorry ${name}, I can't hear you right now. Please try again in a moment.`;
      setLines((l) => [...l, { from: "aria", text: sorry }]);
    } finally {
      setThinking(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.top}>
        <BackLink onPress={back} />
        <View style={styles.ariaRow}>
          <Aria size={110} talking={speaking || thinking} />
          <Text style={[text.strong, { flex: 1 }]}>{thinking ? "Aria is thinking… 💭" : speaking ? "Aria is talking 🔊" : "Aria is listening 👂"}</Text>
        </View>
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={styles.lines} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {lines.map((l, i) => (
          <View key={i} style={[styles.bubble, l.from === "me" ? styles.me : styles.aria]}>
            <Text style={[text.body, l.from === "me" && { color: colors.white }]}>{l.text}</Text>
          </View>
        ))}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick}>
        {QUICK.map((q) => (
          <Pressable key={q} accessibilityRole="button" onPress={() => send(q)} style={styles.chip}>
            <Text style={styles.chipText}>{q}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.inputRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Type to Aria…"
          placeholderTextColor={colors.muted}
          style={styles.input}
          accessibilityLabel="Message to Aria"
          returnKeyType="send"
          onSubmitEditing={() => send(draft)}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => send(draft)} style={styles.send} disabled={thinking}>
          <Text style={{ fontSize: 26 }}>➤</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 22, paddingTop: 12, gap: 6, backgroundColor: colors.lavender, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  ariaRow: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  lines: { padding: 18, gap: 10 },
  bubble: { maxWidth: "85%", borderRadius: 20, paddingVertical: 12, paddingHorizontal: 16 },
  aria: { alignSelf: "flex-start", backgroundColor: colors.white, borderBottomLeftRadius: 6 },
  me: { alignSelf: "flex-end", backgroundColor: colors.primary, borderBottomRightRadius: 6 },
  quick: { paddingHorizontal: 18, gap: 8, paddingBottom: 8 },
  chip: { backgroundColor: colors.sun, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 16, minHeight: 48, justifyContent: "center" },
  chipText: { fontSize: 18, color: colors.ink, fontWeight: "700" },
  inputRow: { flexDirection: "row", gap: 10, padding: 14, paddingTop: 6 },
  input: { flex: 1, backgroundColor: colors.white, borderRadius: 22, paddingHorizontal: 18, fontSize: 20, minHeight: 56, color: colors.ink },
  send: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.peach, alignItems: "center", justifyContent: "center" },
});
