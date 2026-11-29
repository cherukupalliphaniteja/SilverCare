import { MOOD_EMOJI, type TodaySnapshot } from "@silvercare/shared";
import { AriaFace } from "./AriaFace";
import { getToday } from "./api";

export const dynamic = "force-dynamic";

const SENIOR_ID = process.env.SILVERCARE_SENIOR_ID ?? "dorothy";

function time(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function day(iso: string) {
  return new Date(iso).toLocaleString("en-US", { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function ago(iso?: string) {
  if (!iso) return "hasn't talked to Aria yet today";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "talked to Aria just now";
  if (mins < 60) return `last talked ${mins} min ago`;
  return `last talked ${Math.round(mins / 60)} h ago`;
}

function headline(t: TodaySnapshot) {
  const name = t.senior.preferredName;
  if (t.alerts.some((a) => a.level === "urgent")) return `${name} needs you 🚨`;
  if (t.medications.some((m) => m.status === "missed")) return `${name} missed a medicine 💊`;
  if (t.mood.mood === "low" || t.mood.mood === "worried") return `${name} seems a bit down today ${MOOD_EMOJI[t.mood.mood]}`;
  if (t.mood.mood === "tired") return `${name} is having a quieter day ${MOOD_EMOJI.tired}`;
  return `${name} is doing well today ${MOOD_EMOJI[t.mood.mood]}`;
}

export default async function Dashboard() {
  let t: TodaySnapshot;
  try {
    t = await getToday(SENIOR_ID);
  } catch (err) {
    return (
      <main className="wrap">
        <section className="panel">
          <h1 className="title">Can't reach SilverCare 😕</h1>
          <p className="muted">
            Start the API with <code>npm run dev:api</code>, then refresh. ({(err as Error).message})
          </p>
        </section>
      </main>
    );
  }

  const meds = t.medications;
  const taken = meds.filter((m) => m.status === "taken").length;
  const next = meds.find((m) => m.status === "due" || m.status === "missed" || m.status === "upcoming");
  const h = t.health;
  const seniorPhone = t.senior.phone;

  return (
    <>
      <header className="topbar">
        <div className="wrap topbar-inner">
          <div className="brand">
            <span aria-hidden="true">💜</span> SilverCare
          </div>
          <nav className="nav" aria-label="Main">
            <a href="#" aria-current="page">Overview</a>
            <a href="#medicines">Medicines</a>
            <a href="#health">Health</a>
            <a href="#aria">Conversations</a>
          </nav>
        </div>
      </header>

      <main className="wrap stack">
        <div className="hero">
          <div>
            <p className="muted">
              {new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" })} · {ago(t.lastTalkedAt)}
            </p>
            <h1 className="title">{headline(t)}</h1>
          </div>
          {seniorPhone && (
            <a className="btn" href={`tel:${seniorPhone}`}>
              <span aria-hidden="true">📞</span> Call {t.senior.preferredName}
            </a>
          )}
        </div>

        {t.alerts.map((a) => (
          <div key={a.id} className={`banner banner-${a.level}`}>
            <span className="banner-emoji" aria-hidden="true">{a.emoji}</span>
            <p>
              <strong>{a.title}.</strong> {a.detail} <span className="muted">· {time(a.at)}</span>
            </p>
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
                  ? `Below her usual ${h.usualSteps.toLocaleString()}`
                  : "Around her usual"
                : "No usual yet"}
            </p>
          </section>
          <section className="card pink">
            <h2 className="card-label">💓 HEART</h2>
            <p className="card-value">{h.heartRate ? `${h.heartRate} bpm` : "–"}</p>
            <p className="card-note">{h.source ? `From ${h.source}` : "No device connected"}</p>
          </section>
        </div>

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
                  <span className="muted when">{time(e.at)}</span>
                  <span aria-hidden="true">{e.emoji}</span>
                  <span>{e.text}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="panel mint side">
            <h2 className="panel-title">📅 Coming up</h2>
            {t.appointments.map((a) => (
              <div key={a.id} className="mini">
                <strong>{a.emoji} {a.title}</strong>
                <span className="muted">{day(a.when)}</span>
              </div>
            ))}
            <h2 className="panel-title">💊 Today's medicines</h2>
            {meds.map((m) => (
              <div key={m.id} className="mini">
                <strong>{m.name} {m.dose}</strong>
                <span className={`muted status-${m.status}`}>
                  {m.time} · {m.status === "taken" && m.takenAt ? `taken at ${time(m.takenAt)} ✓` : m.status}
                </span>
              </div>
            ))}
          </section>
        </div>
      </main>
    </>
  );
}
