import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ExploreResult, Quantity, Topic, exploreApi, unitsApi } from "../api";
import { Tex } from "./Math";
import { daNumber } from "../numfmt";
import { plainSym, suggest } from "../symbols";

type Row = { id: number; q: string; value: string; unit?: string };

/** "150", "0,97", "1.2e-5": a number without a unit, which then means "in the field's unit". */
const isBareNumber = (v: string) => /^\s*[-+]?(\d+[.,]?\d*|[.,]\d+)(e[-+]?\d+)?\s*$/i.test(v);
let nextId = 1;

/** "What can I find?": enter the quantities a task gives, get everything that follows plus hints. */
export function TaskSolver({ topic }: { topic: Topic }) {
  const quantities = useMemo(() => (topic.quantities ?? []).filter((q) => !q.const), [topic]);
  const byId = useMemo(() => Object.fromEntries((topic.quantities ?? []).map((q) => [q.id, q])), [topic]);
  const [rows, setRows] = useState<Row[]>([]);
  const [target, setTarget] = useState("");
  const [result, setResult] = useState<ExploreResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const used = new Set(rows.map((r) => r.q));
  const warned = new Set((result?.warnings ?? []).map((w) => w.q));
  const free = quantities.filter((q) => !used.has(q.id));

  function add(qid: string, value = "", unit?: string) {
    if (!qid) return;
    setRows((r) => [...r, { id: nextId++, q: qid, value, unit }]);
    setResult(null);
  }

  /** a typical value from a hint: add it and solve again straight away */
  function addAndRun(qid: string, value: string) {
    const next = [...rows.filter((r) => r.q !== qid), { id: nextId++, q: qid, value }];
    setRows(next);
    void run(undefined, next);
  }
  const update = (id: number, value: string) => setRows((r) => r.map((x) => (x.id === id ? { ...x, value } : x)));
  const remove = (id: number) => {
    setRows((r) => r.filter((x) => x.id !== id));
    setResult(null);
  };

  async function run(e?: FormEvent, current: Row[] = rows) {
    e?.preventDefault();
    const known = Object.fromEntries(
      current.filter((r) => r.value.trim()).map((r) => [r.q, isBareNumber(r.value) && r.unit ? `${r.value} ${r.unit}` : r.value]),
    );
    if (!Object.keys(known).length) {
      setError("Indsæt mindst én størrelse med en værdi.");
      setResult(null);
      return;
    }
    try {
      setResult(await exploreApi.run(topic.id, { known, target: target || undefined }));
      setError(null);
    } catch (err) {
      setResult(null);
      setError((err as Error).message);
    }
  }

  return (
    <form className="task" onSubmit={run}>
      <p className="task-lead">Skriv de størrelser, opgaven giver. Så finder solveren alt, du kan regne ud.</p>

      {rows.length ? (
        <ul className="task-rows">
          {rows.map((r) => {
            const q = byId[r.q] as Quantity;
            return (
              <li key={r.id} className={`task-row${warned.has(r.q) ? " task-row--warn" : ""}`}>
                <span className="task-sym" title={q.label}><Tex tex={q.sym} /></span>
                <span className="unit-field">
                  <input
                    value={r.value}
                    onChange={(e) => update(r.id, e.target.value)}
                    placeholder="tal"
                    aria-label={`${q.label} i ${r.unit || q.unit || "uden enhed"}`}
                    autoFocus={!r.value}
                    enterKeyHint="go"
                  />
                  <span className={`unit-tag${isBareNumber(r.value) || !r.value.trim() ? "" : " unit-tag--typed"}`}>
                    {isBareNumber(r.value) || !r.value.trim() ? (r.unit || q.unit || "–") : "enhed i feltet"}
                  </span>
                </span>
                <button type="button" className="icon-btn" onClick={() => remove(r.id)} aria-label={`Fjern ${q.label.toLowerCase()}`}>
                  <svg viewBox="0 0 16 16" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" /></svg>
                </button>
                <span className="task-label">{q.label}</span>
              </li>
            );
          })}
        </ul>
      ) : null}

      <SymbolInput options={free} onAdd={add} />

      <label className="field">
        <span>Hvad skal du finde? (valgfrit)</span>
        <select value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Vis alt, der kan findes</option>
          {quantities.map((q) => <option key={q.id} value={q.id}>{plainSym(q.sym)}  {q.label}</option>)}
        </select>
      </label>

      <button type="submit" className="btn btn--primary task-run">Find svar</button>

      {error ? <p className="calc-error" role="alert">{error}</p> : null}

      {result ? (
        <div className="task-out" aria-live="polite">
          {target ? (
            <p className={`task-target${result.target_found ? " task-target--ok" : ""}`}>
              {result.target_found
                ? `${byId[target].label} kan findes.`
                : `${byId[target].label} kan ikke findes endnu – se hints nedenfor.`}
            </p>
          ) : null}

          {result.warnings.length ? (
            <ul className="task-warnings" role="alert">
              {result.warnings.map((w) => <li key={w.q}>{w.text}</li>)}
            </ul>
          ) : null}

          <h3 className="task-h">Det kan du finde</h3>
          {result.derived.length ? (
            <ul className="task-derived">
              {result.derived.map((d) => (
                <li key={d.q} className={d.q === target ? "is-target" : undefined}>
                  <details>
                    <summary>
                      <span className="task-sym"><Tex tex={d.sym} /></span>
                      <span className="task-value">{daNumber(d.display)}</span>
                    </summary>
                    <div className="task-steps">
                      {d.steps.map((s) => <Tex key={s.text} tex={s.latex} block />)}
                    </div>
                  </details>
                  <span className="task-via">
                    {d.label.toLowerCase()} fra{" "}
                    <Link to={`/emne/${topic.id}/${d.formula_id}`}>{d.formula}</Link>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="task-none">Ingen formel kan løses med kun de størrelser. Se hvad der mangler nedenfor.</p>
          )}

          {result.hints.length ? (
            <>
              <h3 className="task-h">Næsten – det mangler du</h3>
              <ul className="task-hints">
                {result.hints.map((h) => (
                  <li key={h.formula_id}>
                    <Link to={`/emne/${topic.id}/${h.formula_id}`}>{h.formula}</Link>
                    {h.need && h.gives ? (
                      <span className="task-missing">
                        tilføj <Tex tex={h.need.sym} /> ({h.need.label.toLowerCase()}), så kan <Tex tex={h.gives.sym} /> findes
                        {h.need.common.length ? (
                          <span className="task-quick">
                            {h.need.common.map((c) => (
                              <button key={c.label} type="button" className="chip" onClick={() => addAndRun(h.need!.q, c.value)}>
                                {c.label} {c.value}
                              </button>
                            ))}
                          </span>
                        ) : null}
                      </span>
                    ) : (
                      <span className="task-missing">
                        mangler {h.missing.map((m, i) => (
                          <span key={m.sym} title={m.label}>{i > 0 ? " og " : ""}<Tex tex={m.sym} /></span>
                        ))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}

/**
 * Type a symbol ("m", "ΔT", "dT = 80 °C"), a unit ("kW") or a value with unit ("1,5 kW"),
 * or open the list. A unit brings up the quantities measured in it.
 */
function SymbolInput({ options, onAdd }: { options: Quantity[]; onAdd: (qid: string, value?: string, unit?: string) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [unitInfo, setUnitInfo] = useState<{ text: string; dim: string | null; has_number: boolean } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // ask the backend which physical dimension the typed text has ("kW" -> power)
  useEffect(() => {
    const t = text.trim();
    if (!t || t.includes("=")) {
      setUnitInfo(null);
      return;
    }
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const r = await unitsApi.dimension(t);
        if (alive) setUnitInfo({ text: t, ...r });
      } catch {
        if (alive) setUnitInfo(null);
      }
    }, 120);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [text]);

  const info = unitInfo && unitInfo.text === text.trim() ? unitInfo : null;
  const byUnit = useMemo(() => (info?.dim ? options.filter((q) => q.dim === info.dim) : []), [info, options]);
  const bySymbol = useMemo(() => (info?.has_number ? [] : suggest(text, options)), [text, options, info]);
  const hits = useMemo(() => {
    const seen = new Set<string>();
    const first = info?.has_number ? byUnit : bySymbol;
    const second = info?.has_number ? [] : byUnit;
    return [...first, ...second].filter((q) => (seen.has(q.id) ? false : (seen.add(q.id), true)));
  }, [byUnit, bySymbol, info]);
  const fromUnit = new Set(byUnit.map((q) => q.id));

  useEffect(() => setActive(0), [text]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  function commit(q: Quantity | undefined) {
    if (!q) return;
    const t = text.trim();
    let value = "";
    let unit: string | undefined;
    if (t.includes("=")) value = t.split("=").slice(1).join("=").trim();
    else if (fromUnit.has(q.id) && info?.has_number) value = t; // "1,5 kW" -> P = 1,5 kW
    else if (fromUnit.has(q.id)) unit = t; // "kW" -> P, typed in kW
    onAdd(q.id, value, unit);
    setText("");
    setOpen(false);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown") { setOpen(true); setActive((i) => Math.min(i + 1, hits.length - 1)); }
    else if (e.key === "ArrowUp") setActive((i) => Math.max(i - 1, 0));
    else if (e.key === "Enter") {
      if (!text.trim()) { setOpen(false); return; } // empty field: let Enter submit the form ("Find svar")
      if (!hits.length) return void e.preventDefault(); // nothing matches: keep the text, show the message
      commit(hits[active]);
    }
    else if (e.key === "Escape") setOpen(false);
    else return;
    e.preventDefault();
  }

  const list = text.trim() ? hits : options;
  const showList = open && list.length > 0;
  const bareNumber = info && !info.dim && info.has_number && !bySymbol.length;
  return (
    <div className="symbol-input" ref={boxRef}>
      <div className="symbol-field">
        <input
          value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          placeholder="Skriv symbol eller enhed, fx m, ΔT, kW eller 15 °C"
          aria-label="Tilføj størrelse: skriv symbol, enhed eller værdi med enhed, eller vælg på listen"
          role="combobox"
          aria-expanded={showList}
          aria-autocomplete="list"
          spellCheck={false}
        />
        <button type="button" className="icon-btn" aria-label="Vis alle størrelser" onClick={() => setOpen((o) => !o)}>
          <svg viewBox="0 0 10 10" aria-hidden><path d="M2 4l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
        </button>
      </div>
      {showList ? (
        <ul className="choice-menu symbol-menu" role="listbox">
          {list.map((q, i) => (
            <li
              key={q.id}
              role="option"
              aria-selected={i === active}
              className={`choice-item${i === active ? " choice-item--active" : ""}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => { e.preventDefault(); commit(q); }}
            >
              <span className="symbol-opt"><span className="task-sym"><Tex tex={q.sym} /></span>{q.label}</span>
              <span className="choice-hint">
                {fromUnit.has(q.id) && info?.has_number ? `= ${text.trim()}` : q.unit}
              </span>
            </li>
          ))}
        </ul>
      ) : open && text.trim() ? (
        <p className="symbol-none">
          {bareNumber
            ? "Skriv enheden med (fx 1,5 kW) eller symbolet først (fx e = 0,97)."
            : `Ingen størrelse i emnet passer til «${text.split("=")[0].trim()}».`}
        </p>
      ) : null}
    </div>
  );
}
