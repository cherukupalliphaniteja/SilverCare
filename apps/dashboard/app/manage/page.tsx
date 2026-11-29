import type { Device, TodaySnapshot, User } from "@silvercare/shared";
import { addAppointment, addMedicine, makeInvite, makePairingCode, removeAppointment, removeMedicine, removePhone, updateProfile } from "../actions";
import { api, pickSenior, requireMe, serverInfo } from "../lib/api";
import { day } from "../lib/format";
import { CodeButton } from "../ui/CodeButton";
import { PushToggle } from "../ui/PushToggle";
import { TimeZoneSelect } from "../ui/TimeZoneSelect";
import { TopBar } from "../ui/TopBar";

export const dynamic = "force-dynamic";

const VISIT_EMOJI = ["📅", "🏥", "👩‍⚕️", "🦷", "👓", "💉", "🧪", "🚗", "🎂"];

export default async function Manage({ searchParams }: { searchParams: Promise<{ s?: string; error?: string; saved?: string; welcome?: string }> }) {
  const { s: wanted, error, saved, welcome } = await searchParams;
  const { me, token } = await requireMe();
  const senior = pickSenior(me, wanted);
  const [today, family, info] = await Promise.all([
    api<TodaySnapshot>(`/api/seniors/${senior.id}/today`, { token }),
    api<{ members: User[]; phones: Device[] }>(`/api/seniors/${senior.id}/family`, { token }),
    serverInfo(),
  ]);
  const name = senior.preferredName;
  const contacts = [...senior.familyContacts, { name: "", relation: "", phone: "", textAlerts: true }];

  return (
    <>
      <TopBar seniors={me.seniors} current={senior} active="manage" userName={me.user.name} lovedOne={me.user.role === "senior"} />
      <main className="wrap stack">
        <h1 className="title">{me.user.role === "senior" ? "My care plan" : `${name}'s care plan`} ⚙️</h1>
        {welcome && (
          <p className="banner banner-info">
            🎉 {name} is set up. Now add their medicines, then connect their phone with a pairing code below.
          </p>
        )}
        {error && <p className="banner banner-urgent">{error}</p>}
        {saved && <p className="banner banner-done">✅ Saved.</p>}

        <div className="split">
          {/* ---- Medicines ---- */}
          <section className="panel grow" id="medicines">
            <h2 className="panel-title">💊 Medicines</h2>
            {today.medications.length === 0 && <p className="muted">No medicines yet.</p>}
            <ul className="rows">
              {today.medications.map((m) => (
                <li key={m.id} className="row">
                  <span className="pill">{m.time}</span>
                  <span className="grow-text">
                    <strong>{m.name}</strong> {m.dose} <span className="muted">{m.instructions}</span>
                  </span>
                  <form action={removeMedicine}>
                    <input type="hidden" name="seniorId" value={senior.id} />
                    <input type="hidden" name="doseId" value={m.id} />
                    <button className="link-button danger" type="submit" aria-label={`Remove ${m.name}`}>
                      Remove
                    </button>
                  </form>
                </li>
              ))}
            </ul>
            <form action={addMedicine} className="form inline-form">
              <input type="hidden" name="seniorId" value={senior.id} />
              <label>
                Medicine
                <input name="name" required placeholder="Metformin" />
              </label>
              <label>
                Dose
                <input name="dose" placeholder="500 mg" />
              </label>
              <label>
                Time
                <input name="time" type="time" required defaultValue="08:00" />
              </label>
              <label className="wide">
                How to take it
                <input name="instructions" placeholder="1 tablet with breakfast" />
              </label>
              <button className="btn btn-primary" type="submit">
                ➕ Add medicine
              </button>
            </form>
            <p className="muted small-print">
              Take a medicine twice a day? Add it twice, once for each time. If a dose isn't ticked off within 2 hours, Aria reminds {name} and the family gets an alert.
            </p>
          </section>

          {/* ---- Phone ---- */}
          <section className="panel lavender side" id="phone">
            <h2 className="panel-title">📱 {name}'s phone</h2>
            <p>Install the SilverCare app on {name}'s phone, then type this code into it. You only do this once.</p>
            <CodeButton action={makePairingCode} seniorId={senior.id} label="Show a pairing code" hint={`Type this into ${name}'s SilverCare app.`} />
            {family.phones.length > 0 && (
              <ul className="rows">
                {family.phones.map((p) => (
                  <li key={p.id} className="row">
                    <span className="grow-text">
                      <strong>📱 {p.name}</strong>
                      <span className="muted"> · connected {new Date(p.pairedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                    </span>
                    <form action={removePhone}>
                      <input type="hidden" name="seniorId" value={senior.id} />
                      <input type="hidden" name="deviceId" value={p.id} />
                      <button className="link-button danger" type="submit">
                        Disconnect
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="split">
          {/* ---- Visits ---- */}
          <section className="panel grow" id="visits">
            <h2 className="panel-title">📅 Visits and appointments</h2>
            {today.appointments.length === 0 && <p className="muted">Nothing planned.</p>}
            <ul className="rows">
              {today.appointments.map((a) => (
                <li key={a.id} className="row">
                  <span className="grow-text">
                    <strong>
                      {a.emoji} {a.title}
                    </strong>{" "}
                    <span className="muted">{day(a.when, senior.timeZone)}</span>
                  </span>
                  <form action={removeAppointment}>
                    <input type="hidden" name="seniorId" value={senior.id} />
                    <input type="hidden" name="appointmentId" value={a.id} />
                    <button className="link-button danger" type="submit">
                      Remove
                    </button>
                  </form>
                </li>
              ))}
            </ul>
            <form action={addAppointment} className="form inline-form">
              <input type="hidden" name="seniorId" value={senior.id} />
              <input type="hidden" name="timeZone" value={senior.timeZone ?? ""} />
              <label>
                What
                <input name="title" required placeholder="Eye test" />
              </label>
              <label>
                When <span className="muted">({name}'s time)</span>
                <input name="when" type="datetime-local" required />
              </label>
              <label>
                Emoji
                <select name="emoji" defaultValue="📅">
                  {VISIT_EMOJI.map((e) => (
                    <option key={e}>{e}</option>
                  ))}
                </select>
              </label>
              <button className="btn btn-primary" type="submit">
                ➕ Add visit
              </button>
            </form>
          </section>

          {/* ---- Family ---- */}
          <section className="panel mint side" id="family">
            <h2 className="panel-title">👨‍👩‍👧 Family on SilverCare</h2>
            <ul className="rows">
              {family.members.map((u) => (
                <li key={u.id} className="row">
                  <span className="grow-text">
                    <strong>{u.name}</strong> <span className="muted">{u.email}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p>Invite someone else to see {name}'s dashboard and get alerts:</p>
            <CodeButton action={makeInvite} seniorId={senior.id} label="Make an invite code" hint="They create an account, then enter it under “Joining your family?”." />
            <h3 className="sub-title">🔔 Alerts</h3>
            <p className="muted">
              Alerts always show here. You can also get them as{" "}
              {[info?.channels.push && "pop-up notifications", info?.channels.email && "emails", info?.channels.text && "text messages"].filter(Boolean).join(", ")}.
            </p>
            <PushToggle vapidPublicKey={info?.vapidPublicKey} />
          </section>
        </div>

        {/* ---- Profile ---- */}
        <section className="panel" id="profile">
          <h2 className="panel-title">🪪 About {name}</h2>
          <form action={updateProfile} className="form">
            <input type="hidden" name="seniorId" value={senior.id} />
            {info?.channels.text && <input type="hidden" name="textsShown" value="1" />}
            <div className="inline-form">
              <label>
                Full name
                <input name="name" defaultValue={senior.name} required />
              </label>
              <label>
                What Aria calls them
                <input name="preferredName" defaultValue={senior.preferredName} required />
              </label>
              <label>
                Their phone
                <input name="phone" type="tel" defaultValue={senior.phone ?? ""} />
              </label>
              <label>
                Time zone
                <TimeZoneSelect value={senior.timeZone} />
              </label>
            </div>
            <fieldset>
              <legend>Family contacts (shown on {name}'s phone)</legend>
              {contacts.map((c, i) => (
                <div key={i} className="inline-form">
                  <label>
                    Name
                    <input name="contactName" defaultValue={c.name} placeholder={i === contacts.length - 1 ? "Add someone" : ""} />
                  </label>
                  <label>
                    Relation
                    <input name="contactRelation" defaultValue={c.relation} placeholder="Son" />
                  </label>
                  <label>
                    Mobile
                    <input name="contactPhone" type="tel" defaultValue={c.phone} placeholder="+15551234567" />
                  </label>
                  {info?.channels.text && (
                    <label className="check">
                      <input type="checkbox" name="contactText" value={String(i)} defaultChecked={c.textAlerts !== false} /> Text alerts
                    </label>
                  )}
                </div>
              ))}
              <p className="muted small-print">To remove someone, clear their name and save.</p>
            </fieldset>
            <button className="btn btn-primary" type="submit">
              Save
            </button>
          </form>
        </section>
      </main>
    </>
  );
}
