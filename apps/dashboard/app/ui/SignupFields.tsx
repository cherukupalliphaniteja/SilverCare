"use client";

import { useState } from "react";
import { TimeZoneSelect } from "./TimeZoneSelect";

/** The sign-up form's fields: first, who is signing up. */
export function SignupFields() {
  const [role, setRole] = useState<"caregiver" | "senior">("caregiver");
  const lovedOne = role === "senior";
  return (
    <>
      <fieldset className="roles">
        <legend>Who are you?</legend>
        <label className="role">
          <input type="radio" name="role" value="caregiver" checked={!lovedOne} onChange={() => setRole("caregiver")} />
          <span className="role-emoji" aria-hidden="true">🤝</span>
          <span>
            <strong>Family or caregiver</strong>
            <span className="muted">I look after someone</span>
          </span>
        </label>
        <label className="role">
          <input type="radio" name="role" value="senior" checked={lovedOne} onChange={() => setRole("senior")} />
          <span className="role-emoji" aria-hidden="true">👵</span>
          <span>
            <strong>Loved one</strong>
            <span className="muted">I'll talk with Aria myself</span>
          </span>
        </label>
      </fieldset>
      <label>
        Your name
        <input name="name" autoComplete="name" required />
      </label>
      {lovedOne && (
        <>
          <label>
            What should Aria call you? <span className="muted">(optional)</span>
            <input name="preferredName" placeholder="e.g. Rosie" />
          </label>
          <label>
            Your time zone <span className="muted">(medicine reminders use it)</span>
            <TimeZoneSelect />
          </label>
        </>
      )}
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password <span className="muted">(at least 8 characters)</span>
        <input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </label>
    </>
  );
}
