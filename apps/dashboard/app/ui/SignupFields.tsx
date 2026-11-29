"use client";

import { useState } from "react";
import { TimeZoneSelect } from "./TimeZoneSelect";

/** The sign-up form's fields. With a role already picked on the welcome page, the choice is hidden. */
export function SignupFields({ fixedRole }: { fixedRole?: "caregiver" | "senior" }) {
  const [role, setRole] = useState<"caregiver" | "senior">(fixedRole ?? "caregiver");
  const lovedOne = role === "senior";
  return (
    <>
      {fixedRole ? <input type="hidden" name="role" value={fixedRole} /> : null}
      <fieldset className="roles" hidden={Boolean(fixedRole)}>
        <legend>Who are you?</legend>
        <label className="role">
          <input type="radio" name="role" value="senior" checked={lovedOne} onChange={() => setRole("senior")} />
          <span className="role-emoji" aria-hidden="true">👵</span>
          <span>
            <strong>Loved one or caregiver</strong>
            <span className="muted">Their own account, kept updated by them or whoever cares for them day to day</span>
          </span>
        </label>
        <label className="role">
          <input type="radio" name="role" value="caregiver" checked={!lovedOne} onChange={() => setRole("caregiver")} />
          <span className="role-emoji" aria-hidden="true">👨‍👩‍👧</span>
          <span>
            <strong>Family</strong>
            <span className="muted">I follow how they're doing and get alerts, from anywhere</span>
          </span>
        </label>
      </fieldset>
      <label>
        {lovedOne ? "Loved one's full name" : "Your name"}
        <input name="name" autoComplete={lovedOne ? "off" : "name"} required />
      </label>
      {lovedOne && (
        <>
          <label>
            What should Aria call them? <span className="muted">(optional)</span>
            <input name="preferredName" placeholder="e.g. Rosie" />
          </label>
          <label>
            Their time zone <span className="muted">(medicine reminders use it)</span>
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
