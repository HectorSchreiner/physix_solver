import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, Outlet } from "react-router-dom";
import { ConvertIcon, Converter } from "./Converter";
import { DropZone, ExamOpenerProvider } from "./ExamOpen";
import { ViewSwitch } from "./ViewSwitch";

/**
 * A page can take over the main toolbar (the exam set does: its own buttons and tools).
 * `slot` is the element to portal into; `setTakeover` hides the default content while the page is shown.
 */
type ToolbarCtx = { slot: HTMLElement | null; setTakeover: (on: boolean) => void };
const ToolbarContext = createContext<ToolbarCtx>({ slot: null, setTakeover: () => {} });

/** Render `children` in the main toolbar instead of the default content, while mounted. */
export function MainToolbar({ children }: { children: ReactNode }) {
  const { slot, setTakeover } = useContext(ToolbarContext);
  useEffect(() => {
    setTakeover(true);
    return () => setTakeover(false);
  }, [setTakeover]);
  return slot ? createPortal(children, slot) : null;
}

/** IDE-style frame: main toolbar on top, page content, and the converter as a right tool window. */
export function Layout() {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [takeover, setTakeover] = useState(false);
  const [converter, setConverter] = useState(() => {
    try {
      return localStorage.getItem("physix.converter") === "open";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("physix.converter", converter ? "open" : "closed");
    } catch {
      /* storage unavailable: the toggle still works for this session */
    }
  }, [converter]);

  return (
    <ExamOpenerProvider>
      <ToolbarContext.Provider value={{ slot, setTakeover }}>
        <div className="ide">
          <header className={`toolbar${takeover ? " toolbar--page" : ""}`}>
            <Link to="/" className="toolbar-project" aria-label="Physix – forside">
              <span className="project-icon project-icon--sm" aria-hidden>PX</span>
              {takeover ? null : <span>Physix</span>}
            </Link>
            {takeover ? null : <ViewSwitch />}
            <div className="toolbar-slot" ref={setSlot} hidden={!takeover} />
            {takeover ? null : (
              <>
                <span className="toolbar-spacer" />
                <button
                  type="button"
                  className={`toolbar-btn${converter ? " toolbar-btn--on" : ""}`}
                  aria-pressed={converter}
                  onClick={() => setConverter((v) => !v)}
                >
                  <ConvertIcon />
                  Konverter
                </button>
              </>
            )}
          </header>
          <div className="ide-body">
            <div className="ide-main">
              <Outlet />
              <DropZone />
            </div>
            {converter && !takeover ? <Converter onClose={() => setConverter(false)} /> : null}
          </div>
        </div>
      </ToolbarContext.Provider>
    </ExamOpenerProvider>
  );
}

export function Loading({ error }: { error?: string | null }) {
  return error ? (
    <div className="state state--error">Kunne ikke hente data: {error}. Tjek at serveren kører (uv run physix).</div>
  ) : (
    <div className="state">Henter …</div>
  );
}
