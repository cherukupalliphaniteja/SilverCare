import { signUp } from "../actions";
import { AriaFace } from "../AriaFace";
import { AuthForm } from "../ui/AuthForm";

export default function Signup() {
  return (
    <main className="auth">
      <section className="panel auth-panel">
        <div className="panel-head">
          <AriaFace size={64} />
          <div>
            <h1 className="title small">Create a family account 🌷</h1>
            <p className="muted">You'll set up your loved one's phone next.</p>
          </div>
        </div>
        <AuthForm action={signUp} submit="Create account">
          <label>
            Your name
            <input name="name" autoComplete="name" required />
          </label>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password <span className="muted">(at least 8 characters)</span>
            <input name="password" type="password" autoComplete="new-password" minLength={8} required />
          </label>
        </AuthForm>
        <p className="muted">
          Already have an account? <a href="/login">Sign in</a>
        </p>
        <p className="muted small-print">
          SilverCare is a test version. Please use made-up details, not real health information, for now.
        </p>
      </section>
    </main>
  );
}
