import { SolveResult } from "../api";
import { Tex } from "./Math";

export function ResultView({ result, options, answer }: { result: SolveResult; options?: Record<string, string>; answer?: string[] | null }) {
  const selected = new Set(result.match?.selected ?? []);
  const hasOptions = options && Object.keys(options).length > 0;
  return (
    <div className="result">
      {result.warnings.map((w, i) => <div key={i} className="warning">⚠ {w}</div>)}

      {hasOptions && result.match && (
        <section className="card match">
          <h3>Matching option{selected.size === 1 ? "" : "s"}: {selected.size ? [...selected].join(", ") : "none within tolerance"}</h3>
          {answer && answer.length > 0 && (
            <p className={sameSet(answer, [...selected]) ? "ok" : "bad"}>
              Stored answer: {answer.join(", ")} {sameSet(answer, [...selected]) ? "✓ agrees" : "✗ differs"}
            </p>
          )}
          <ul className="option-list">
            {Object.entries(options!).map(([k, v]) => {
              const best = result.match!.scores.filter((s) => s.letter === k && s.error !== null).sort((a, b) => a.error! - b.error!)[0];
              return (
                <li key={k} className={selected.has(k) ? "selected" : ""}>
                  <b>{k}</b> {v}
                  {best && result.match!.method === "match" && best.error! < 1 && <span className="err"> Δ {(best.error! * 100).toFixed(1)} %</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {result.values.length > 0 && (
        <section className="card">
          <h3>Results</h3>
          <table className="values">
            <tbody>
              {result.values.map((v) => (
                <tr key={v.name}>
                  <td className="label">{v.label}</td>
                  <td className="value">{v.kind === "expr" ? <Tex tex={v.latex} /> : v.display}</td>
                  <td className="name mono">{v.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {result.tables.map((t, i) => (
        <section className="card" key={i}>
          <h3>{t.title}</h3>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>{t.columns.map((c) => <th key={c}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {t.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {result.steps.length > 0 && (
        <section className="card">
          <h3>Step by step</h3>
          <ol className="steps">
            {result.steps.map((s, i) => (
              <li key={i}>
                <div className="step-text">{s.text}</div>
                {s.latex && <Tex tex={s.latex} block />}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function sameSet(a: string[], b: string[]) {
  return a.length === b.length && [...a].sort().join() === [...b].sort().join();
}
