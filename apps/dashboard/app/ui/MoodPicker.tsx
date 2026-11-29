const MOODS = [
  { mood: "cheerful", emoji: "😊", label: "Happy" },
  { mood: "calm", emoji: "🙂", label: "Okay" },
  { mood: "tired", emoji: "😴", label: "Tired" },
  { mood: "low", emoji: "😔", label: "Low" },
  { mood: "worried", emoji: "😟", label: "Worried" },
];

/** Five big mood buttons (radio inputs named "mood"). */
export function MoodPicker({ big }: { big?: boolean }) {
  return (
    <fieldset className={`moods${big ? " moods-big" : ""}`}>
      <legend>Mood</legend>
      {MOODS.map((m) => (
        <label key={m.mood} className="mood">
          <input type="radio" name="mood" value={m.mood} required />
          <span className="mood-emoji" aria-hidden="true">
            {m.emoji}
          </span>
          <span>{m.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
