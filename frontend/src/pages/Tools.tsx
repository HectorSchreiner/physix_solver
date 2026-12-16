import { useNavigate, useParams } from "react-router-dom";
import { DataTable, Topic, topicsApi } from "../api";
import { ConvertIcon, ConverterForm } from "../components/Converter";
import { Loading } from "../components/Layout";
import { ToolsIcon } from "../components/ViewSwitch";
import { useApi } from "../useApi";

/**
 * Værktøjer: simulations and helper tools in one place, next to Opgaver and Formler.
 * Simulations come later (one per topic); the group is shown so the place for them is clear.
 * A tool is attached to an exam page from the page itself ("/" → the tool), where it keeps its own state.
 */
type ToolId = "konverter" | "tabeller";

const HELPERS: { id: ToolId; label: string; summary: string; icon: JSX.Element }[] = [
  { id: "konverter", label: "Enhedskonverter", summary: "Omregn mellem enheder for de størrelser, der bruges i kurset.", icon: <ConvertIcon /> },
  { id: "tabeller", label: "Tabeller og materialer", summary: "Materialekonstanter og tabeller fra alle emner samlet ét sted.", icon: <TableIcon /> },
];

async function loadTables(): Promise<{ topic: Topic; tables: [string, DataTable][] }[]> {
  const list = await topicsApi.list();
  const topics = await Promise.all(list.map((t) => topicsApi.get(t.id)));
  return topics.map((topic) => ({ topic, tables: Object.entries(topic.tables ?? {}) })).filter((t) => t.tables.length);
}

export function ToolsPage() {
  const { tool = "konverter" } = useParams();
  const nav = useNavigate();
  const current = HELPERS.find((h) => h.id === tool) ?? HELPERS[0];

  return (
    <div className="workspace">
      <aside className="toolwindow" aria-label="Værktøjer">
        <div className="toolwindow-header">
          <span className="toolwindow-title">Værktøjer</span>
        </div>
        <div className="tree" role="listbox" aria-label="Værktøjer og simuleringer">
          <div className="tree-group" role="group" aria-label="Simuleringer">
            <div className="tree-group-label">Simuleringer</div>
            <p className="tree-empty">Ingen simuleringer endnu. De kommer emne for emne.</p>
          </div>
          <div className="tree-group" role="group" aria-label="Hjælpeværktøjer">
            <div className="tree-group-label">Hjælpeværktøjer</div>
            {HELPERS.map((h) => (
              <div key={h.id} role="option" aria-selected={h.id === current.id} tabIndex={-1}
                className={`tree-row${h.id === current.id ? " tree-row--selected" : ""}`}
                onClick={() => nav(`/vaerktoejer/${h.id}`, { replace: true })}>
                {h.icon}
                <span className="tree-row-name">{h.label}</span>
              </div>
            ))}
          </div>
        </div>
      </aside>

      <main className="editor" aria-label={current.label}>
        <div className="tabs" role="tablist">
          <div className="tab tab--active" role="tab" aria-selected>{current.icon}{current.label}</div>
        </div>
        <article className="focus tool-page">
          <header className="focus-head">
            <span className="focus-crumb">Hjælpeværktøjer</span>
            <h1>{current.label}</h1>
            <p className="focus-summary">{current.summary}</p>
            <p className="tool-attach-hint">
              <ToolsIcon />Vil du have værktøjet på en opgaveside? Skriv / på siden og vælg det – så gemmes det sammen med opgaven.
            </p>
          </header>
          {current.id === "konverter" ? (
            <section className="tool-card" aria-label="Enhedskonverter">
              <ConverterForm idPrefix="tools-conv" />
            </section>
          ) : (
            <Tables />
          )}
        </article>
      </main>

      <footer className="statusbar">
        <span className="crumbs"><span>Værktøjer</span><span aria-hidden>›</span><span>{current.label}</span></span>
      </footer>
    </div>
  );
}

function Tables() {
  const [groups, error] = useApi(loadTables, []);
  if (!groups) return <Loading error={error} />;
  if (!groups.length) return <p className="muted">Ingen tabeller endnu.</p>;
  return (
    <>
      {groups.map(({ topic, tables }) => (
        <section key={topic.id} className="focus-section">
          <h2>{topic.title}</h2>
          {tables.map(([key, t]) => (
            <div key={key} className="tool-table">
              <h3>{t.title}</h3>
              <table className="data">
                <thead><tr>{t.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>{t.rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}

function TableIcon() {
  return (
    <svg className="tool-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden>
      <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
      <path d="M2.5 6.5h11M7 6.5V13" />
    </svg>
  );
}
