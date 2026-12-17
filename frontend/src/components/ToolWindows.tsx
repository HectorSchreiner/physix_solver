import { KeyboardEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Block, ConvState, SolverRow, SolverSession, Topic } from "../api";
import { Field, matchAll } from "../fuzzy";
import { ConverterForm, DEFAULT_CONV } from "./Converter";
import { Tex } from "./Math";
import { ToolIcon, convertBlock, solverBlock } from "./PageEditor";
import { TaskSolver } from "./TaskSolver";

export type Tool = "formulas" | "solver" | "convert" | "constants" | "search";

export const TOOLS: { id: Tool; label: string; icon: "formula" | "solver" | "convert" | "constants" | "search" }[] = [
  { id: "formulas", label: "Formler", icon: "formula" },
  { id: "solver", label: "Opgave-solver", icon: "solver" },
  { id: "convert", label: "Konverter", icon: "convert" },
  { id: "constants", label: "Konstanter", icon: "constants" },
  { id: "search", label: "Søg", icon: "search" },
];

/** The thin strip of tool buttons at the right edge. A click opens the tool; a second click closes it. */
export function ToolStrip({ open, onToggle }: { open: Tool | null; onToggle: (t: Tool) => void }) {
  return (
    <div className="toolstrip" role="toolbar" aria-label="Værktøjer" aria-orientation="vertical">
      {TOOLS.map((t) => (
        <button key={t.id} type="button" className={`toolstrip-btn${open === t.id ? " is-on" : ""}`}
          aria-pressed={open === t.id} aria-label={t.label} title={t.label} onClick={() => onToggle(t.id)}>
          <ToolIcon kind={t.icon} />
        </button>
      ))}
    </div>
  );
}

/** A dragged formula carries "topic/formula" under this type: drop it on a page in the list (or on Kladder). */
export const FORMULA_MIME = "application/x-physix-formula";

/** Where the open page can take things from the tools; null when no page is open. */
export type InsertTarget = {
  label: string; // "Opgave 7"
  insertText: (md: string) => void;
  insertBlock: (b: Block) => void;
  insertFormula?: (fkey: string) => void; // pin a formula ("topic/formula") at the top of the page
} | null;

export type FreeState = {
  solver: { key: number; session: SolverSession };
  conv: ConvState;
};
export const initialFree = (): FreeState => ({ solver: { key: 1, session: { rows: [], target: "" } }, conv: DEFAULT_CONV });

export function ToolWindow(props: {
  tool: Tool; onClose: () => void;
  topics: Topic[]; pageTopics: Topic[]; target: InsertTarget;
  free: FreeState; setFree: (f: FreeState) => void;
  solverPages: { key: string; label: string; summary: string }[]; onOpenPage: (key: string) => void;
  onOpenFormula: (key: string) => void;
  searchFocus: number; // changes when "Søg overalt" asks for the search field
  prefill: SolverRow[]; // values typed in the open page's pinned formulas
  width?: number;
}) {
  const { tool, onClose, target, width } = props;
  const label = TOOLS.find((t) => t.id === tool)!.label;
  return (
    <aside className="toolwin" aria-label={label} style={width ? { flexBasis: width } : undefined}>
      <div className="toolwin-head">
        <span className="toolwin-title">{label}</span>
        <button type="button" className="icon-btn" aria-label={`Skjul ${label}`} title="Skjul (Alt+2)" onClick={onClose}>
          <svg viewBox="0 0 16 16" aria-hidden><path d="M5 5l6 6M11 5l-6 6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>
        </button>
      </div>
      <div className="toolwin-body">
        {tool === "formulas" ? <FormulasTool {...props} />
          : tool === "solver" ? <SolverTool {...props} />
          : tool === "convert" ? <ConvertTool {...props} />
          : tool === "constants" ? <ConstantsTool topics={props.topics} target={target} />
          : <SearchTool {...props} />}
      </div>
    </aside>
  );
}

/** "Indsæt i siden": a solver or converter with what you typed here, as a block on the open page. */
function InsertBox({ target, what, onInsert }: { target: InsertTarget; what: string; onInsert: () => void }) {
  return (
    <div className="insert-box">
      <strong>Brug {what} på en side</strong>
      <div>
        <button type="button" className="btn btn--small btn--primary" disabled={!target} onClick={onInsert}
          title={target ? `Indsæt i ${target.label}` : "Åbn en side først"}>
          <PlusIcon />Indsæt i siden{target ? <kbd>{target.label}</kbd> : null}
        </button>
      </div>
      {!target ? <span className="muted small">Åbn en opgave eller kladde for at indsætte.</span> : null}
    </div>
  );
}

function InsertBtn({ target, onClick, name }: { target: InsertTarget; onClick: () => void; name: string }) {
  return (
    <button type="button" className="btn btn--small tool-insert" disabled={!target} onClick={onClick}
      aria-label={`Indsæt ${name} i siden`} title={target ? `Indsæt i ${target.label}` : "Åbn en side først"}>
      <PlusIcon />Indsæt
    </button>
  );
}

// ------------------------------------------------------------------------------- Formler

function FormulasTool({ topics, pageTopics, target, onOpenFormula }: {
  topics: Topic[]; pageTopics: Topic[]; target: InsertTarget; onOpenFormula: (key: string) => void;
}) {
  const [all, setAll] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const showing = pageTopics.length && !all ? pageTopics : topics;

  type Item = { key: string; topic: Topic; group: string; f: Topic["formulas"][number]; hits?: number[] };
  const items: Item[] = useMemo(() => {
    const out: Item[] = [];
    for (const t of showing) for (const g of t.groups) for (const f of t.formulas.filter((x) => x.group === g.id)) {
      out.push({ key: `f:${t.id}/${f.id}`, topic: t, group: g.title, f });
    }
    if (!q.trim()) return out;
    const scored = out.map((it) => ({ it, m: matchAll(q, [
      { key: "title", text: it.f.name, weight: 3 },
      { key: "group", text: `${it.group} ${it.topic.title}`, weight: 1.2 },
      { key: "symbols", text: it.f.symbols.map((s) => `${s.name} ${s.sym}`).join(", "), weight: 1.2 },
      { key: "latex", text: it.f.latex.replace(/\\[a-zA-Z]+/g, " "), weight: 1 },
      { key: "detail", text: [it.f.summary, ...(it.f.use_when ?? [])].join(" "), weight: 0.5, exact: true },
    ] as Field[]) })).filter((r) => r.m !== null) as { it: Item; m: NonNullable<ReturnType<typeof matchAll>> }[];
    scored.sort((x, y) => y.m.score - x.m.score);
    const best = scored[0]?.m.score ?? 0;
    return scored.filter((r) => r.m.score >= best * 0.45).map((r) => ({ ...r.it, hits: r.m.hits.title }));
  }, [showing, q]);

  // "Indsæt": pin the formula at the top of the page (with fields for its values); else as $LaTeX$ in the text
  const insert = (it: Item) => (target?.insertFormula ? target.insertFormula(it.key.slice(2)) : target?.insertText(`$${it.f.latex}$`));
  useEffect(() => setHi(0), [q, all]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(".tool-row.is-hi")?.scrollIntoView({ block: "nearest" });
  }, [hi]);

  function onKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown") setHi((i) => Math.min(i + 1, items.length - 1));
    else if (e.key === "ArrowUp") setHi((i) => Math.max(i - 1, 0));
    else if (e.key === "Enter" && items[hi]) {
      if (e.ctrlKey || e.metaKey) insert(items[hi]);
      else onOpenFormula(items[hi].key);
    } else if (e.key === "Escape" && q) setQ("");
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // without a search: grouped by topic and section; with one: best first, each row says where it is from
  const searching = !!q.trim();
  const rows: ReactNode[] = [];
  let lastGroup = "";
  items.forEach((it, i) => {
    const groupLabel = `${showing.length > 1 ? `${it.topic.title} · ` : ""}${it.group}`;
    if (!searching && groupLabel !== lastGroup) {
      rows.push(<div key={`g-${groupLabel}`} className="tool-group-label">{groupLabel}</div>);
      lastGroup = groupLabel;
    }
    rows.push(
      <div key={it.key} className={`tool-row${i === hi && searching ? " is-hi" : ""}`} onMouseMove={(e) => { if (searching && (e.movementX || e.movementY)) setHi(i); }}>
        <button type="button" className="tool-row-open" onClick={() => onOpenFormula(it.key)} title="Åbn formlen i en fane – eller træk den ind på en opgave"
          draggable onDragStart={(e) => {
            e.dataTransfer.setData(FORMULA_MIME, it.key.slice(2));
            e.dataTransfer.setData("application/x-physix-tab", it.key); // also opens in a pane when dropped on the editor
            e.dataTransfer.effectAllowed = "copyMove";
          }}>
          <span className="tool-row-name">{mark(it.f.name, it.hits)}</span>
          {searching ? <span className="tool-row-where">{groupLabel}</span> : null}
          <Tex tex={it.f.latex} />
        </button>
        <InsertBtn target={target} name={it.f.name} onClick={() => insert(it)} />
      </div>,
    );
  });

  return (
    <>
      <div className="formula-search">
        <label className="formula-search-field">
          <svg className="icon" viewBox="0 0 16 16" aria-hidden><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} aria-label="Søg i formler"
            placeholder="Søg formel, symbol eller emne" role="combobox" aria-expanded={searching} aria-controls="formula-list" />
          {searching ? <span className="formula-search-count">{items.length} fundet</span> : null}
        </label>
        {pageTopics.length ? (
          <div className="seg" role="group" aria-label="Hvilke formler">
            <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>{pageTopics.length === 1 ? "Sidens emne" : "Sidens emner"}</button>
            <button type="button" aria-pressed={all} onClick={() => setAll(true)}>Alle emner</button>
          </div>
        ) : (
          <p className="muted small tool-note">Giv siden et emne, så vises kun det emnes formler.</p>
        )}
      </div>
      <div className="tool-list" id="formula-list" ref={listRef}>
        {rows.length ? rows : <p className="tool-empty">Ingen formel passer til «{q.trim()}». Prøv et kortere ord eller et symbol som Q eller ΔT{!all && pageTopics.length ? ", eller vælg Alle emner" : ""}.</p>}
      </div>
      {searching ? <div className="tool-foot">↑↓ vælg · Enter åbn · Ctrl+Enter indsæt · Esc ryd</div> : null}
    </>
  );
}

function mark(text: string, hits?: number[]): ReactNode {
  if (!hits?.length) return text;
  const set = new Set(hits);
  return [...text].map((ch, i) => (set.has(i) ? <mark key={i}>{ch}</mark> : ch));
}

// ------------------------------------------------------------------------------- Opgave-solver

function SolverTool({ topics, pageTopics, target, free, setFree, solverPages, onOpenPage, prefill }: {
  topics: Topic[]; pageTopics: Topic[]; target: InsertTarget; free: FreeState; setFree: (f: FreeState) => void;
  solverPages: { key: string; label: string; summary: string }[]; onOpenPage: (key: string) => void;
  prefill: SolverRow[];
}) {
  const use = pageTopics.length ? pageTopics : topics;
  const session = useRef(free.solver.session);
  return (
    <>
      <p className="muted small tool-note">Fri regning – den hører ikke til en side.</p>
      {prefill.length && target ? (
        <button type="button" className="btn btn--small tool-prefill" onClick={() => {
          // the page's formula values replace the same quantities here; the rest stays
          const rows = [...session.current.rows.filter((r) => !prefill.some((p) => p.q === r.q)), ...prefill];
          setFree({ ...free, solver: { key: free.solver.key + 1, session: { ...session.current, rows, results: undefined } } });
        }}>Brug værdierne fra {target.label} ({prefill.length})</button>
      ) : null}
      {use.length ? (
        <TaskSolver key={`free-${free.solver.key}-${use.map((t) => t.id).join("+")}`} topic={use} session={free.solver.session}
          onSession={(s) => { session.current = s; setFree({ ...free, solver: { ...free.solver, session: s } }); }} />
      ) : null}
      <InsertBox target={target} what="solveren"
        onInsert={() => target?.insertBlock(solverBlock(JSON.parse(JSON.stringify(session.current))))} />
      {solverPages.length ? (
        <div className="tool-group">
          <div className="tool-group-label">Solvere i dette sæt</div>
          {solverPages.map((p) => (
            <button key={p.key} type="button" className="tool-row tool-row--btn" onClick={() => onOpenPage(p.key)}>
              <ToolIcon kind="solver" /><span className="tool-row-name">{p.label}</span>
              <span className="muted small">{p.summary}</span>
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------------------------- Konverter

function ConvertTool({ target, free, setFree }: { target: InsertTarget; free: FreeState; setFree: (f: FreeState) => void }) {
  return (
    <>
      <ConverterForm idPrefix="tool-conv" value={free.conv} onChange={(conv) => setFree({ ...free, conv })} />
      <InsertBox target={target} what="konverteren" onInsert={() => target?.insertBlock(convertBlock({ ...free.conv }))} />
    </>
  );
}

// ------------------------------------------------------------------------------- Konstanter

function ConstantsTool({ topics, target }: { topics: Topic[]; target: InsertTarget }) {
  const consts = topics.flatMap((t) => (t.quantities ?? []).filter((q) => q.const).map((q) => ({ ...q, topic: t.title })));
  const seen = new Set<string>();
  const list = consts.filter((q) => (seen.has(q.id) ? false : (seen.add(q.id), true)));
  const fmt = (v: string) => v.replace(/e([-+]?\d+)$/i, (_, e: string) => `\\cdot 10^{${Number(e)}}`).replace(".", "{,}");
  return (
    <div className="tool-list">
      <div className="tool-group-label">g = 9,82 m/s² gælder i hele kurset</div>
      {list.length ? list.map((q) => {
        const tex = `${q.sym} = ${fmt(String(q.const))}`;
        return (
          <div key={q.id} className="tool-row">
            <div className="tool-row-open tool-row-static">
              <span className="tool-row-name">{q.label}</span>
              <span><Tex tex={tex} /> <span className="unit mono small">{q.unit}</span></span>
            </div>
            <InsertBtn target={target} name={q.label} onClick={() => target?.insertText(`$${tex}\\,\\text{${q.unit}}$`)} />
          </div>
        );
      }) : <p className="muted small tool-note">Emnerne har ingen konstanter endnu.</p>}
    </div>
  );
}

// ------------------------------------------------------------------------------- Søg

function SearchTool({ topics, target, onOpenFormula, searchFocus }: {
  topics: Topic[]; target: InsertTarget; onOpenFormula: (key: string) => void; searchFocus: number;
}) {
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), [searchFocus]);
  const index = useMemo(() => topics.flatMap((t) => t.formulas.map((f) => {
    const group = t.groups.find((g) => g.id === f.group)?.title ?? "";
    const fields: Field[] = [
      { key: "title", text: f.name, weight: 3 },
      { key: "group", text: group, weight: 1.5 },
      { key: "symbols", text: f.symbols.map((s) => s.name).join(", "), weight: 1.2 },
      { key: "latex", text: f.latex.replace(/\\[a-zA-Z]+/g, " "), weight: 1 },
      { key: "detail", text: [f.summary, ...(f.use_when ?? [])].join(" "), weight: 0.6, exact: true },
    ];
    return { key: `f:${t.id}/${f.id}`, name: f.name, latex: f.latex, group, fields };
  })), [topics]);
  const results = useMemo(() => {
    if (!q.trim()) return [];
    const scored = index.map((e) => ({ e, m: matchAll(q, e.fields) })).filter((r) => r.m).sort((a, b) => b.m!.score - a.m!.score);
    const best = scored[0]?.m!.score ?? 0;
    return scored.filter((r) => r.m!.score >= best * 0.35).slice(0, 12).map((r) => r.e);
  }, [q, index]);
  useEffect(() => setHi(0), [q]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") setHi((i) => Math.min(i + 1, results.length - 1));
    else if (e.key === "ArrowUp") setHi((i) => Math.max(i - 1, 0));
    else if (e.key === "Enter" && results[hi]) onOpenFormula(results[hi].key);
    else if (e.key === "Escape") setQ("");
    else return;
    e.preventDefault();
  };

  return (
    <>
      <input ref={input} className="tool-search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
        placeholder="Søg i formler, fx kalorimetri eller mcΔT" aria-label="Søg i formler" role="combobox"
        aria-expanded={results.length > 0} aria-controls="tool-search-results" />
      {q.trim() && !results.length ? <p className="muted small tool-note">Ingen formler matcher «{q.trim()}».</p> : null}
      <div className="tool-list" id="tool-search-results" role="listbox" aria-label="Formler">
        {results.map((r, i) => (
          <div key={r.key} role="option" aria-selected={i === hi} className={`tool-row${i === hi ? " is-hi" : ""}`} onMouseMove={(e) => { if (e.movementX || e.movementY) setHi(i); }}>
            <button type="button" className="tool-row-open" tabIndex={-1} onClick={() => onOpenFormula(r.key)}>
              <span className="tool-row-name">{r.name} <span className="muted">· {r.group}</span></span>
              <Tex tex={r.latex} />
            </button>
            <InsertBtn target={target} name={r.name} onClick={() => target?.insertText(`$${r.latex}$`)} />
          </div>
        ))}
      </div>
    </>
  );
}

function PlusIcon(): ReactNode {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden>
      <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
