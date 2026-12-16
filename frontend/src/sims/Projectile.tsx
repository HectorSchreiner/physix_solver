import { toolsApi } from "../api";
import { ArrowDefs, Axes, Frame, Panel, QField, fmt, sx, sy, usePersisted, useSolve } from "./kit";

/*
 * Kast-løser: motion with constant acceleration – a throw, a fall, or a charged particle in a uniform
 * vertical field (with or without gravity). Fill in what you know; the backend (SymPy) finds the rest
 * and every solution (two angles can reach the same point).
 */

type Inp = {
  gravity: boolean; field: boolean;
  v0: string; theta: string; h0: string; h1: string; t: string; R: string; v1: string; a: string; H: string;
  q: string; m: string; E: string;
};
const EMPTY: Inp = { gravity: true, field: false, v0: "", theta: "", h0: "", h1: "", t: "", R: "", v1: "", a: "", H: "", q: "", m: "", E: "" };
const INITIAL: Inp = { ...EMPTY, v0: "20 m/s", theta: "30°", h0: "0 m", h1: "0 m" };
type Sol = { values: Record<string, number>; path: { x: number; y: number }[] };
type Res = { solutions: Sol[]; unknowns: string[] };

const PRESETS: { label: string; inp: Partial<Inp> }[] = [
  { label: "Skråt kast", inp: { v0: "20 m/s", theta: "30°", h0: "0 m", h1: "0 m" } },
  { label: "Vandret kast fra højde", inp: { v0: "8,0 m/s", theta: "0°", h0: "1,2 m", h1: "0 m" } },
  { label: "Lodret kast op", inp: { v0: "15 m/s", theta: "90°", h0: "0 m", h1: "0 m" } },
  { label: "Ram et punkt (find vinkel)", inp: { v0: "25 m/s", h0: "0 m", h1: "5 m", R: "40 m" } },
  { label: "Ladet kugle i E-felt", inp: { field: true, gravity: true, v0: "0 m/s", theta: "-90°", h0: "20 cm", h1: "0 m", t: "0,65 s", q: "0,13 mC", m: "53 g" } },
];

const DEG = 180 / Math.PI;

export function ProjectileTool() {
  const [s, setS] = usePersisted<Inp>("projectile", INITIAL);
  const set = (k: keyof Inp) => (v: string) => setS((o) => ({ ...o, [k]: v }));
  const body = { ...s };
  const { data, error } = useSolve<Res>(() => toolsApi.projectile<Res>(body), [JSON.stringify(body)]);
  const sols = error ? [] : data?.solutions ?? [];

  return (
    <div className="sim">
      <p className="sim-lead">
        Udfyld det, du kender, og lad resten stå tomt – så regnes resten ud. Opad er positivt; vinklen måles over
        vandret (negativ = nedad). Med elektrisk felt er accelerationen a = −g + qE/m (E positiv opad).
      </p>
      <div className="sim-row">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" className="btn btn--small" onClick={() => setS({ ...EMPTY, ...p.inp })}>{p.label}</button>
        ))}
        <button type="button" className="btn btn--small" onClick={() => setS(EMPTY)}>Tøm</button>
      </div>
      <div className="sim-cols">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Det du kender">
            <div className="sim-row">
              <label className="sim-check"><input type="checkbox" checked={s.gravity} onChange={(e) => setS((o) => ({ ...o, gravity: e.target.checked }))} />Tyngde (g = 9,82 m/s²)</label>
              <label className="sim-check"><input type="checkbox" checked={s.field} onChange={(e) => setS((o) => ({ ...o, field: e.target.checked }))} />Lodret elektrisk felt</label>
            </div>
            <div className="sim-row" style={{ marginTop: 8 }}>
              <QField label="Startfart" sym="v_0" unit="m/s" value={s.v0} onChange={set("v0")} />
              <QField label="Vinkel over vandret" sym="\theta" unit="°" value={s.theta} onChange={set("theta")} />
              <QField label="Starthøjde" sym="h_0" unit="m" value={s.h0} onChange={set("h0")} placeholder="0" />
              <QField label="Sluthøjde" sym="h_1" unit="m" value={s.h1} onChange={set("h1")} />
              <QField label="Tid" sym="t" unit="s" value={s.t} onChange={set("t")} />
              <QField label="Vandret afstand" sym="R" unit="m" value={s.R} onChange={set("R")} />
              <QField label="Slutfart" sym="v_1" unit="m/s" value={s.v1} onChange={set("v1")} />
              <QField label="Største højde" sym="H" unit="m" value={s.H} onChange={set("H")} />
              {!s.gravity || s.field ? <QField label="Lodret acceleration (opad +)" sym="a" unit="m/s²" value={s.a} onChange={set("a")} /> : null}
            </div>
            {s.field ? (
              <div className="sim-row" style={{ marginTop: 8 }}>
                <QField label="Ladning" sym="q" unit="C" value={s.q} onChange={set("q")} />
                <QField label="Masse" sym="m" unit="kg" value={s.m} onChange={set("m")} />
                <QField label="Felt (opad +)" sym="E" unit="V/m" value={s.E} onChange={set("E")} />
              </div>
            ) : null}
            <p className="sim-hint">Vinkler med ° (30°). Uden tyngde og felt: giv selv accelerationen.</p>
          </Panel>
          {error ? <p className="sim-msg sim-msg--bad" role="alert">{error}</p> : null}
          {sols.length ? (
            <Panel title={sols.length > 1 ? `Resultat – ${sols.length} løsninger` : "Resultat"}>
              <table className="sim-table">
                <thead><tr><th /> {sols.map((_, i) => <th key={i}>{sols.length > 1 ? `Løsning ${i + 1}` : "Værdi"}</th>)}</tr></thead>
                <tbody>
                  {ROWS.filter((r) => !r.field || s.field).map((r) => (
                    <tr key={r.k}>
                      <td>{r.label}</td>
                      {sols.map((sol, i) => <td key={i} className={isGiven(s, r.k) ? "" : "sim-pos"}>{r.show(sol.values)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="sim-hint">Grønne tal er regnet ud; de andre har du givet.</p>
            </Panel>
          ) : null}
        </div>
        <Panel title="Bane">
          <Trajectory sols={sols} />
        </Panel>
      </div>
    </div>
  );
}

const isGiven = (s: Inp, k: string) => !!(s as unknown as Record<string, unknown>)[k] && typeof (s as unknown as Record<string, unknown>)[k] === "string"
  && ((s as unknown as Record<string, string>)[k]).trim() !== "";

const ROWS: { k: string; label: string; show: (v: Record<string, number>) => string; field?: boolean }[] = [
  { k: "v0", label: "Startfart v₀", show: (v) => `${fmt(v.v0)} m/s` },
  { k: "theta", label: "Vinkel θ", show: (v) => `${fmt(v.theta * DEG)}°` },
  { k: "h0", label: "Starthøjde h₀", show: (v) => `${fmt(v.h0)} m` },
  { k: "h1", label: "Sluthøjde h₁", show: (v) => `${fmt(v.h1)} m` },
  { k: "t", label: "Tid t", show: (v) => `${fmt(v.t)} s` },
  { k: "R", label: "Vandret afstand", show: (v) => `${fmt(v.R)} m` },
  { k: "v1", label: "Slutfart v₁", show: (v) => `${fmt(v.v1)} m/s` },
  { k: "angle1", label: "Retning ved slut", show: (v) => `${fmt(v.angle1 * DEG)}°` },
  { k: "H", label: "Største højde", show: (v) => `${fmt(v.H)} m` },
  { k: "a", label: "Lodret acceleration a", show: (v) => `${fmt(v.a)} m/s²` },
  { k: "q", label: "Ladning q", show: (v) => `${fmt(v.q)} C`, field: true },
  { k: "m", label: "Masse m", show: (v) => `${fmt(v.m)} kg`, field: true },
  { k: "E", label: "Felt E (opad +)", show: (v) => `${fmt(v.E)} V/m`, field: true },
];

function Trajectory({ sols }: { sols: Sol[] }) {
  if (!sols.length) return <p className="sim-hint">Banen tegnes, når der er en løsning.</p>;
  const pts = sols.flatMap((s) => s.path);
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  let x0 = Math.min(0, ...xs), x1 = Math.max(...xs), y0 = Math.min(0, ...ys), y1 = Math.max(...ys);
  const span = Math.max(x1 - x0, y1 - y0, 1e-9);
  if (x1 - x0 < span * 0.3) { x0 -= span * 0.15; x1 += span * 0.15; }
  const f: Frame = { x0: x0 - (x1 - x0) * 0.05, x1: x1 + (x1 - x0) * 0.08, y0: y0 - (y1 - y0) * 0.05, y1: y1 + (y1 - y0) * 0.15 + 1e-9, w: 520, h: 340, pad: 44 };
  const colors = ["#56a8f5", "#e0bb65"];
  return (
    <svg className="sim-svg" viewBox={`0 0 ${f.w} ${f.h}`} role="img" aria-label="Banen">
      <ArrowDefs id="parrow" color="#dfe1e5" />
      <Axes f={f} xlabel="x (m)" ylabel="y (m)" />
      {sols.map((s, i) => {
        const d = s.path.map((p, j) => `${j ? "L" : "M"}${sx(f, p.x)},${sy(f, p.y)}`).join(" ");
        const v = s.values;
        const L = 34, st = s.path[0], en = s.path[s.path.length - 1];
        const k = Math.hypot(v.v1x, v.v1y) || 1;
        return (
          <g key={i}>
            <path d={d} fill="none" stroke={colors[i % 2]} strokeWidth={2.4} />
            <line x1={sx(f, st.x)} y1={sy(f, st.y)} x2={sx(f, st.x) + L * Math.cos(v.theta)} y2={sy(f, st.y) - L * Math.sin(v.theta)}
              stroke="#dfe1e5" strokeWidth={1.6} markerEnd="url(#parrow)" />
            <line x1={sx(f, en.x)} y1={sy(f, en.y)} x2={sx(f, en.x) + (L * v.v1x) / k} y2={sy(f, en.y) - (L * v.v1y) / k}
              stroke="#dfe1e5" strokeWidth={1.6} markerEnd="url(#parrow)" />
            <circle cx={sx(f, st.x)} cy={sy(f, st.y)} r={4} fill="#dfe1e5" />
            <circle cx={sx(f, en.x)} cy={sy(f, en.y)} r={4} fill={colors[i % 2]} />
          </g>
        );
      })}
    </svg>
  );
}
