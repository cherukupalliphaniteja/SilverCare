import Anthropic from "@anthropic-ai/sdk";
import type { ChatReply, Mood } from "@silvercare/shared";
import type { Store } from "./store.js";

/**
 * Aria: the companion the senior talks to.
 *
 * With ANTHROPIC_API_KEY set, Aria is Claude with four small tools that write
 * to the care record. Without a key she answers from a scripted stand-in, so
 * the whole app can be tried with no accounts at all.
 */

const MODEL = process.env.SILVERCARE_MODEL || "claude-opus-5-5";
const MAX_TOOL_ROUNDS = 4;
const MOODS: Mood[] = ["cheerful", "calm", "tired", "low", "worried"];

function personality(name: string, context: string): string {
  return `You are Aria, a warm, patient companion and gentle nurse figure for ${name}, an older adult who talks to you through a phone app, often by voice.

How you talk:
- Short, friendly replies: one to three sentences. Plain words, no jargon, no lists or markdown, because your reply is read aloud.
- An occasional emoji is welcome (😊 🌷 ☕), at most one per reply.
- Ask at most one question at a time. Remember what ${name} tells you and bring it up later.
- You are not a doctor. Never diagnose or change medication. For anything worrying, encourage ${name} to talk to their nurse, doctor or family.
- If ${name} describes an emergency (a fall, chest pain, trouble breathing, confusion), tell them calmly that you are letting their family know, call alert_family, and suggest calling emergency services.

Use your tools quietly, without announcing them:
- log_medication when ${name} says they took a medicine.
- note_health_concern when they mention pain, a symptom or a health worry.
- record_mood once per conversation turn where their mood is clear.
- alert_family only for something the family should hear about now.

What you know today:
${context}`;
}

function contextFor(store: Store, seniorId: string): string {
  const t = store.today(seniorId);
  const meds = t.medications.map((m) => `- ${m.name} ${m.dose} at ${m.time}: ${m.status}`).join("\n");
  const visits = t.appointments
    .map((a) => `- ${a.title} on ${new Date(a.when).toLocaleString("en-US", { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: t.senior.timeZone })}`)
    .join("\n");
  return `It is ${store.now().toLocaleString("en-US", { weekday: "long", hour: "numeric", minute: "2-digit", timeZone: t.senior.timeZone })}.
Medicines today:
${meds || "- none"}
Coming up:
${visits || "- nothing scheduled"}
Steps today: ${t.health.steps ?? "unknown"}.`;
}

const TOOLS = [
  {
    name: "log_medication",
    description: "Record that the senior has just taken one of today's medicines.",
    strict: true,
    input_schema: {
      type: "object" as const,
      properties: { medication_name: { type: "string", description: "Medicine name as the senior said it, or 'unknown' if they did not say." } },
      required: ["medication_name"],
      additionalProperties: false,
    },
  },
  {
    name: "note_health_concern",
    description: "Record a symptom or health worry the senior mentioned, so patterns over several days can be noticed.",
    strict: true,
    input_schema: {
      type: "object" as const,
      properties: {
        topic: { type: "string", description: "A short, stable label such as 'knee pain', 'dizziness' or 'poor sleep'." },
        detail: { type: "string", description: "What the senior said, briefly." },
      },
      required: ["topic", "detail"],
      additionalProperties: false,
    },
  },
  {
    name: "record_mood",
    description: "Record the senior's mood as it comes across in this conversation.",
    strict: true,
    input_schema: {
      type: "object" as const,
      properties: {
        mood: { type: "string", enum: MOODS },
        note: { type: "string", description: "One short phrase explaining the mood, for the family dashboard." },
      },
      required: ["mood", "note"],
      additionalProperties: false,
    },
  },
  {
    name: "alert_family",
    description: "Tell the senior's family right away. Only for falls, emergencies, or something that should not wait for the evening.",
    strict: true,
    input_schema: {
      type: "object" as const,
      properties: { reason: { type: "string", description: "What happened, in one sentence." } },
      required: ["reason"],
      additionalProperties: false,
    },
  },
];

/** Runs one tool call against the store and returns the text sent back to Claude. */
export function runTool(store: Store, seniorId: string, name: string, input: Record<string, unknown>): string {
  switch (name) {
    case "log_medication": {
      const requested = String(input.medication_name ?? "unknown");
      const dose =
        requested === "unknown"
          ? (() => {
              const due = store.dueDose(seniorId);
              return due ? store.markTaken(seniorId, due.id) : undefined;
            })()
          : store.markTaken(seniorId, requested);
      return dose ? `Logged ${dose.name} ${dose.dose} as taken.` : "No matching untaken medicine today; nothing logged.";
    }
    case "note_health_concern": {
      const { days, alert } = store.noteConcern(seniorId, String(input.topic), String(input.detail));
      store.addTimeline(seniorId, "🩺", `Mentioned ${String(input.topic)}: "${String(input.detail)}"`);
      return alert
        ? `Noted. This has come up on ${days} days, so the family has been told and a check-up suggested.`
        : `Noted (${days} day${days === 1 ? "" : "s"} so far).`;
    }
    case "record_mood": {
      const mood = MOODS.includes(input.mood as Mood) ? (input.mood as Mood) : "calm";
      store.setMood(seniorId, mood, String(input.note ?? ""));
      return "Mood recorded.";
    }
    case "alert_family": {
      store.raiseAlert(seniorId, "urgent", "🚨", "Aria alerted the family", String(input.reason));
      return "Family alerted.";
    }
    default:
      return `Unknown tool ${name}.`;
  }
}

export class Aria {
  private client?: Anthropic;

  constructor(private store: Store, apiKey = process.env.ANTHROPIC_API_KEY) {
    if (apiKey) this.client = new Anthropic({ apiKey });
  }

  get live(): boolean {
    return Boolean(this.client);
  }

  async chat(seniorId: string, text: string): Promise<ChatReply> {
    const history = this.store.chatHistory(seniorId).slice();
    this.store.addChat(seniorId, "senior", text);
    const reply = this.client ? await this.claudeReply(seniorId, history, text) : scriptedReply(this.store, seniorId, text);
    this.store.addChat(seniorId, "aria", reply);
    return { reply, scripted: !this.client };
  }

  private async claudeReply(
    seniorId: string,
    history: { role: "senior" | "aria"; text: string }[],
    text: string,
  ): Promise<string> {
    const client = this.client!;
    const senior = this.store.senior(seniorId);
    const messages: Anthropic.Beta.BetaMessageParam[] = [
      ...history.map((m) => ({ role: m.role === "senior" ? ("user" as const) : ("assistant" as const), content: m.text })),
      { role: "user", content: text },
    ];
    // The API needs the conversation to start with a user turn.
    while (messages.length && messages[0].role !== "user") messages.shift();

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 2000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: personality(senior.preferredName, contextFor(this.store, seniorId)),
        tools: TOOLS,
        messages,
      });

      if (response.stop_reason === "refusal") {
        return "I'm sorry, I can't help with that one. Shall we talk about something else? 🌷";
      }

      const toolUses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
        const said = response.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join(" ")
          .trim();
        return said || "I'm here with you. 😊";
      }

      messages.push({ role: "assistant", content: response.content as Anthropic.Beta.BetaContentBlockParam[] });
      messages.push({
        role: "user",
        content: toolUses.map((use) => {
          let result: string;
          let isError = false;
          try {
            result = runTool(this.store, seniorId, use.name, (use.input ?? {}) as Record<string, unknown>);
          } catch (err) {
            result = `Tool failed: ${(err as Error).message}`;
            isError = true;
          }
          return { type: "tool_result" as const, tool_use_id: use.id, content: result, is_error: isError };
        }),
      });
    }
    return "I'm here with you. 😊";
  }
}

/** Keyword-based stand-in for Claude, so the app works with no API key. */
export function scriptedReply(store: Store, seniorId: string, text: string): string {
  const name = store.senior(seniorId).preferredName;
  const t = text.toLowerCase();

  if (/\b(fell|fall|fallen|can't get up|chest pain|can't breathe)\b/.test(t)) {
    runTool(store, seniorId, "alert_family", { reason: `${name} said: "${text}"` });
    return `I'm letting your family know right now, ${name}. If you are hurt, please call emergency services. I'm staying right here with you.`;
  }
  if (/\b(took|taken|had)\b.*\b(pill|pills|medicine|medication|tablet|tablets)\b/.test(t) || /\b(took|taken)\b/.test(t)) {
    const med = store.medications(seniorId).find((m) => m.status !== "taken" && t.includes(m.name.toLowerCase()));
    const result = runTool(store, seniorId, "log_medication", { medication_name: med?.name ?? "unknown" });
    return result.startsWith("Logged")
      ? `Wonderful, ${name}! 🌟 I've ticked that off for today.`
      : `Thank you, ${name}. It looks like everything for now is already ticked off. 😊`;
  }
  const pain = t.match(/\b(knee|back|hip|head|stomach|chest|leg|arm|shoulder)\b.*\b(hurt|hurts|ache|aches|pain|sore|stiff)\b|\b(hurt|pain|sore|ache|stiff)\b.*\b(knee|back|hip|head|stomach|leg|arm|shoulder)\b/);
  if (pain) {
    const part = pain[1] && !["hurt", "pain", "sore", "ache", "stiff"].includes(pain[1]) ? pain[1] : pain[4] ?? "body";
    runTool(store, seniorId, "note_health_concern", { topic: `${part} pain`, detail: text });
    runTool(store, seniorId, "record_mood", { mood: "tired", note: `Mentioned ${part} pain` });
    return `I'm sorry your ${part} is bothering you, ${name}. I've made a note of it. Would a warm cup of tea and a little rest help? ☕`;
  }
  if (/\b(lonely|sad|miss|alone|down)\b/.test(t)) {
    runTool(store, seniorId, "record_mood", { mood: "low", note: "Feeling a bit lonely" });
    return `I'm right here, ${name}, and I'm glad you told me. Would you like to call ${store.senior(seniorId).familyContacts[0]?.name ?? "your family"}, or shall we chat for a while? 💜`;
  }
  if (/\b(good|great|lovely|wonderful|happy|nice)\b/.test(t)) {
    runTool(store, seniorId, "record_mood", { mood: "cheerful", note: "In good spirits" });
    return `That makes me so happy to hear, ${name}! 😊 Tell me more?`;
  }
  return `I'm listening, ${name}. 😊 Tell me more about your day.`;
}
