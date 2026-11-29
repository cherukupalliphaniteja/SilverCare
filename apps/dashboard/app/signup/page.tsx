import { signUp } from "../actions";
import { AriaFace } from "../AriaFace";
import { AuthForm } from "../ui/AuthForm";
import { SignupFields } from "../ui/SignupFields";

export default async function Signup({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const { as } = await searchParams;
  const role = as === "loved" ? "senior" : as === "family" ? "caregiver" : undefined;
  const title = role === "senior" ? "Create the loved one's account 🌷" : role === "caregiver" ? "Create a family account 🌷" : "Join SilverCare 🌷";
  const sub =
    role === "senior"
      ? "Used by your loved one, and by the caregiver who is with them day to day."
      : role === "caregiver"
        ? "Follow how your loved one is doing and get alerts, from anywhere."
        : "Pick who you are. Everything the loved one or caregiver updates shows up for family.";
  return (
    <main className="auth">
      <section className="panel auth-panel">
        <a href="/login" className="back-link">‹ Back</a>
        <div className="panel-head">
          <AriaFace size={64} />
          <div>
            <h1 className="title small">{title}</h1>
            <p className="muted">{sub}</p>
          </div>
        </div>
        <AuthForm action={signUp} submit="Create account">
          <SignupFields fixedRole={role} />
        </AuthForm>
        <p className="muted">
          Already have an account? <a href={`/login${as ? `?as=${as}` : ""}`}>Sign in</a>
        </p>
        <p className="muted small-print">
          SilverCare is a test version. Please use made-up details, not real health information, for now.
        </p>
      </section>
    </main>
  );
}
