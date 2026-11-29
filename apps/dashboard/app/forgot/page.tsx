import { AriaFace } from "../AriaFace";
import { ForgotForm } from "../ui/ForgotForm";

export default function Forgot() {
  return (
    <main className="auth">
      <section className="panel auth-panel">
        <a href="/login" className="back-link">‹ Back</a>
        <div className="panel-head">
          <AriaFace size={64} />
          <div>
            <h1 className="title small">Forgot your password? 🔑</h1>
            <p className="muted">We'll email you a 6-digit code to set a new one.</p>
          </div>
        </div>
        <ForgotForm />
      </section>
    </main>
  );
}
