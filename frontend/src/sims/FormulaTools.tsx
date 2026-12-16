import { useState } from "react";
import { Topic, TopicFormula, toolsApi, topicsApi } from "../api";
import { Tex } from "../components/Math";
import { useApi } from "../useApi";
import { Panel, fmt, usePersisted, useSolve } from "./kit";

/*
 * Two tools that work on any formula of the topic:
 * - Forholdsregner: multiply the inputs by factors ("dobbelt så lang, halv diameter") → factor on the answer.
 * - Usikkerhedsberegner: independent relative uncertainties of the inputs → relative uncertainty of the answer
 *   (added in quadrature; the worst case adds them up). For a product of powers the sensitivity is the power.
 */

function useFormula(topicId: string, key: string) {
  const [topic] = useApi(() => topicsApi.get(topicId), [topicId]);
  const formulas = (topic?.formulas ?? []).filter((f) => f.calc);
  const [s, setS] = usePersisted<{ formula: string; unknown: string; vals: Record<string, string>; values: Record<string, string> }>(
    `${key}.${topicId}`, { formula: "", unknown: "", vals: {}, values: {} });
  const f: TopicFormula | undefined = formulas.find((x) => x.id === s.formula) ?? formulas[0];
  const consts = new Set((topic?.quantities ?? []).filter((q) => q.const).map((q) => q.id));
  const all = f?.calc?.vars ?? [];
  const vars = all.filter((v) => !(v.q && consts.has(v.q))); // constants (G, k, μ0) neither change nor carry uncertainty
  const unknown = vars.find((v) => v.name === s.unknown)?.name ?? vars[0]?.name ?? "";
  return { topic, formulas, f, vars, unknown, s, setS };
}

function Picker({ topic, formulas, f, vars, unknown, setS }: {
  topic: Topic | null; formulas: TopicFormula[]; f?: TopicFormula; vars: { name: string; sym: string; label: string }[]; unknown: string;
  setS: (fn: (o: { formula: string; unknown: string; vals: Record<string, string>; values: Record<string, string> }) => { formula: string; unknown: string; vals: Record<string, string>; values: Record<string, string> }) => void;
}) {
  if (!topic) return <p className="sim-hint">Henter formlerne …</p>;
  return (
    <div className="sim-row">
      <label className="sim-field"><span className="sim-field-label">Formel</span>
        <select className="sim-select" value={f?.id ?? ""} onChange={(e) => setS((o) => ({ ...o, formula: e.target.value, unknown: "", vals: {}, values: {} }))}>
          {formulas.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select></label>
      <label className="sim-field"><span className="sim-field-label">Find</span>
        <select className="sim-select" value={unknown} onChange={(e) => setS((o) => ({ ...o, unknown: e.target.value }))}>
          {vars.map((v) => <option key={v.name} value={v.name}>{v.label}</option>)}
        </select></label>
      {f ? <span className="sim-formula"><Tex tex={f.latex} /></span> : null}
    </div>
  );
}

export function RatioTool({ topicId }: { topicId: string }) {
  const st = useFormula(topicId, "ratio");
  const { f, vars, unknown, s, setS } = st;
  const factors = Object.fromEntries(vars.filter((v) => v.name !== unknown).map((v) => [v.name, s.vals[v.name] ?? ""]));
  const { data, error } = useSolve<{ factor: number; exact: string | null; depends: boolean }>(
    () => toolsApi.ratio({ topic: topicId, formula: f?.id, unknown, factors, values: s.values }), [topicId, f?.id, unknown, JSON.stringify(factors), JSON.stringify(s.values)]);
  const target = vars.find((v) => v.name === unknown);
  return (
    <div className="sim">
      <p className="sim-lead">Hvor mange gange ændres svaret, når du ganger nogle af størrelserne med en faktor? Skriv fx 2, 1/2 eller 0,5. Tomt betyder uændret.</p>
      <Panel title="Formel"><Picker {...st} /></Panel>
      <Panel title="Faktorer">
        <div className="sim-row">
          {vars.filter((v) => v.name !== unknown).map((v) => (
            <label key={v.name} className="sim-field" title={v.label}>
              <span className="sim-field-label"><Tex tex={v.sym} /><span>{v.label}</span></span>
              <span className="sim-field-row">×<input value={s.vals[v.name] ?? ""} placeholder="1" aria-label={`Faktor på ${v.label}`}
                onChange={(e) => setS((o) => ({ ...o, vals: { ...o.vals, [v.name]: e.target.value } }))} style={{ width: "7ch" }} /></span>
            </label>
          ))}
        </div>
        {data?.depends ? (
          <div className="sim-row" style={{ marginTop: 8 }}>
            <span className="sim-hint">Faktoren afhænger af værdierne (formlen er ikke et rent produkt). Værdier:</span>
            {vars.filter((v) => v.name !== unknown).map((v) => (
              <label key={v.name} className="sim-field"><span className="sim-field-label"><Tex tex={v.sym} /></span>
                <span className="sim-field-row"><input value={s.values[v.name] ?? ""} placeholder={(v as { default?: string }).default ?? "?"}
                  onChange={(e) => setS((o) => ({ ...o, values: { ...o.values, [v.name]: e.target.value } }))} style={{ width: "9ch" }} /></span></label>
            ))}
          </div>
        ) : null}
      </Panel>
      {error ? <p className="sim-msg sim-msg--bad" role="alert">{error}</p> : data && target ? (
        <Panel title="Resultat">
          <p className="sim-big"><Tex tex={`${target.sym}\\;\\text{ganges med}\\; ${data.exact ?? fmt(data.factor).replace(",", "{,}")}`} /></p>
          <p className="sim-hint">{data.factor > 1 ? `${fmt(data.factor)} gange større` : data.factor < 1 ? `${fmt(1 / data.factor)} gange mindre` : "uændret"}.</p>
        </Panel>
      ) : null}
    </div>
  );
}

export function UncertaintyTool({ topicId }: { topicId: string }) {
  const st = useFormula(topicId, "uncert");
  const { f, vars, unknown, s, setS } = st;
  const rel = Object.fromEntries(vars.filter((v) => v.name !== unknown).map((v) => [v.name, s.vals[v.name] ?? ""]));
  const any = Object.values(rel).some((x) => x.trim());
  const { data, error } = useSolve<{ terms: { var: string; rel: number; sens: number; sens_tex: string | null; contrib: number }[]; rel: number; rel_max: number }>(
    () => (any ? toolsApi.uncertainty({ topic: topicId, formula: f?.id, unknown, rel, values: s.values }) : Promise.resolve(null as never)),
    [topicId, f?.id, unknown, JSON.stringify(rel), JSON.stringify(s.values), any]);
  const [showVals, setShowVals] = useState(false);
  const target = vars.find((v) => v.name === unknown);
  const res = any ? data : null;
  return (
    <div className="sim">
      <p className="sim-lead">
        Skriv de relative usikkerheder på målingerne (i %). Uafhængige usikkerheder lægges sammen i kvadrat:
        δ = √(Σ (nᵢ δᵢ)²), hvor nᵢ er eksponenten (følsomheden) for hver størrelse.
      </p>
      <Panel title="Formel"><Picker {...st} /></Panel>
      <Panel title="Usikkerheder" actions={<button type="button" className="link-btn" onClick={() => setShowVals((x) => !x)}>{showVals ? "Skjul værdier" : "Værdier …"}</button>}>
        <div className="sim-row">
          {vars.filter((v) => v.name !== unknown).map((v) => (
            <label key={v.name} className="sim-field" title={v.label}>
              <span className="sim-field-label"><Tex tex={v.sym} /><span>{v.label}</span></span>
              <span className="sim-field-row"><input value={s.vals[v.name] ?? ""} placeholder="0" aria-label={`Relativ usikkerhed på ${v.label} (%)`}
                onChange={(e) => setS((o) => ({ ...o, vals: { ...o.vals, [v.name]: e.target.value } }))} style={{ width: "7ch" }} /><span className="sim-unit">%</span></span>
            </label>
          ))}
        </div>
        {showVals ? (
          <div className="sim-row" style={{ marginTop: 8 }}>
            <span className="sim-hint">Kun nødvendigt, når formlen ikke er et rent produkt af potenser:</span>
            {vars.filter((v) => v.name !== unknown).map((v) => (
              <label key={v.name} className="sim-field"><span className="sim-field-label"><Tex tex={v.sym} /></span>
                <span className="sim-field-row"><input value={s.values[v.name] ?? ""} placeholder={(v as { default?: string }).default ?? "?"}
                  onChange={(e) => setS((o) => ({ ...o, values: { ...o.values, [v.name]: e.target.value } }))} style={{ width: "9ch" }} /></span></label>
            ))}
          </div>
        ) : null}
      </Panel>
      {error ? <p className="sim-msg sim-msg--bad" role="alert">{error}</p> : res && target ? (
        <Panel title="Resultat">
          <table className="sim-table">
            <thead><tr><th>Størrelse</th><th>δ</th><th>Følsomhed n</th><th>Bidrag |n|·δ</th></tr></thead>
            <tbody>
              {res.terms.map((t) => {
                const v = vars.find((x) => x.name === t.var)!;
                return <tr key={t.var}><td><Tex tex={v.sym} /> {v.label}</td><td>{fmt(t.rel * 100, 3)} %</td>
                  <td>{t.sens_tex !== null ? <Tex tex={t.sens_tex} /> : fmt(t.sens)}</td><td>{fmt(t.contrib * 100, 3)} %</td></tr>;
              })}
            </tbody>
          </table>
          <p className="sim-big">δ<sub>{target.label.toLowerCase()}</sub> = {fmt(res.rel * 100, 3)} % <span className="sim-hint">(uafhængige)</span></p>
          <p className="sim-hint">Værste tilfælde (afhængige, lagt sammen): {fmt(res.rel_max * 100, 3)} %.</p>
        </Panel>
      ) : null}
    </div>
  );
}
