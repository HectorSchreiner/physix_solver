import { toolsApi } from "../api";
import { Tex } from "../components/Math";
import { Panel, usePersisted, useSolve } from "./kit";

/*
 * Dimensionsanalyse: the variables of a model with their units give a dimension matrix (M, L, T …). The
 * backend finds the simplest products of powers that make a mass, a length, a time or a dimensionless group
 * (natural scales), and checks a candidate expression typed by the user.
 */

type Var = { name: string; unit: string; label: string };
type State = { vars: Var[]; target: string; other: string; candidate: string };
const FALL: Var[] = [
  { name: "m", unit: "kg", label: "masse" }, { name: "g", unit: "m/s^2", label: "tyngdeacceleration" },
  { name: "h", unit: "m", label: "højde" }, { name: "k", unit: "kg/s", label: "luftmodstand F = kv" },
];
const INITIAL: State = { vars: FALL, target: "tid", other: "", candidate: "m/k" };
type Res = {
  matrix: { rows: string[]; cols: string[]; dims: Record<string, Record<string, string>> };
  goal: string; scales: { latex: string }[];
  check: { latex: string; dim: string | null; consistent: boolean; match: boolean } | null;
};

export function ScalesTool() {
  const [s, setS] = usePersisted<State>("scales", INITIAL);
  const target = s.target === "andet" ? s.other : s.target;
  const { data, error } = useSolve<Res>(() => toolsApi.scales<Res>({ variables: s.vars, target, candidate: s.candidate }),
    [JSON.stringify(s.vars), target, s.candidate]);
  const setVar = (i: number, patch: Partial<Var>) => setS((o) => ({ ...o, vars: o.vars.map((v, j) => (j === i ? { ...v, ...patch } : v)) }));
  return (
    <div className="sim">
      <p className="sim-lead">
        Skriv modellens variable med deres SI-enhed. Værktøjet finder de simpleste kombinationer m^a g^b … med
        dimension masse, længde, tid – eller en dimensionsløs gruppe – og tjekker et udtryk, du selv skriver.
      </p>
      <div className="sim-row">
        <button type="button" className="btn btn--small" onClick={() => setS(INITIAL)}>Fald med luftmodstand</button>
        <button type="button" className="btn btn--small" onClick={() => setS({
          vars: [{ name: "m", unit: "kg", label: "masse" }, { name: "v", unit: "m/s", label: "fart" }, { name: "L", unit: "m", label: "længde" },
            { name: "g", unit: "m/s^2", label: "tyngdeacceleration" }, { name: "F", unit: "N", label: "kraft" }],
          target: "tid", other: "", candidate: "sqrt(m*L/F)",
        })}>a = f(m, v, L, g, F)</button>
        <button type="button" className="btn btn--small" onClick={() => setS({
          vars: [{ name: "L", unit: "m", label: "snorlængde" }, { name: "g", unit: "m/s^2", label: "tyngdeacceleration" }, { name: "m", unit: "kg", label: "masse" }],
          target: "tid", other: "", candidate: "sqrt(L/g)",
        })}>Pendul</button>
      </div>
      <div className="sim-cols">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Variable">
            <table className="sim-table">
              <thead><tr><th>Navn</th><th>Enhed (SI)</th><th>Betydning</th><th /></tr></thead>
              <tbody>
                {s.vars.map((v, i) => (
                  <tr key={i}>
                    <td><input className="cyc-in" style={{ width: "6ch" }} aria-label={`Navn på variabel ${i + 1}`} value={v.name} onChange={(e) => setVar(i, { name: e.target.value })} /></td>
                    <td><input className="cyc-in" style={{ width: "10ch" }} aria-label={`Enhed for ${v.name || `variabel ${i + 1}`}`} value={v.unit} onChange={(e) => setVar(i, { unit: e.target.value })} /></td>
                    <td><input className="cyc-in" style={{ width: "18ch" }} aria-label={`Betydning af ${v.name || `variabel ${i + 1}`}`} value={v.label} onChange={(e) => setVar(i, { label: e.target.value })} /></td>
                    <td>{s.vars.length > 1 ? <button type="button" className="link-btn" aria-label={`Slet ${v.name || `variabel ${i + 1}`}`} onClick={() => setS((o) => ({ ...o, vars: o.vars.filter((_, j) => j !== i) }))}>×</button> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {s.vars.length < 8 ? <button type="button" className="btn btn--small" style={{ marginTop: 8 }} onClick={() => setS((o) => ({ ...o, vars: [...o.vars, { name: "", unit: "", label: "" }] }))}>Tilføj variabel</button> : null}
            <p className="sim-hint">Enheder som kg, m/s^2, N, J, kg/s, N/m. Navne med bogstaver, fx m, g, h, k.</p>
          </Panel>
          <Panel title="Hvad søger du?">
            <div className="sim-row">
              <label className="sim-field"><span className="sim-field-label">Dimension</span>
                <select className="sim-select" value={s.target} onChange={(e) => setS((o) => ({ ...o, target: e.target.value }))}>
                  <option value="masse">masse (M)</option><option value="laengde">længde (L)</option><option value="tid">tid (T)</option>
                  <option value="dimensionsloes">dimensionsløs gruppe</option><option value="andet">anden enhed …</option>
                </select></label>
              {s.target === "andet" ? <label className="sim-field"><span className="sim-field-label">Enhed</span>
                <input className="cyc-in" aria-label="Søgt enhed" value={s.other} placeholder="fx m/s" onChange={(e) => setS((o) => ({ ...o, other: e.target.value }))} /></label> : null}
            </div>
            <label className="sim-field" style={{ marginTop: 8 }}><span className="sim-field-label">Tjek et udtryk (fx sqrt(m*L/F), m/k, v^2/g)</span>
              <input className="cyc-in" style={{ width: "24ch" }} aria-label="Udtryk der skal tjekkes" value={s.candidate} onChange={(e) => setS((o) => ({ ...o, candidate: e.target.value }))} /></label>
            {data?.check ? (
              <p className={`sim-msg${data.check.match ? "" : " sim-msg--bad"}`} style={{ marginTop: 8 }}>
                <Tex tex={data.check.latex} /> har dimensionen {data.check.consistent ? data.check.dim : "– leddene har forskellig dimension, så udtrykket giver ikke mening"}
                {data.check.consistent ? (data.check.match ? " – det passer." : ` – ikke ${data.goal}.`) : ""}
              </p>
            ) : null}
          </Panel>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {error ? <p className="sim-msg sim-msg--bad" role="alert">{error}</p> : null}
          {data ? <>
            <Panel title="Dimensionsmatrix">
              <table className="sim-table">
                <thead><tr><th /> {data.matrix.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>
                  {data.matrix.rows.map((r) => (
                    <tr key={r}><td><strong>{r}</strong></td>{data.matrix.cols.map((c) => <td key={c}>{data.matrix.dims[c]?.[r] ?? "0"}</td>)}</tr>
                  ))}
                </tbody>
              </table>
              <p className="sim-hint">Hver søjle er eksponenterne for variablens enhed. En skala μ = mᵃgᵇ… kræver, at eksponenterne summer til målets.</p>
            </Panel>
            <Panel title={`Kombinationer med dimension ${data.goal}`}>
              {data.scales.length ? (
                <ol className="scales-list">{data.scales.map((x, i) => <li key={i}><Tex tex={x.latex} /></li>)}</ol>
              ) : <p className="sim-msg">Ingen enkle kombinationer (højst 4 variable, eksponenter fra −2 til 2 i halve).</p>}
              <p className="sim-hint">De simpleste står først. Alle andre fås ved at gange med dimensionsløse grupper.</p>
            </Panel>
          </> : null}
        </div>
      </div>
    </div>
  );
}
