import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, Formula, SolveResult } from "../api";
import { Tex } from "../components/Math";
import { ResultView } from "../components/ResultView";
import { parseOptions } from "../components/SolverPanel";
import { useApi } from "../useApi";

export function EquationSolverPage() {
  const [search] = useSearchParams();
  const [formulas] = useApi(api.formulas, []);
  const [text, setText] = useState("x = x0 + v0*t + a*t^2/2");
  const [symbols, setSymbols] = useState<string[]>([]);
  const [knowns, setKnowns] = useState<Record<string, string>>({});
  const [unknowns, setUnknowns] = useState<Set<string>>(new Set(["t"]));
  const [useConstants, setUseConstants] = useState(true);
  const [positive, setPositive] = useState(false);
  const [optionsText, setOptionsText] = useState("");
  const [multi, setMulti] = useState(false);
  const [filter, setFilter] = useState("");
  const [result, setResult] = useState<SolveResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ?f=<formula id> preloads a formula from the theory pages
  useEffect(() => {
    const fid = search.get("f");
    const f = formulas?.find((x) => x.id === fid);
    if (f) setText(f.equation);
  }, [search, formulas]);

  const equations = useMemo(() => text.split("\n").map((l) => l.trim()).filter(Boolean), [text]);

  useEffect(() => {
    const t = setTimeout(() => {
      api.symbols(equations).then(setSymbols).catch(() => setSymbols([]));
    }, 250);
    return () => clearTimeout(t);
  }, [equations]);

  const add = (f: Formula) => setText((t) => (t.trim() ? `${t.trim()}\n${f.equation}` : f.equation));
  const toggle = (s: string) =>
    setUnknowns((u) => {
      const n = new Set(u);
      if (n.has(s)) n.delete(s);
      else n.add(s);
      return n;
    });

  async function solve() {
    setError(null);
    try {
      const opts = parseOptions(optionsText);
      setResult(
        await api.solveEquations({
          equations,
          knowns: Object.fromEntries(Object.entries(knowns).filter(([k, v]) => symbols.includes(k) && !unknowns.has(k) && v.trim())),
          unknowns: [...unknowns].filter((u) => symbols.includes(u)),
          use_constants: useConstants,
          positive_only: positive,
          options: Object.keys(opts).length ? opts : undefined,
          multi,
        }),
      );
    } catch (e) {
      setResult(null);
      setError((e as Error).message);
    }
  }

  const shown = (formulas ?? []).filter((f) => !filter || `${f.name} ${f.category} ${f.equation}`.toLowerCase().includes(filter.toLowerCase()));

  return (
    <>
      <h1>Equation solver</h1>
      <p className="lead">
        Write one equation per line (or add them from the formula sheet), fill in the known values and tick the unknowns. Symbols you
        leave empty stay symbolic, which is useful for options like <code>L*sqrt(g/(2*h))</code>.
      </p>
      <div className="two-col">
        <div>
          <div className="card">
            <label className="field">
              <span className="field-label">Equations</span>
              <textarea className="mono" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <p className="hint">Syntax: <code>*</code> multiply, <code>^</code> power, <code>sqrt()</code>, <code>sin()</code> (radians), <code>pi</code>, <code>log()</code> = ln.</p>
            {symbols.length > 0 && (
              <table className="symbols">
                <thead>
                  <tr><th>Symbol</th><th>Unknown?</th><th>Known value (SI or with unit)</th></tr>
                </thead>
                <tbody>
                  {symbols.map((s) => (
                    <tr key={s}>
                      <td className="mono">{s}</td>
                      <td><input type="checkbox" checked={unknowns.has(s)} onChange={() => toggle(s)} /></td>
                      <td>
                        <input
                          disabled={unknowns.has(s)}
                          value={knowns[s] ?? ""}
                          onChange={(e) => setKnowns((k) => ({ ...k, [s]: e.target.value }))}
                          placeholder={["g", "G", "R", "k_B", "c"].includes(s) && useConstants ? "constant" : "symbolic"}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <label className="inline"><input type="checkbox" checked={useConstants} onChange={(e) => setUseConstants(e.target.checked)} /> fill in g = 9.82, G, R… automatically</label>
            <label className="inline"><input type="checkbox" checked={positive} onChange={(e) => setPositive(e.target.checked)} /> assume all symbols positive (cleaner symbolic answers, drops negative roots)</label>
            <details className="options-entry">
              <summary>Match against multiple-choice options (optional)</summary>
              <textarea rows={4} value={optionsText} onChange={(e) => setOptionsText(e.target.value)} placeholder={"A) L*sqrt(g/h)\nB) sqrt(g*L^2/(2*h))"} />
              <label className="inline"><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /> multiple answers</label>
            </details>
            <div className="actions"><button className="primary" onClick={solve}>Solve</button></div>
          </div>
          {error && <div className="error">⚠ {error}</div>}
          {result && <ResultView result={result} options={parseOptions(optionsText)} />}
        </div>
        <aside className="card formula-sheet">
          <h3>Formula sheet</h3>
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter formulas…" />
          <ul>
            {shown.map((f) => (
              <li key={f.id}>
                <button className="link" onClick={() => add(f)} title={`Add: ${f.equation}`}>
                  <span className="f-name">{f.name}</span>
                  <Tex tex={f.latex} />
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}
