import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Outlet, useLocation } from "react-router-dom";
import { DropZone, ExamOpenerProvider } from "./ExamOpen";
import { FileMenu, FileView } from "./FileMenu";
import { TopicMenu } from "./TopicMenu";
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

/** IDE-style frame: main toolbar on top, page content below. */
export function Layout() {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [takeover, setTakeover] = useState(false);
  const [fileMenu, setFileMenu] = useState<FileView | null>(null);
  const { pathname } = useLocation();
  useEffect(() => setFileMenu(null), [pathname]);
  const onStart = pathname === "/"; // the start page is the File menu itself
  const [topicSignal, setTopicSignal] = useState(0);

  // Alt+F opens the File menu, Ctrl+O its Åbn view (an exam set handles both itself)
  // ⇧⇧ opens Emner with its search (an exam set has its own ⇧⇧: Søg overalt)
  useEffect(() => {
    if (takeover) return;
    let lastShift = 0;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Shift" && !e.repeat) {
        const now = Date.now();
        if (now - lastShift < 350) setTopicSignal((n) => n + 1);
        lastShift = now;
        return;
      }
      if (onStart) return;
      if (e.altKey && !mod && e.code === "KeyF") { e.preventDefault(); setFileMenu("start"); }
      else if (mod && !e.altKey && e.key.toLowerCase() === "o") { e.preventDefault(); setFileMenu("aabn"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [takeover, onStart]);
  return (
    <ExamOpenerProvider>
      <ToolbarContext.Provider value={{ slot, setTakeover }}>
        <div className="ide">
          <header className={`toolbar${takeover ? " toolbar--page" : ""}`}>
            {takeover || onStart ? null : (
              <button type="button" className="tb-btn tb-file" aria-haspopup="dialog" onClick={() => setFileMenu("start")}
                title="Fil: ny, åbn eksamenssæt (Alt+F)">Fil</button>
            )}
            {takeover ? null : <TopicMenu openSignal={topicSignal} />}
            {takeover ? null : <ViewSwitch />}
            <div className="toolbar-slot" ref={setSlot} hidden={!takeover} />
          </header>
          <div className="ide-body">
            <div className="ide-main">
              <Outlet />
              <DropZone />
            </div>
          </div>
          {fileMenu && !takeover ? <FileMenu view={fileMenu} onClose={() => setFileMenu(null)} /> : null}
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
