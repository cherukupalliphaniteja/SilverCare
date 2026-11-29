import { MOOD_EMOJI, type TodaySnapshot } from "@silvercare/shared";
import { redirect } from "next/navigation";
import { checkIn, resolveAlert } from "./actions";
import { AriaFace } from "./AriaFace";
import { api, pickSenior, requireMe, serverInfo } from "./lib/api";
import { ago, day, time, todayLine } from "./lib/format";
import { AutoRefresh } from "./ui/AutoRefresh";
import { MoodPicker } from "./ui/MoodPicker";
import { PushToggle } from "./ui/PushToggle";
import { TopBar } from "./ui/TopBar";

export const dynamic = "force-dynamic";

function headline(t: TodaySnapshot) {
  const name = t.senior.preferredName;
  if (t.alerts.some((a) => a.level === "urgent" && !a.resolvedAt)) return `${name} needs you 🚨`;
  if (t.medications.some((m) => m.status === "missed")) return `${name} missed a medicine 💊`;
  if (t.mood.mood === "low" || t.mood.mood === "worried") return `${name} seems a bit down today ${MOOD_EMOJI[t.mood.mood]}`;
  if (t.mood.mood === "tired") return `${name} is having a quieter day ${MOOD_EMOJI.tired}`;
  return `${name} is doing well today ${MOOD_EMOJI[t.mood.mood]}`;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ s?: string; error?: string }> }) {
  const { s: wanted, error } = await searchParams;
  const { me, token } = await requireMe();
  // A loved one who signed up themselves gets Aria, not the family dashboard.
  if (me.user.role === "senior") redirect("/aria");
  const senior = pickSenior(me, wanted);
  const tz = senior.timeZone;
  const [t, info] = await Promise.all([api<TodaySnapshot>(`/api/seniors/${senior.id}/today`, { token }), serverInfo()]);

  const meds = t.medications;
  const taken = meds.filter((m) => m.status === "taken").length;
  const next = meds.find((m) => m.status === "due" || m.status === "missed" || m.status === "upcoming");
  const h = t.health;
  const seniorPhone = t.senior.phone;

  return (
    <>
      <TopBar seniors={me.seniors} current={senior} active="overview" userName={me.user.name} />
      <AutoRefresh />

      <main className="wrap stack">
        <div className="hero">
          <div>
            <p className="muted">
              {todayLine(tz)} · {t.senior.preferredName} {ago(t.lastTalkedAt)}
            </p>
            <h1 className="title">{headline(t)}</h1>
          </div>
          <div className="hero-actions">
            <PushToggle vapidPublicKey={info?.vapidPublicKey} />
          {seniorPhone && (
            <a className="btn" href={`tel:${seniorPhone}`}>
              <span aria-hidden="true">📞</span> Call {t.senior.preferredName}
            </a>
          )}
          </div>
        </div>

        {error && <p className="banner banner-urgent">{error}</p>}
        {t.medications.length === 0 && (
          <p className="banner banner-info">
            👋 Next steps: <a href={`/manage?s=${senior.id}`}>add {t.senior.preferredName}'s medicines and connect their phone</a>.
          </p>
        )}

        {t.alerts.map((a) => (
          <div key={a.id} className={`banner banner-${a.resolvedAt ? "done" : a.level}`}>
            <span className="banner-emoji" aria-hidden="true">{a.resolvedAt ? "✅" : a.emoji}</span>
            <p className="grow-text">
              <strong>{a.title}.</strong> {a.detail} <span className="muted">· {time(a.at, tz)}</span>
              {a.sentTo?.length ? <span className="muted"> · Sent to {a.sentTo.join(", ")}</span> : null}
              {a.resolvedAt ? <span className="muted"> · Handled by {a.resolvedBy}</span> : null}
            </p>
            {!a.resolvedAt && (
              <form action={resolveAlert}>
                <input type="hidden" name="seniorId" value={senior.id} />
                <input type="hidden" name="alertId" value={a.id} />
                <button className="btn btn-soft" type="submit">
                  ✓ I've handled it
                </button>
              </form>
            )}
          </div>
        ))}

        <div className="cards">
          <section className="card peach" id="medicines">
            <h2 className="card-label">💊 MEDICINES</h2>
            <p className="card-value">{taken} of {meds.length}</p>
            <p className="card-note">
              {next
                ? `${next.name} ${next.status === "missed" ? "missed at" : next.status === "due" ? "due now," : "next at"} ${next.time}`
                : "All done for today 🎉"}
            </p>
          </section>
          <section className="card lavender">
            <h2 className="card-label">{MOOD_EMOJI[t.mood.mood]} MOOD</h2>
            <p className="card-value cap">{t.mood.mood}</p>
            <p className="card-note">{t.mood.note}</p>
          </section>
          <section className="card sky" id="health">
            <h2 className="card-label">👟 ACTIVITY</h2>
            <p className="card-value">{h.steps?.toLocaleString() ?? "–"} steps</p>
            <p className="card-note">
              {h.usualSteps && h.steps !== undefined
                ? h.steps < h.usualSteps * 0.8
                  ? `Below the usual ${h.usualSteps.toLocaleString()}`
                  : "Around the usual"
                : "No usual yet"}
            </p>
          </section>
          <section className="card pink">
            <h2 className="card-label">💓 HEART</h2>
            <p className="card-value">{h.heartRate ? `${h.heartRate} bpm` : "–"}</p>
            <p className="card-note">{h.source ? `From ${h.source}` : "No device connected"}</p>
          </section>
        </div>

        <section className="panel lavender" id="checkin">
          <h2 className="panel-title">📝 Log a check-in</h2>
          <p className="muted">Talked with {t.senior.preferredName}? Note how they're feeling and what they told you. It shows on the timeline.</p>
          <form action={checkIn} className="form">
            <input type="hidden" name="seniorId" value={senior.id} />
            <input type="hidden" name="back" value={`/?s=${senior.id}#checkin`} />
            <MoodPicker />
            <label>
              How do they feel? What did they say? <span className="muted">(optional)</span>
              <textarea name="note" rows={3} maxLength={500} placeholder="e.g. Knee is sore today, but enjoyed the walk" />
            </label>
            <button className="btn btn-primary" type="submit">Save check-in</button>
          </form>
        </section>

        <div className="split">
          <section className="panel grow" id="aria">
            <div className="panel-head">
              <AriaFace />
              <h2 className="panel-title">Today with Aria</h2>
            </div>
            {t.timeline.length === 0 && <p className="muted">Nothing yet today.</p>}
            <ol className="timeline">
              {t.timeline.map((e) => (
                <li key={e.id}>
                  <span className="muted when">{time(e.at, tz)}</span>
                  <span aria-hidden="true">{e.emoji}</span>
                  <span>{e.text}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="panel mint side">
            <h2 className="panel-title">📅 Coming up</h2>
            {t.appointments.length === 0 && <p className="muted">Nothing planned.</p>}
            {t.appointments.map((a) => (
              <div key={a.id} className="mini">
                <strong>{a.emoji} {a.title}</strong>
                <span className="muted">{day(a.when, tz)}</span>
              </div>
            ))}
            <h2 className="panel-title">💊 Today's medicines</h2>
            {meds.map((m) => (
              <div key={m.id} className="mini">
                <strong>{m.name} {m.dose}</strong>
                <span className={`muted status-${m.status}`}>
                  {m.time} · {m.status === "taken" && m.takenAt ? `taken at ${time(m.takenAt, tz)} ✓` : m.status}
                </span>
              </div>
            ))}
          </section>
        </div>
      </main>
    </>
  );
}
