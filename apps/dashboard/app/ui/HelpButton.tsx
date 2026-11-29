"use client";

import { needHelp } from "../actions";

/** The big red button. Asks once, so it isn't pressed by accident. */
export function HelpButton({ seniorId }: { seniorId: string }) {
  return (
    <form
      action={needHelp}
      onSubmit={(e) => {
        if (!window.confirm("Get help? Aria will tell your family right away.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="seniorId" value={seniorId} />
      <button className="btn btn-danger help" type="submit">
        🆘 I need help
      </button>
    </form>
  );
}
