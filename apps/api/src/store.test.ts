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

describe("time zones", () => {
  it("works out dose status in the senior's own time zone", () => {
    // 14:30 UTC is 08:30 in Chicago (CST, UTC-6) and 23:30 in Tokyo.
    const now = new Date("2026-11-28T14:30:00Z");
    expect(doseStatus({ time: "08:00" }, now, "America/Chicago")).toBe("due");
    expect(doseStatus({ time: "08:00" }, now, "Asia/Tokyo")).toBe("missed");
    expect(doseStatus({ time: "20:00" }, now, "America/Chicago")).toBe("upcoming");
  });
  it("counts 'taken' by the senior's local day", () => {
    // Taken 08:10 Chicago time on the 28th. At 23:00 Chicago time it is already the 29th in UTC.
    const takenAt = "2026-11-28T14:10:00Z";
    expect(doseStatus({ time: "08:00", takenAt }, new Date("2026-11-29T05:00:00Z"), "America/Chicago")).toBe("taken");
    expect(doseStatus({ time: "08:00", takenAt }, new Date("2026-11-29T14:30:00Z"), "America/Chicago")).toBe("due");
  });
});

describe("missed medicines", () => {
  it("alerts once per missed dose per day, and not for a dose added after its time", () => {
    const { store, setNow } = storeAt("2026-11-28T16:00:00");
    const alerted: string[] = [];
    store.events.alert = (_s, a) => alerted.push(a.title);
    store.addMedicine("dorothy", { name: "Vitamin D", dose: "1", instructions: "", time: "09:00" });
    store.checkMissedDoses();
    store.checkMissedDoses();
    // Lisinopril (13:00) is missed; Vitamin D was only added today.
    expect(alerted).toEqual(["Dorothy hasn't taken Lisinopril"]);
    expect(store.medications("dorothy").find((m) => m.name === "Vitamin D")?.status).toBe("upcoming");
    setNow("2026-11-29T16:00:00");
    store.checkMissedDoses();
    expect(alerted.filter((t) => t.includes("Vitamin D"))).toHaveLength(1);
  });
});

describe("steps", () => {
  it("works out her usual steps from earlier days", () => {
    const { store, setNow } = storeAt("2026-11-26T18:00:00");
    store.updateHealth("dorothy", { steps: 3000 });
    setNow("2026-11-27T18:00:00");
    store.updateHealth("dorothy", { steps: 5000 });
    setNow("2026-11-28T09:00:00");
    const h = store.updateHealth("dorothy", { steps: 400 });
    expect(h.usualSteps).toBe(4000);
    expect(h.steps).toBe(400);
  });
});
