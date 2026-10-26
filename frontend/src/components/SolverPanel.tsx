import { useEffect, useMemo, useState } from "react";
import { api, InputSpec, SolveResult, SolverSchema } from "../api";
import { ResultView } from "./ResultView";

type Params = Record<string, unknown>;

function initialValue(inp: InputSpec): unknown {
  const d = inp.default;
  if (inp.kind === "table") return Array.isArray(d) ? d.map((row) => ({ ...(row as object) })) : [];
  if (inp.kind === "bool") return Boolean(d);
  if (d === null || d === undefined) return "";
  return String(d);
}

export type MatchConfig = {
  options?: Record<string, string>;
  statements?: Record<string, string>;
  targets?: string[];
  multi?: boolean;
  tol?: number;
  answer?: string[] | null;
};

/** Auto-generated form for one solver + result display + optional option matching. */
export function SolverPanel({ schema, preset, match, displayOptions }: {
  schema: SolverSchema;
  preset?: Params;
  match?: MatchConfig;
  displayOptions?: Record<string, string>; // option texts shown to the user (may differ from match texts)
}) {
  const defaults = useMemo(() => {
    const p: Params = {};
    for (const inp of schema.inputs) p[inp.name] = initialValue(inp);
    for (const [k, v] of Object.entries(preset ?? {})) p[k] = typeof v === "number" ? String(v) : v;
    return p;
  }, [schema, preset]);

  const [params, setParams] = useState<Params>(defaults);
  const [optionsText, setOptionsText] = useState("");
  const [multi, setMulti] = useState(false);
  const [result, setResult] = useState<SolveResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setParams(defaults);
    setResult(null);
    setError(null);
  }, [defaults]);

  const set = (name: string, value: unknown) => setParams((p) => ({ ...p, [name]: value }));

  const userOptions = useMemo(() => parseOptions(optionsText), [optionsText]);

  async function solve() {
    setBusy(true);
    setError(null);
    try {
      const body = match?.options || match?.statements
        ? { solver: schema.id, params, options: match.options, statements: match.statements, targets: match.targets, multi: match.multi, tol: match.tol }
        : { solver: schema.id, params, options: Object.keys(userOptions).length ? userOptions : undefined, multi };
      setResult(await api.solve(body));
    } catch (e) {
      setResult(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="solver-panel">
      <form
        className="solver-form"
        onSubmit={(e) => {
          e.preventDefault();
          solve();
        }}
      >
        {schema.inputs.map((inp) => (
          <Field key={inp.name} inp={inp} value={params[inp.name]} onChange={(v) => set(inp.name, v)} />
        ))}
        {!match && (
          <details className="options-entry">
            <summary>Match against multiple-choice options (optional)</summary>
            <p className="hint">One option per line, e.g. <code>A) t = 24 s</code> or <code>B: L*sqrt(g/(2*h))</code>.</p>
            <textarea rows={5} value={optionsText} onChange={(e) => setOptionsText(e.target.value)} placeholder={"A) 14 s\nB) 16 s\nC) 24 s"} />
            <label className="inline">
              <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /> multiple answers allowed
            </label>
          </details>
        )}
        <div className="actions">
          <button type="submit" className="primary" disabled={busy}>{busy ? "Solving…" : "Solve"}</button>
          <button type="button" onClick={() => setParams(defaults)}>Reset</button>
        </div>
      </form>
      {error && <div className="error">⚠ {error}</div>}
      {result && <ResultView result={result} options={displayOptions ?? match?.options ?? userOptions} answer={match?.answer} />}
    </div>
  );
}

export function parseOptions(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*([A-Za-z])\s*[):.]\s*(.+)$/);
    if (m) out[m[1].toUpperCase()] = m[2].trim();
  }
  return out;
}

function Field({ inp, value, onChange }: { inp: InputSpec; value: unknown; onChange: (v: unknown) => void }) {
  const label = (
    <span className="field-label">
      {inp.label}
      {inp.unit && <span className="unit"> [{inp.unit}]</span>}
      {inp.optional && <span className="opt"> optional</span>}
    </span>
  );
  if (inp.kind === "table") return <TableField inp={inp} rows={(value as Record<string, unknown>[]) ?? []} onChange={onChange} label={label} />;
  if (inp.kind === "bool")
    return (
      <label className="field inline">
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} /> {label}
      </label>
    );
  if (inp.kind === "choice")
    return (
      <label className="field">
        {label}
        <select value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {inp.choices?.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
    );
  const multiline = inp.kind === "text" && String(value ?? "").includes("\n");
  return (
    <label className="field">
      {label}
      {multiline ? (
        <textarea rows={4} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input
          className={inp.kind === "expr" ? "mono" : ""}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={inp.unit ? `e.g. 2.5 or 2.5 ${inp.unit}` : ""}
        />
      )}
    </label>
  );
}

function TableField({ inp, rows, onChange, label }: { inp: InputSpec; rows: Record<string, unknown>[]; onChange: (v: unknown) => void; label: JSX.Element }) {
  const cols = inp.columns ?? [];
  const update = (i: number, col: string, v: unknown) => onChange(rows.map((r, j) => (j === i ? { ...r, [col]: v } : r)));
  const blank = () => Object.fromEntries(cols.map((c) => [c.name, c.kind === "choice" ? c.choices?.[0] ?? "" : ""]));
  return (
    <div className="field table-field">
      {label}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {cols.map((c) => <th key={c.name}>{c.label}</th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {cols.map((c) => (
                  <td key={c.name}>
                    {c.kind === "choice" ? (
                      <select value={String(r[c.name] ?? "")} onChange={(e) => update(i, c.name, e.target.value)}>
                        {c.choices?.map((ch) => <option key={ch}>{ch}</option>)}
                      </select>
                    ) : (
                      <input value={String(r[c.name] ?? "")} onChange={(e) => update(i, c.name, e.target.value)} />
                    )}
                  </td>
                ))}
                <td>
                  <button type="button" className="icon" title="Remove row" onClick={() => onChange(rows.filter((_, j) => j !== i))}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={() => onChange([...rows, blank()])}>+ Add row</button>
    </div>
  );
}
