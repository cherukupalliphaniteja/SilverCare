"use client";

import { useActionState } from "react";
import { finishReset, startReset, type ResetState } from "../actions";

/** Two steps: email me a code, then type the code and a new password. */
export function ForgotForm() {
  const [sent, ask, asking] = useActionState(startReset, {} as ResetState);
  const [done, finish, finishing] = useActionState(finishReset, {} as ResetState);

  if (!sent.email) {
    return (
      <form action={ask} className="form">
        <label>
          Your email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        {sent.error && <p className="form-error" role="alert">{sent.error}</p>}
        <button className="btn btn-primary" type="submit" disabled={asking}>
          {asking ? "One moment…" : "Email me a code"}
        </button>
      </form>
    );
  }

  return (
    <form action={finish} className="form">
      <p className="banner banner-info">
        {sent.delivery === "server-log"
          ? "Email isn't set up on this SilverCare server yet, so the code was written to the server's log. Ask whoever runs it for the code."
          : `If ${sent.email} has an account, a code is on its way. Check your inbox (and spam).`}
      </p>
      <input type="hidden" name="email" value={sent.email} />
      <label>
        6-digit code
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required />
      </label>
      <label>
        New password <span className="muted">(at least 8 characters)</span>
        <input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      {done.error && <p className="form-error" role="alert">{done.error}</p>}
      <button className="btn btn-primary" type="submit" disabled={finishing}>
        {finishing ? "One moment…" : "Set new password"}
      </button>
    </form>
  );
}
