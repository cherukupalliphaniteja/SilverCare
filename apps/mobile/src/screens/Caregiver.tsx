import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { accountApi, ApiError, apiFor } from "../api";
import { BackLink, BigButton, Card, ErrorText, Field, LinkButton, text } from "../components/Ui";
import type { AccountSession } from "../session";
import { colors } from "../theme";
import { moodEmoji, MOODS, type MedicationDose, type Me, type SeniorSummary, type TodaySnapshot } from "../types";
import { CheckIn } from "./CheckIn";
import { MedicineForm } from "./MedicineForm";

type View_ = { at: "list" } | { at: "add" } | { at: "join" } | { at: "senior"; id: string } | { at: "checkin"; id: string } | { at: "medicine"; id: string };

function ago(iso?: string) {
  if (!iso) return undefined;
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" });
}

/**
 * The caregiver side of the app: everyone they look after, and for each one
 * today's medicines, mood check-ins, alerts and the code to connect the senior's phone.
 */
export function Caregiver({ session, onSignOut }: { session: AccountSession; onSignOut: () => void }) {
  const account = useMemo(() => accountApi(session.token), [session.token]);
  const [me, setMe] = useState<Me>();
  const [view, setView] = useState<View_>({ at: "list" });
  const [error, setError] = useState<string>();
  const opened = useRef(false);

  const loadMe = useCallback(async () => {
    try {
      const m = await account.me();
      setMe(m);
      setError(undefined);
      // Looking after just one person? Go straight to them the first time.
      if (!opened.current && m.seniors.length === 1) setView({ at: "senior", id: m.seniors[0].id });
      opened.current = true;
      return m;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        onSignOut();
        return;
      }
      setError((e as Error).message);
    }
  }, [account, onSignOut]);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const signOut = () =>
    Alert.alert("Sign out?", "You can sign in again any time.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => account.signOut().finally(onSignOut) },
    ]);

  const senior = (id: string): SeniorSummary | undefined => me?.seniors.find((s) => s.id === id);

  if (!me) {
    return (
      <View style={styles.center}>
        {error ? (
          <>
            <Text style={[text.body, { textAlign: "center" }]}>Can't reach SilverCare right now. 😕</Text>
            <Text style={[text.muted, { textAlign: "center" }]}>{error}</Text>
            <BigButton emoji="🔄" label="Try again" onPress={() => void loadMe()} />
            <LinkButton label="Sign out" onPress={onSignOut} />
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.primary} />
        )}
      </View>
    );
  }

  if (view.at === "add") {
    return (
      <AddSenior
        back={() => setView({ at: "list" })}
        onSave={async (name, preferredName) => {
          const s = await account.addSenior(name, preferredName);
          await loadMe();
          setView({ at: "senior", id: s.id });
        }}
      />
    );
  }

  if (view.at === "join") {
    return (
      <JoinWithCode
        back={() => setView({ at: "list" })}
        onSave={async (code) => {
          const s = await account.acceptInvite(code);
          await loadMe();
          setView({ at: "senior", id: s.id });
        }}
      />
    );
  }

  if (view.at === "checkin") {
    const s = senior(view.id);
    const id = view.id;
    return (
      <CheckIn
        name={s?.preferredName ?? "them"}
        self={false}
        back={() => setView({ at: "senior", id })}
        backLabel={s?.preferredName ?? "Back"}
        onSave={async (mood, note) => {
          await apiFor({ seniorId: id, token: session.token }).checkIn(mood, note);
          setView({ at: "senior", id });
        }}
      />
    );
  }

  if (view.at === "medicine") {
    const s = senior(view.id);
    const id = view.id;
    return (
      <MedicineForm
        forName={s?.preferredName ?? "them"}
        back={() => setView({ at: "senior", id })}
        onSave={async (m) => {
          await apiFor({ seniorId: id, token: session.token }).addMedicine(m);
          setView({ at: "senior", id });
        }}
      />
    );
  }

  if (view.at === "senior") {
    return (
      <SeniorCare
        key={view.id}
        seniorId={view.id}
        token={session.token}
        backLabel={me.seniors.length > 1 ? "Everyone" : undefined}
        back={() => setView({ at: "list" })}
        checkIn={() => setView({ at: "checkin", id: view.id })}
        addMedicine={() => setView({ at: "medicine", id: view.id })}
        onSignOut={signOut}
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void loadMe()} />}>
      <Text style={text.muted}>Family & caregivers</Text>
      <Text style={text.title} accessibilityRole="header">
        Hello, {me.user.name.split(" ")[0]} 👋
      </Text>
      {me.seniors.length === 0 ? (
        <Card color={colors.lavender} style={{ gap: 8 }}>
          <Text style={text.strong}>Who are you looking after?</Text>
          <Text style={text.body}>Add them below. Then you can add their medicines, note how they're feeling, and connect their phone.</Text>
        </Card>
      ) : (
        me.seniors.map((s) => (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            onPress={() => setView({ at: "senior", id: s.id })}
            style={({ pressed }) => [styles.person, pressed && { opacity: 0.8 }]}
          >
            <Text style={{ fontSize: 34 }}>👵</Text>
            <View style={{ flex: 1 }}>
              <Text style={text.strong}>{s.preferredName}</Text>
              <Text style={text.muted}>{s.name}</Text>
            </View>
            <Text style={styles.chev}>›</Text>
          </Pressable>
        ))
      )}
      <BigButton emoji="➕" label="Add someone" sublabel="A person you care for" onPress={() => setView({ at: "add" })} />
      <LinkButton label="I have an invite code from family" onPress={() => setView({ at: "join" })} />
      <LinkButton label="Sign out" onPress={signOut} color={colors.muted} />
    </ScrollView>
  );
}

/** One senior, seen by a caregiver. */
function SeniorCare({
  seniorId,
  token,
  back,
  backLabel,
  checkIn,
  addMedicine,
  onSignOut,
}: {
  seniorId: string;
  token: string;
  back: () => void;
  backLabel?: string;
  checkIn: () => void;
  addMedicine: () => void;
  onSignOut: () => void;
}) {
  const api = useMemo(() => apiFor({ seniorId, token }), [seniorId, token]);
  const [today, setToday] = useState<TodaySnapshot>();
  const [error, setError] = useState<string>();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setToday(await api.today());
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 60_000);
    return () => clearInterval(id);
  }, [refresh]);

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await refresh();
    } catch (e) {
      Alert.alert("Sorry", e instanceof ApiError ? e.message : "That didn't work. Please try again.");
    }
  };

  const showCode = async (kind: "pair" | "invite") => {
    try {
      const c = kind === "pair" ? await api.pairingCode() : await api.inviteCode();
      const code = kind === "pair" ? `${c.code.slice(0, 3)} ${c.code.slice(3)}` : c.code;
      const until = new Date(c.expiresAt).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
      Alert.alert(
        kind === "pair" ? `Code for ${today?.senior.preferredName ?? "their"} phone` : "Invite code for family",
        kind === "pair"
          ? `${code}\n\nOn their phone: open SilverCare → Loved one → I have a code, and type these numbers. Works until ${until}.`
          : `${code}\n\nAnother family member opens SilverCare → Family or caregiver, signs up, then taps "I have an invite code". Works until ${until}.`,
      );
    } catch (e) {
      Alert.alert("Sorry", e instanceof ApiError ? e.message : "Couldn't make a code. Please try again.");
    }
  };

  const removeMedicine = (m: MedicationDose) =>
    Alert.alert(`Remove ${m.name}?`, `The ${m.time} dose will stop showing every day.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => act(() => api.removeMedicine(m.id)) },
    ]);

  if (!today) {
    return (
      <View style={styles.center}>
        {error ? (
          <>
            <Text style={[text.body, { textAlign: "center" }]}>Can't load this right now. 😕</Text>
            <Text style={[text.muted, { textAlign: "center" }]}>{error}</Text>
            <BigButton emoji="🔄" label="Try again" onPress={refresh} />
            <LinkButton label="Back" onPress={back} />
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.primary} />
        )}
      </View>
    );
  }

  const name = today.senior.preferredName;
  const openAlerts = today.alerts.filter((a) => !a.resolvedAt);
  const moodLabel = MOODS.find((m) => m.mood === today.mood.mood)?.label ?? today.mood.mood;

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await refresh();
            setRefreshing(false);
          }}
        />
      }
    >
      {backLabel ? <BackLink onPress={back} label={backLabel} /> : null}
      <Text style={text.title} accessibilityRole="header">
        {name}
      </Text>

      <Card color={colors.lavender} style={styles.row}>
        <Text style={{ fontSize: 44 }}>{moodEmoji(today.mood.mood)}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={text.strong}>Feeling {moodLabel.toLowerCase()}</Text>
          <Text style={text.muted}>{today.mood.note}</Text>
          {today.lastTalkedAt ? <Text style={text.muted}>Talked to Aria {ago(today.lastTalkedAt)}</Text> : null}
        </View>
      </Card>
      <BigButton emoji="📝" label="Log a check-in" sublabel={`How is ${name} feeling?`} onPress={checkIn} />

      {openAlerts.map((a) => (
        <Card key={a.id} color={a.level === "urgent" ? "#FDE2E1" : colors.sun} style={{ gap: 8 }}>
          <Text style={text.strong}>
            {a.emoji} {a.title}
          </Text>
          <Text style={text.body}>{a.detail}</Text>
          <Text style={text.muted}>{ago(a.at)}</Text>
          <LinkButton label="Mark as handled" onPress={() => act(() => api.resolveAlert(a.id))} />
        </Card>
      ))}

      <Text style={styles.section}>💊 Medicines today</Text>
      {today.medications.length === 0 ? <Text style={text.muted}>No medicines yet.</Text> : null}
      {today.medications.map((m) => (
        <Card key={m.id} color={m.status === "taken" ? colors.mint : m.status === "missed" ? "#FDE2E1" : colors.white} style={{ gap: 8 }}>
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={text.strong}>
                {m.time} · {m.name} {m.dose}
              </Text>
              <Text style={text.muted}>
                {m.status === "taken" && m.takenAt
                  ? `Taken ${ago(m.takenAt)} ✓`
                  : m.status === "missed"
                    ? "Missed"
                    : m.status === "due"
                      ? "Due now"
                      : "Later today"}
                {m.instructions ? ` · ${m.instructions}` : ""}
              </Text>
            </View>
          </View>
          <View style={styles.actions}>
            {m.status !== "taken" ? <LinkButton label="Mark taken" onPress={() => act(() => api.taken(m.id))} /> : null}
            <LinkButton label="Remove" color={colors.danger} onPress={() => removeMedicine(m)} />
          </View>
        </Card>
      ))}
      <BigButton emoji="➕" label="Add a medicine" onPress={addMedicine} color={colors.good} shadow="#123D2C" />

      <Text style={styles.section}>🕒 Recent</Text>
      {today.timeline.slice(0, 10).map((t) => (
        <View key={t.id} style={styles.timeline}>
          <Text style={{ fontSize: 22 }}>{t.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text style={text.body}>{t.text}</Text>
            <Text style={text.muted}>{ago(t.at)}</Text>
          </View>
        </View>
      ))}

      <Text style={styles.section}>⚙️ Connect</Text>
      <BigButton emoji="📱" label="Connect their phone" sublabel="Show a 6-digit code" onPress={() => showCode("pair")} color={colors.ink} shadow="#000" />
      <LinkButton label="Invite another family member" onPress={() => showCode("invite")} />
      <LinkButton label="Sign out" onPress={onSignOut} color={colors.muted} />
    </ScrollView>
  );
}

function AddSenior({ back, onSave }: { back: () => void; onSave: (name: string, preferredName?: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await onSave(name.trim(), preferredName.trim() || undefined);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That didn't save. Please try again.");
      setBusy(false);
    }
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <BackLink onPress={back} label="Back" />
        <Text style={text.title} accessibilityRole="header">Add someone you care for</Text>
        <Field label="Their full name" value={name} onChangeText={setName} placeholder="e.g. Rose Patel" />
        <Field label="What do they like to be called?" hint="Optional. Aria will use this name." value={preferredName} onChangeText={setPreferredName} placeholder="e.g. Grandma Rose" />
        <ErrorText>{error}</ErrorText>
        {busy ? <ActivityIndicator size="large" color={colors.primary} /> : <BigButton emoji="✅" label="Add" onPress={save} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function JoinWithCode({ back, onSave }: { back: () => void; onSave: (code: string) => Promise<void> }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const save = async () => {
    if (busy || !code.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      await onSave(code.trim());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That didn't work. Please try again.");
      setBusy(false);
    }
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <BackLink onPress={back} label="Back" />
        <Text style={text.title} accessibilityRole="header">Join with an invite code</Text>
        <Text style={text.body}>Another caregiver can make this code in SilverCare under "Invite another family member".</Text>
        <Field label="Invite code" value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="e.g. AB12CD34" />
        <ErrorText>{error}</ErrorText>
        {busy ? <ActivityIndicator size="large" color={colors.primary} /> : <BigButton emoji="🤝" label="Join" onPress={save} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 22, gap: 14, paddingBottom: 48 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 18, padding: 24 },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  person: {
    backgroundColor: colors.white,
    borderRadius: 22,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 76,
  },
  chev: { fontSize: 34, color: colors.muted },
  section: { fontSize: 24, fontWeight: "900", color: colors.ink, marginTop: 10 },
  timeline: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
});
