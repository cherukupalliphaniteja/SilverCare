"use client";

import { useActionState } from "react";
import type { FormState } from "../actions";

/** Sign-in and sign-up form: shows the API's error message inline. */
export function AuthForm({
  action,
  submit,
  children,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  children: React.ReactNode;
}) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run} className="form">
      {children}
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "One moment…" : submit}
      </button>
    </form>
  );
}
