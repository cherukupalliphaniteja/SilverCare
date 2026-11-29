import { redirect } from "next/navigation";
import { createSenior, joinFamily } from "../actions";
import { requireMe } from "../lib/api";
import { AuthForm } from "../ui/AuthForm";
import { TimeZoneSelect } from "../ui/TimeZoneSelect";
import { TopBar } from "../ui/TopBar";

export const dynamic = "force-dynamic";

export default async function Setup() {
  const { me } = await requireMe();
  if (me.user.role === "senior") redirect("/aria");
  return (
    <>
      <TopBar seniors={me.seniors} current={me.seniors[0]} active="manage" userName={me.user.name} />
      <main className="wrap stack">
        <h1 className="title">Who are you looking after? 💜</h1>
        <div className="split">
          <section className="panel grow">
            <h2 className="panel-title">🌱 Set up someone new</h2>
            <AuthForm action={createSenior} submit="Continue">
              <label>
                Their full name
                <input name="name" required placeholder="Rose Patel" />
              </label>
              <label>
                What Aria should call them
                <input name="preferredName" placeholder="Rose" />
              </label>
              <label>
                Their phone number <span className="muted">(so you can call them from here)</span>
                <input name="phone" type="tel" placeholder="+15551234567" />
              </label>
              <label>
                Their time zone <span className="muted">(medicine times use it)</span>
                <TimeZoneSelect />
              </label>
              <fieldset>
                <legend>You, as their family contact</legend>
                <label>
                  Your name
                  <input name="myName" defaultValue={me.user.name} />
                </label>
                <label>
                  How you're related
                  <input name="myRelation" placeholder="Daughter" />
                </label>
                <label>
                  Your mobile number <span className="muted">(shown on their phone, and for text alerts if those are on)</span>
                  <input name="myPhone" type="tel" placeholder="+15551234567" />
                </label>
              </fieldset>
            </AuthForm>
          </section>
          <section className="panel mint side">
            <h2 className="panel-title">👋 Joining your family?</h2>
            <p>If someone in your family already set up SilverCare, ask them for an invite code (Care plan & settings → Family). A loved one or their caregiver can make one too, on the Aria page.</p>
            <AuthForm action={joinFamily} submit="Join">
              <label>
                Invite code
                <input name="code" required autoCapitalize="characters" placeholder="AB12CD34" />
              </label>
            </AuthForm>
          </section>
        </div>
      </main>
    </>
  );
}
