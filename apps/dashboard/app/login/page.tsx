import { redirect } from "next/navigation";
import { signIn } from "../actions";
import { AriaFace } from "../AriaFace";
import { serverInfo, sessionToken } from "../lib/api";
import { AuthForm } from "../ui/AuthForm";

export const dynamic = "force-dynamic";

/**
 * The front door. First: who are you, family or loved one / caregiver?
 * Then that side's own sign-in, with links to sign up and to reset a password.
 */
export default async function Login({ searchParams }: { searchParams: Promise<{ expired?: string; as?: string; reset?: string }> }) {
  const { expired, as, reset } = await searchParams;
  if ((await sessionToken()) && !expired) redirect("/");
  const info = await serverInfo();
  const side = as === "loved" ? "loved" : as === "family" ? "family" : undefined;

  if (!side) {
    return (
      <main className="auth">
        <section className="panel auth-panel">
          <div className="panel-head">
            <AriaFace size={72} />
            <div>
              <h1 className="title small">Welcome to SilverCare 💜</h1>
              <p className="muted">Who is using SilverCare?</p>
            </div>
          </div>
          {expired && <p className="banner banner-info">Please sign in again.</p>}
          {!info && <p className="banner banner-urgent">Can't reach the SilverCare server right now. It may be waking up: try again in a minute.</p>}
          <a className="choice" href="/login?as=loved">
            <span className="choice-emoji" aria-hidden="true">👵</span>
            <span>
              <strong>Loved one or caregiver</strong>
              <span className="muted">Talk with Aria, tick medicines, say how you feel</span>
            </span>
          </a>
          <a className="choice" href="/login?as=family">
            <span className="choice-emoji" aria-hidden="true">👨‍👩‍👧</span>
            <span>
              <strong>Family</strong>
              <span className="muted">See how your loved one is doing and get alerts</span>
            </span>
          </a>
          {info?.demo && (
            <p className="banner banner-info">
              🧪 Demo mode: sign in as Family with <code>demo@silvercare.app</code> and password <code>silvercare-demo</code>.
            </p>
          )}
        </section>
      </main>
    );
  }

  const loved = side === "loved";
  return (
    <main className="auth">
      <section className="panel auth-panel">
        <a href="/login" className="back-link">‹ Back</a>
        <div className="panel-head">
          <AriaFace size={64} />
          <div>
            <h1 className="title small">{loved ? "Loved one or caregiver" : "Family"} sign in</h1>
            <p className="muted">{loved ? "Welcome back! 💜" : "See how your loved one is doing."}</p>
          </div>
        </div>
        {expired && <p className="banner banner-info">Please sign in again.</p>}
        {reset && <p className="banner banner-done">✅ Password changed. You're signed in on this device only.</p>}
        {!info && <p className="banner banner-urgent">Can't reach the SilverCare server right now. It may be waking up: try again in a minute.</p>}
        <AuthForm action={signIn} submit="Sign in">
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
        </AuthForm>
        <p className="muted">
          <a href="/forgot">Forgot your password?</a>
        </p>
        <a className="btn btn-soft" href={`/signup?as=${side}`}>
          New here? Create an account
        </a>
        {info?.demo && !loved && (
          <p className="banner banner-info">
            🧪 Demo mode: <code>demo@silvercare.app</code> / <code>silvercare-demo</code>
          </p>
        )}
      </section>
    </main>
  );
}
