import { useEffect, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { ConvertIcon, Converter } from "./Converter";

/** IDE-style frame: main toolbar on top, page content, and the converter as a right tool window. */
export function Layout() {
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
    <div className="ide">
      <header className="toolbar">
        <Link to="/" className="toolbar-project">
          <span className="project-icon project-icon--sm" aria-hidden>PX</span>
          <span>Physix</span>
        </Link>
        <span className="toolbar-hint">10060 Fysik</span>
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
      </header>
      <div className="ide-body">
        <div className="ide-main">
          <Outlet />
        </div>
        {converter ? <Converter onClose={() => setConverter(false)} /> : null}
      </div>
    </div>
  );
}

export function Loading({ error }: { error?: string | null }) {
  return error ? (
    <div className="state state--error">Kunne ikke hente data: {error}. Tjek at serveren kører (uv run physix).</div>
  ) : (
    <div className="state">Henter …</div>
  );
}
