import { signUp } from "../actions";
import { AriaFace } from "../AriaFace";
import { AuthForm } from "../ui/AuthForm";
import { SignupFields } from "../ui/SignupFields";

export default function Signup() {
  return (
    <main className="auth">
      <section className="panel auth-panel">
        <div className="panel-head">
          <AriaFace size={64} />
          <div>
            <h1 className="title small">Join SilverCare 🌷</h1>
            <p className="muted">One account for family, caregivers and loved ones.</p>
          </div>
        </div>
        <AuthForm action={signUp} submit="Create account">
          <SignupFields />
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
