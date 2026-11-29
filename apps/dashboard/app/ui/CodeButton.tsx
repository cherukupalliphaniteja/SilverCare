"use client";

import { useActionState } from "react";
import type { CodeState } from "../actions";

/** Makes a pairing or invite code and shows it big, with when it stops working. */
export function CodeButton({
  action,
  seniorId,
  label,
  hint,
}: {
  action: (prev: CodeState, form: FormData) => Promise<CodeState>;
  seniorId: string;
  label: string;
  hint: string;
}) {
  const [state, run, pending] = useActionState(action, {});
  const code = state.code;
  const pretty = code && /^\d{6}$/.test(code.code) ? `${code.code.slice(0, 3)} ${code.code.slice(3)}` : code?.code;
  return (
    <form action={run} className="form">
      <input type="hidden" name="seniorId" value={seniorId} />
      {code ? (
        <div className="code-box">
          <span className="code">{pretty}</span>
          <span className="muted">
            {hint} Works once, until{" "}
            {new Date(code.expiresAt).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}.
          </span>
        </div>
      ) : null}
      {state.error && <p className="form-error">{state.error}</p>}
      <button className="btn btn-soft" type="submit" disabled={pending}>
        {pending ? "Making a code…" : code ? "Make a new code" : label}
      </button>
    </form>
  );
}
