import { redirect } from "next/navigation";
import { MOOD_EMOJI, type TodaySnapshot } from "@silvercare/shared";
import { checkIn, makeInvite, takeMedicine } from "../actions";
import { AriaFace } from "../AriaFace";
import { api, requireMe } from "../lib/api";
import { time, todayLine } from "../lib/format";
import { AriaChat } from "../ui/AriaChat";
import { AutoRefresh } from "../ui/AutoRefresh";
import { CodeButton } from "../ui/CodeButton";
import { HelpButton } from "../ui/HelpButton";
import { MoodPicker } from "../ui/MoodPicker";
import { TopBar } from "../ui/TopBar";

export const dynamic = "force-dynamic";

/** The loved one's own page: talk with Aria, medicines, how they feel, and help. */
export default async function LovedOne({ searchParams }: { searchParams: Promise<{ error?: string; help?: string; felt?: string }> }) {
  const { error, help, felt } = await searchParams;
  const { me, token } = await requireMe();
  // Family and caregivers have the dashboard instead.
  if (me.user.role !== "senior") redirect("/");
  const senior = me.seniors[0];
  if (!senior) redirect("/setup");
  const tz = senior.timeZone;
  const t = await api<TodaySnapshot>(`/api/seniors/${senior.id}/today`, { token });
  const name = t.senior.preferredName;
  const due = t.medications.filter((m) => m.status !== "taken");

  return (
    <>
      <TopBar seniors={me.seniors} current={senior} active="overview" userName={me.user.name} lovedOne />
      <AutoRefresh />
      <main className="wrap stack loved">
        <div className="hero">
          <div>
            <p className="muted">{todayLine(tz)}</p>
            <h1 className="title">
              {t.greeting}, {name} 👋
            </h1>
          </div>
          <HelpButton seniorId={senior.id} />
        </div>

        {help && <p className="banner banner-urgent">💜 Help is on the way. Your family has been told. Stay where you are.</p>}
        {error && <p className="banner banner-urgent">{error}</p>}
        {felt && !error && <p className="banner banner-done">💜 Thank you for telling me how you feel.</p>}

        <div className="split">
          <section className="panel grow">
            <div className="panel-head">
              <AriaFace size={64} />
              <h2 className="panel-title">Talk with Aria</h2>
            </div>
            <AriaChat seniorId={senior.id} opening={t.ariaPrompt} />
          </section>

          <section className="panel peach side" id="medicines">
            <h2 className="panel-title">💊 My medicines today</h2>
            {t.medications.length === 0 && (
              <p className="muted">
                No medicines yet. <a href={`/manage?s=${senior.id}#medicines`}>Add one</a>.
              </p>
            )}
            {due.length === 0 && t.medications.length > 0 && <p>All done for today! 🎉</p>}
            {t.medications.map((m) => (
              <div key={m.id} className={`mini status-box-${m.status}`}>
                <strong>
                  {m.time} · {m.name} {m.dose}
                </strong>
                <span className="muted">
                  {m.status === "taken" && m.takenAt ? `Taken at ${time(m.takenAt, tz)} ✓` : m.instructions || (m.status === "missed" ? "Missed" : "")}
                </span>
                {m.status !== "taken" && (
                  <form action={takeMedicine}>
                    <input type="hidden" name="seniorId" value={senior.id} />
                    <input type="hidden" name="doseId" value={m.id} />
                    <input type="hidden" name="back" value="/aria#medicines" />
                    <button className="btn btn-primary" type="submit">
                      ✅ I've taken it
                    </button>
                  </form>
                )}
              </div>
            ))}
            <a href={`/manage?s=${senior.id}#medicines`}>Add or change medicines</a>
          </section>
        </div>

        <section className="panel lavender" id="checkin">
          <h2 className="panel-title">
            {MOOD_EMOJI[t.mood.mood]} How are you feeling?
          </h2>
          <form action={checkIn} className="form">
            <input type="hidden" name="seniorId" value={senior.id} />
            <input type="hidden" name="back" value="/aria?felt=1#checkin" />
            <MoodPicker big />
            <label>
              Anything you'd like to say? <span className="muted">(optional)</span>
              <textarea name="note" rows={3} maxLength={500} placeholder="e.g. Slept well, my knee is a bit sore" />
            </label>
            <label>
              Caregiver filling this in for {name}? <span className="muted">Type your name (leave empty if it's {name})</span>
              <input name="by" maxLength={60} autoComplete="name" placeholder="e.g. Maria" />
            </label>
            <button className="btn btn-primary" type="submit">
              Save
            </button>
          </form>
        </section>

        <section className="panel">
          <h2 className="panel-title">🤝 Add family</h2>
          <p className="muted">Give this code to a family member or caregiver. They sign up as "Family" and type it under "Joining your family?".</p>
          <CodeButton action={makeInvite} seniorId={senior.id} label="Make an invite code" hint="Share it with family." />
        </section>
      </main>
    </>
  );
}
