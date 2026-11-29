"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { talkToAria } from "../actions";

interface Line {
  who: "me" | "aria";
  text: string;
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  onerror: () => void;
  start: () => void;
  stop: () => void;
};

/** Chat with Aria in the browser: type, or press the microphone where the browser supports it. */
export function AriaChat({ seniorId, opening }: { seniorId: string; opening: string }) {
  const [lines, setLines] = useState<Line[]>([{ who: "aria", text: opening }]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    setCanListen(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition));
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [lines]);

  const speak = (text: string) => {
    try {
      const u = new SpeechSynthesisUtterance(text.replace(/\p{Extended_Pictographic}/gu, ""));
      u.rate = 0.95;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      /* no voice in this browser */
    }
  };

  const send = async (text: string, spoken = false) => {
    const message = text.trim();
    if (!message || busy) return;
    setDraft("");
    setBusy(true);
    setLines((l) => [...l, { who: "me", text: message }]);
    const r = await talkToAria(seniorId, message);
    const reply = r.reply ?? r.error ?? "Sorry, I didn't catch that. Please try again.";
    setLines((l) => [...l, { who: "aria", text: reply }]);
    if (spoken && r.reply) speak(r.reply);
    setBusy(false);
    // Aria may have ticked off a medicine or noted the mood: show it.
    router.refresh();
  };

  const listen = () => {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Rec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Rec) return;
    const rec = new Rec();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript ?? "";
      if (said) send(said, true);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognition.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="chat">
      <div className="chat-lines" aria-live="polite">
        {lines.map((l, i) => (
          <p key={i} className={`bubble ${l.who === "me" ? "bubble-me" : "bubble-aria"}`}>
            {l.text}
          </p>
        ))}
        {busy && <p className="bubble bubble-aria muted">Aria is thinking…</p>}
        <div ref={end} />
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        {canListen && (
          <button type="button" className={`btn ${listening ? "btn-danger" : "btn-soft"} mic`} onClick={listen} aria-label={listening ? "Stop listening" : "Talk to Aria"}>
            {listening ? "■ Stop" : "🎤 Talk"}
          </button>
        )}
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Type to Aria…" aria-label="Message to Aria" maxLength={2000} />
        <button className="btn btn-primary" type="submit" disabled={busy || !draft.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
