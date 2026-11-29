/** Times on the dashboard are shown in the senior's own time zone. */
export function time(iso: string, timeZone?: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone });
}

export function day(iso: string, timeZone?: string) {
  return new Date(iso).toLocaleString("en-US", { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone });
}

export function todayLine(timeZone?: string) {
  return new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", timeZone });
}

export function ago(iso?: string) {
  if (!iso) return "hasn't talked to Aria yet";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "talked to Aria just now";
  if (mins < 60) return `last talked ${mins} min ago`;
  if (mins < 48 * 60) return `last talked ${Math.round(mins / 60)} h ago`;
  return `last talked ${Math.round(mins / 1440)} days ago`;
}

/** Turns "2026-12-01T10:30" typed in a time zone into an ISO time. */
export function zonedToIso(local: string, timeZone?: string): string {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return "";
  const [, y, mo, d, h, mi] = m.map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  // How far the zone is from UTC at about that moment (run twice for DST edges).
  let guess = asUtc;
  for (let i = 0; i < 2; i++) guess = asUtc - offsetMs(new Date(guess), timeZone);
  return new Date(guess).toISOString();
}

function offsetMs(at: Date, timeZone?: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  const shown = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute), Number(p.second));
  return shown - Math.floor(at.getTime() / 1000) * 1000;
}
