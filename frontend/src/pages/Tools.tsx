import { KeyboardEvent, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { DataTable, Topic, topicsApi } from "../api";
import { Loading } from "../components/Layout";
import { initials } from "../components/TopicMenu";
import { lastSetPath, rememberView } from "../components/ViewSwitch";
import { simsFor } from "../sims";
import { useApi } from "../useApi";

/**
 * Værktøjer: every tool belongs to a topic. Like the formula page, the page shows one topic's tools (for now
 * its tables; simulations come later); the Emne menu in the top bar switches topic.
 * A tool is attached to an exam page from the page itself ("/" → the tool), where it keeps its own state.
 */
type TopicTools = { topic: Topic; tools: [string, DataTable][] };

async function loadTools(): Promise<TopicTools[]> {
  const list = await topicsApi.list();
  const topics = await Promise.all(list.map((t) => topicsApi.get(t.id)));
  return topics.map((topic) => ({ topic, tools: Object.entries(topic.tables ?? {}) }));
}

export function ToolsPage() {
  const [groups, error] = useApi(loadTools, []);
  if (!groups) return <Loading error={error} />;
  return <ToolsView groups={groups} />;
}

function ToolsView({ groups }: { groups: TopicTools[] }) {
  const params = useParams();
  const nav = useNavigate();
  const group = groups.find((g) => g.topic.id === params.topic) ?? groups[0];
  const sims = group ? simsFor(group.topic.id) : [];
  // one list: the topic's tables, then its simulations (keys "topic/table" and "topic/sim-<id>")
  const tableKeys = group ? group.tools.map(([k]) => `${group.topic.id}/${k}`) : [];
  const simKeys = group ? sims.map((s) => `${group.topic.id}/sim-${s.id}`) : [];
  const all = [...tableKeys, ...simKeys];
  const asked = group && params.tool ? `${group.topic.id}/${params.tool}` : "";
  const currentKey = all.includes(asked) ? asked : all[0] ?? "";
  const sim = sims.find((s) => `${group?.topic.id}/sim-${s.id}` === currentKey);
  const table = sim ? undefined : group?.tools.find(([k]) => `${group.topic.id}/${k}` === currentKey);
  const title = sim?.title ?? table?.[1].title ?? "Værktøjer";
  const go = (key: string) => nav(`/vaerktoejer/${key}`, { replace: true });
  useEffect(() => {
    if (currentKey) rememberView("tool", `/vaerktoejer/${currentKey}`);
  }, [currentKey]);
  // /vaerktoejer alone: show the first topic, so the Emne menu names it
  useEffect(() => {
    if (!params.topic && group) nav(`/vaerktoejer/${group.topic.id}`, { replace: true });
  }, [params.topic, group, nav]);

  const onKey = (e: KeyboardEvent) => {
    const i = all.indexOf(currentKey);
    if (e.key === "ArrowDown") go(all[Math.min(i + 1, all.length - 1)]);
    else if (e.key === "ArrowUp") go(all[Math.max(i - 1, 0)]);
    else return;
    e.preventDefault();
  };
  const row = (key: string, icon: JSX.Element, name: string) => (
    <div key={key} role="option" aria-selected={key === currentKey} tabIndex={-1}
      className={`tree-row${key === currentKey ? " tree-row--selected" : ""}`} onClick={() => go(key)}>
      {icon}
      <span className="tree-row-name">{name}</span>
    </div>
  );

  return (
    <div className="workspace">
      <aside className="toolwindow" aria-label="Værktøjer">
        <div className="toolwindow-header">
          {group ? <span className="project-icon project-icon--xs" aria-hidden>{initials(group.topic.title)}</span> : null}
          <span className="toolwindow-title">{group ? group.topic.title : "Værktøjer"}</span>
        </div>
        <div className="tree" role="listbox" aria-label={group ? `Værktøjer for ${group.topic.title}` : "Værktøjer"} tabIndex={0} onKeyDown={onKey}>
          <div className="tree-group" role="group" aria-label="Simuleringer">
            <div className="tree-group-label">Simuleringer</div>
            {group && sims.length ? sims.map((s) => row(`${group.topic.id}/sim-${s.id}`, <SimIcon />, s.title))
              : <p className="tree-empty">Ingen simuleringer til emnet endnu.</p>}
          </div>
          <div className="tree-group" role="group" aria-label="Tabeller">
            <div className="tree-group-label">Tabeller</div>
            {group?.tools.length ? group.tools.map(([k, t]) => row(`${group.topic.id}/${k}`, <TableIcon />, t.title))
              : <p className="tree-empty">Ingen tabeller til emnet endnu.</p>}
          </div>
        </div>
      </aside>

      <main className="editor" aria-label={title}>
        {group && (sim || table) ? (
          <>
            <div className="tabs" role="tablist">
              <div className="tab tab--active" role="tab" aria-selected>{sim ? <SimIcon /> : <TableIcon />}{title}</div>
            </div>
            <article className="focus tool-page">
              <header className="focus-head">
                <span className="focus-crumb">{group.topic.title}</span>
                <h1>{title}</h1>
                {sim ? <p className="focus-summary">{sim.summary}</p> : null}
                {sim ? <AddSimDraft skey={`sim:${group.topic.id}/${sim.id}`} /> : null}
              </header>
              {sim ? <sim.Component key={sim.id} topicId={group.topic.id} /> : table ? (
                <div className="tool-table">
                  <table className="data">
                    <thead><tr>{table[1].columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                    <tbody>{table[1].rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              ) : null}
            </article>
          </>
        ) : (
          <p className="muted tool-page">Ingen værktøjer endnu.</p>
        )}
      </main>

      <footer className="statusbar">
        <span className="crumbs">
          <span>Værktøjer</span>
          {group ? <><span aria-hidden>›</span><span>{group.topic.title}</span></> : null}
          {sim || table ? <><span aria-hidden>›</span><span>{title}</span></> : null}
        </span>
      </footer>
    </div>
  );
}

function SimIcon() {
  return (
    <svg className="tool-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden>
      <rect x="2" y="2.5" width="12" height="9" rx="1.5" />
      <path d="M5.5 14h5M4.5 9l2.5-3 2 2 2.5-3" />
    </svg>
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

/** "Tilføj som kladde": a draft with this simulator on it (as it is set up now), in the exam set you were last in. */
function AddSimDraft({ skey }: { skey: string }) {
  const nav = useNavigate();
  const set = lastSetPath();
  return (
    <div className="focus-actions">
      <button type="button" className="btn" disabled={!set}
        title={set ? "Lav en kladde med simuleringen i det eksamenssæt, du sidst havde åbent" : "Åbn et eksamenssæt først (Opgaver)"}
        onClick={() => set && nav(`${set}?kladde=${encodeURIComponent(skey)}`)}>
        Tilføj som kladde
      </button>
    </div>
  );
}
