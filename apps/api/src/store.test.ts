import { describe, expect, it } from "vitest";
import { scriptedReply } from "./aria.js";
import { CONCERN_DAYS_BEFORE_ALERT, Store, doseStatus, seedDemo } from "./store.js";

function storeAt(iso: string) {
  let now = new Date(iso);
  const store = new Store(() => now);
  seedDemo(store);
  return { store, setNow: (next: string) => (now = new Date(next)) };
}

describe("doseStatus", () => {
  const day = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00`);
  it("is upcoming well before the time, due around it, missed long after", () => {
    expect(doseStatus({ time: "20:00" }, day("18:00"))).toBe("upcoming");
    expect(doseStatus({ time: "20:00" }, day("19:45"))).toBe("due");
    expect(doseStatus({ time: "20:00" }, day("21:30"))).toBe("due");
    expect(doseStatus({ time: "20:00" }, day("23:00"))).toBe("missed");
  });
  it("only counts a dose as taken on the same day", () => {
    expect(doseStatus({ time: "08:00", takenAt: new Date("2026-11-28T08:10:00").toISOString() }, day("09:00"))).toBe("taken");
    expect(doseStatus({ time: "08:00", takenAt: new Date("2026-11-27T08:10:00").toISOString() }, day("09:00"))).toBe("due");
  });
});

describe("medications", () => {
  it("marks the due dose taken when the senior says so without a name", () => {
    const { store } = storeAt("2026-11-28T20:05:00");
    const reply = scriptedReply(store, "dorothy", "I took my pill");
    expect(reply).toContain("ticked that off");
    expect(store.medications("dorothy").find((m) => m.id === "atorvastatin")?.status).toBe("taken");
  });
  it("matches a dose by name", () => {
    const { store } = storeAt("2026-11-28T13:10:00");
    expect(store.markTaken("dorothy", "lisinopril")?.id).toBe("lisinopril");
  });
});

describe("concerns", () => {
  it(`alerts the family once, after ${CONCERN_DAYS_BEFORE_ALERT} separate days`, () => {
    const { store, setNow } = storeAt("2026-11-26T10:00:00");
    expect(store.noteConcern("dorothy", "knee pain", "a bit stiff").alert).toBeUndefined();
    expect(store.noteConcern("dorothy", "knee pain", "still stiff").alert).toBeUndefined(); // same day
    setNow("2026-11-27T10:00:00");
    expect(store.noteConcern("dorothy", "Knee pain", "sore").alert).toBeUndefined();
    setNow("2026-11-28T10:00:00");
    const third = store.noteConcern("dorothy", "knee pain", "hurts on the stairs");
    expect(third.alert?.level).toBe("watch");
    expect(store.noteConcern("dorothy", "knee pain", "again").alert).toBeUndefined();
    expect(store.today("dorothy").alerts).toHaveLength(1);
  });
});

describe("scripted Aria", () => {
  it("raises an urgent alert when a fall is mentioned", () => {
    const { store } = storeAt("2026-11-28T15:00:00");
    scriptedReply(store, "dorothy", "I fell in the kitchen");
    expect(store.today("dorothy").alerts[0]?.level).toBe("urgent");
  });
  it("notes pain as a concern and on the timeline", () => {
    const { store } = storeAt("2026-11-28T15:00:00");
    const reply = scriptedReply(store, "dorothy", "my knee hurts today");
    expect(reply).toContain("knee");
    expect(store.today("dorothy").timeline[0]?.text).toContain("knee pain");
  });
});
