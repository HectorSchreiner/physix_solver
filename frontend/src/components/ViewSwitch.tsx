import { Link, useLocation } from "react-router-dom";

/**
 * The three views of the app, always reachable from the main toolbar:
 * Opgaver (the exam set you work in), Formler (topics) and Værktøjer (simulations and helper tools).
 * Each view remembers where you were, so switching back lands on the same page.
 */
const LAST_SET = "physix.view.set";
const LAST_FORMULA = "physix.view.formula";
const LAST_TOOL = "physix.view.tool";

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** Called by the exam set and topic pages so the switch can bring you back to them. */
export function rememberView(kind: "set" | "formula" | "tool", path: string) {
  try {
    localStorage.setItem(kind === "set" ? LAST_SET : kind === "tool" ? LAST_TOOL : LAST_FORMULA, path);
  } catch {
    /* storage unavailable: the switch falls back to the front page / first topic */
  }
}

/** The exam set you were last in ("/saet/<id>"), if any: "Tilføj som kladde" on a formula page goes there. */
export function lastSetPath(): string | null {
  return read(LAST_SET);
}

/** Where "Tilbage" on the start page goes: the last formula you looked at (the app behind the start page). */
export function lastPlace(): string {
  return read(LAST_FORMULA) ?? "/emne/heat";
}

type View = "opgaver" | "formler" | "vaerktoejer";

function currentView(pathname: string): View | null {
  if (pathname.startsWith("/saet/")) return "opgaver";
  if (pathname.startsWith("/emne/")) return "formler";
  if (pathname.startsWith("/vaerktoejer")) return "vaerktoejer";
  return null;
}

export function ViewSwitch() {
  const { pathname } = useLocation();
  const view = currentView(pathname);
  // Formler and Værktøjer follow the topic you are on
  const topic = pathname.match(/^\/(?:emne|vaerktoejer)\/([^/]+)/)?.[1];
  const lastFormula = read(LAST_FORMULA);
  const formulaTo = topic && view === "vaerktoejer" && !lastFormula?.startsWith(`/emne/${topic}/`) && lastFormula !== `/emne/${topic}`
    ? `/emne/${topic}` : lastFormula ?? "/emne/heat";
  // Værktøjer: the last tool, unless you are on another topic's formulas (then that topic's tools)
  const lastTool = read(LAST_TOOL);
  const toolTo = topic && !lastTool?.startsWith(`/vaerktoejer/${topic}`) ? `/vaerktoejer/${topic}` : lastTool ?? "/vaerktoejer";
  const items: { id: View; label: string; to: string; icon: JSX.Element }[] = [
    { id: "opgaver", label: "Opgaver", to: read(LAST_SET) ?? "/", icon: <TaskIcon /> },
    { id: "formler", label: "Formler", to: formulaTo, icon: <span className="node-icon" aria-hidden>f</span> },
    { id: "vaerktoejer", label: "Værktøjer", to: toolTo, icon: <ToolsIcon /> },
  ];
  return (
    <nav className="view-switch" aria-label="Visning">
      {items.map((it) => (
        <Link key={it.id} to={it.to} className={`view-switch-item${view === it.id ? " is-on" : ""}`}
          aria-current={view === it.id ? "page" : undefined}>
          {it.icon}
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

function TaskIcon() {
  return (
    <svg className="tool-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden>
      <path d="M4 2.5h5.5L12 5v8.5H4z" />
      <path d="M6 8h4M6 10.5h3" />
    </svg>
  );
}

export function ToolsIcon() {
  return (
    <svg className="tool-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden>
      <rect x="2" y="2.5" width="12" height="9" rx="1.5" />
      <path d="M5.5 14h5M4.5 9l2.5-3 2 2 2.5-3" />
    </svg>
  );
}
