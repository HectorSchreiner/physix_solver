import { KeyboardEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Block, ConvState, SolverSession, Topic } from "../api";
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

/** Where the open page can take things from the tools; null when no page is open. */
export type InsertTarget = {
  label: string; // "Opgave 7"
  insertText: (md: string) => void;
  insertBlock: (b: Block) => void;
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
}) {
  const { tool, onClose, target } = props;
  const label = TOOLS.find((t) => t.id === tool)!.label;
  return (
    <aside className="toolwin" aria-label={label}>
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
  const showing = pageTopics.length && !all ? pageTopics : topics;
  return (
    <>
      {pageTopics.length ? (
        <div className="seg-chips" role="group" aria-label="Hvilke formler">
          <button type="button" className={`chip${!all ? " chip--on" : ""}`} aria-pressed={!all} onClick={() => setAll(false)}>Sidens emner</button>
          <button type="button" className={`chip${all ? " chip--on" : ""}`} aria-pressed={all} onClick={() => setAll(true)}>Vis alle</button>
        </div>
      ) : (
        <p className="muted small tool-note">Giv siden et emne, så vises kun det emnes formler.</p>
      )}
      <div className="tool-list">
        {showing.map((t) => t.groups.map((g) => {
          const fs = t.formulas.filter((f) => f.group === g.id);
          return fs.length ? (
            <div key={`${t.id}/${g.id}`} className="tool-group" role="group" aria-label={g.title}>
              <div className="tool-group-label">{showing.length > 1 ? `${t.title} · ` : ""}{g.title}</div>
              {fs.map((f) => (
                <div key={f.id} className="tool-row">
                  <button type="button" className="tool-row-open" onClick={() => onOpenFormula(`f:${t.id}/${f.id}`)} title="Åbn formlen i en fane">
                    <span className="tool-row-name">{f.name}</span>
                    <Tex tex={f.latex} />
                  </button>
                  <InsertBtn target={target} name={f.name} onClick={() => target?.insertText(`$${f.latex}$`)} />
                </div>
              ))}
            </div>
          ) : null;
        }))}
      </div>
    </>
  );
}

// ------------------------------------------------------------------------------- Opgave-solver

function SolverTool({ topics, pageTopics, target, free, setFree, solverPages, onOpenPage }: {
  topics: Topic[]; pageTopics: Topic[]; target: InsertTarget; free: FreeState; setFree: (f: FreeState) => void;
  solverPages: { key: string; label: string; summary: string }[]; onOpenPage: (key: string) => void;
}) {
  const use = pageTopics.length ? pageTopics : topics;
  const session = useRef(free.solver.session);
  return (
    <>
      <p className="muted small tool-note">Fri regning – den hører ikke til en side.</p>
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
      {!q.trim() ? <p className="muted small tool-note"><kbd>↑</kbd> <kbd>↓</kbd> vælg · <kbd>Enter</kbd> åbner formlen · <kbd>⇧⇧</kbd> herhen</p> : null}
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
