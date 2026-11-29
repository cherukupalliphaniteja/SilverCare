import { redirect } from "next/navigation";
import { signIn } from "../actions";
import { AriaFace } from "../AriaFace";
import { serverInfo, sessionToken } from "../lib/api";
import { AuthForm } from "../ui/AuthForm";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  if ((await sessionToken()) && !expired) redirect("/");
  const info = await serverInfo();
  return (
    <main className="auth">
      <section className="panel auth-panel">
        <div className="panel-head">
          <AriaFace size={64} />
          <div>
            <h1 className="title small">Welcome back 💜</h1>
            <p className="muted">Loved ones, caregivers and family all sign in here.</p>
          </div>
        </div>
        {expired && <p className="banner banner-info">Please sign in again.</p>}
        {!info && <p className="banner banner-urgent">Can't reach the SilverCare API right now. Is it running?</p>}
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
          New here? <a href="/signup">Create an account</a>
        </p>
        {info?.demo && (
          <p className="banner banner-info">
            🧪 Demo mode: sign in as <code>demo@silvercare.app</code> with password <code>silvercare-demo</code> to see Dorothy.
          </p>
        )}
      </section>
    </main>
  );
}
