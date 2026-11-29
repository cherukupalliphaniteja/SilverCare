import type { Senior } from "@silvercare/shared";
import { signOut } from "../actions";

/**
 * The purple bar at the top of every signed-in page. Family and caregivers get
 * the overview and care plan; a loved one gets Aria and their own care plan.
 */
export function TopBar({
  seniors,
  current,
  active,
  userName,
  lovedOne,
}: {
  seniors: Senior[];
  current?: Senior;
  active: "overview" | "manage";
  userName: string;
  /** The signed-in person is the loved one themselves. */
  lovedOne?: boolean;
}) {
  const q = current ? `?s=${current.id}` : "";
  const home = lovedOne ? "/aria" : `/${q}`;
  return (
    <header className="topbar">
      <div className="wrap topbar-inner">
        <a className="brand" href={home}>
          <span aria-hidden="true">💜</span> SilverCare
        </a>
        <nav className="nav" aria-label="Main">
          <a href={home} aria-current={active === "overview" ? "page" : undefined}>
            {lovedOne ? "Aria" : "Overview"}
          </a>
          <a href={`/manage${q}`} aria-current={active === "manage" ? "page" : undefined}>
            {lovedOne ? "My medicines & settings" : "Care plan & settings"}
          </a>
          {!lovedOne &&
            seniors.length > 1 &&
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
