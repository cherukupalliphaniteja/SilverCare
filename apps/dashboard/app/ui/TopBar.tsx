import type { Senior } from "@silvercare/shared";
import { signOut } from "../actions";

/** The purple bar at the top of every signed-in page. */
export function TopBar({ seniors, current, active, userName }: { seniors: Senior[]; current?: Senior; active: "overview" | "manage"; userName: string }) {
  const q = current ? `?s=${current.id}` : "";
  return (
    <header className="topbar">
      <div className="wrap topbar-inner">
        <a className="brand" href={`/${q}`}>
          <span aria-hidden="true">💜</span> SilverCare
        </a>
        <nav className="nav" aria-label="Main">
          <a href={`/${q}`} aria-current={active === "overview" ? "page" : undefined}>
            Overview
          </a>
          <a href={`/manage${q}`} aria-current={active === "manage" ? "page" : undefined}>
            Care plan & settings
          </a>
          {seniors.length > 1 &&
            seniors
              .filter((s) => s.id !== current?.id)
              .map((s) => (
                <a key={s.id} href={`/${active === "manage" ? "manage" : ""}?s=${s.id}`}>
                  Switch to {s.preferredName}
                </a>
              ))}
          <form action={signOut}>
            <button className="nav-button" type="submit" title={`Signed in as ${userName}`}>
              Sign out
            </button>
          </form>
        </nav>
      </div>
    </header>
  );
}
