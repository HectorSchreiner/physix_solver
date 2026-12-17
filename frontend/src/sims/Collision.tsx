import { ArrowDefs, Panel, QField, fmt, usePersisted, useSI } from "./kit";

/*
 * Stød: two bodies on a line (elastic, perfectly inelastic, or any coefficient of restitution e), or a 2D
 * crash where they stick together. Before/after velocities, momentum, kinetic energy and what is lost.
 * Velocities in 1D are signed (+ to the right); in 2D a speed and a direction (degrees from +x).
 */

type Kind = "elastisk" | "uelastisk" | "e";
type State = {
  mode: "1d" | "2d"; kind: Kind; e: string;
  m1: string; v1: string; m2: string; v2: string;
  a1: string; a2: string;
};
const INITIAL: State = { mode: "1d", kind: "elastisk", e: "0,5", m1: "1,0 kg", v1: "5,0 m/s", m2: "4,0 kg", v2: "-5,0 m/s", a1: "0", a2: "90" };

export function CollisionTool() {
  const [s, setS] = usePersisted<State>("collision", INITIAL);
  const set = (k: keyof State) => (x: string) => setS((o) => ({ ...o, [k]: x }));
  const m1 = useSI(s.m1, "kg").value, m2 = useSI(s.m2, "kg").value;
  const v1 = useSI(s.v1, "m/s").value, v2 = useSI(s.v2, "m/s").value;
  const eNum = s.kind === "elastisk" ? 1 : s.kind === "uelastisk" ? 0 : Number(s.e.replace(",", "."));
  const ok = m1 && m2 && v1 !== undefined && v2 !== undefined && Number.isFinite(eNum) && eNum >= 0 && eNum <= 1;

  return (
    <div className="sim">
      <div className="sim-row">
        <div className="sim-tabs" role="group" aria-label="Type">
          <button type="button" className={s.mode === "1d" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "1d" }))}>Stød på en linje</button>
          <button type="button" className={s.mode === "2d" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "2d" }))}>Sammenstød i planen (hænger sammen)</button>
        </div>
        {s.mode === "1d" ? <>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, ...INITIAL, kind: "uelastisk" }))}>m og 4m mod hinanden</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "1d", kind: "elastisk", m1: "1,0 kg", v1: "3,0 m/s", m2: "1,0 kg", v2: "0 m/s" }))}>Ens masser, elastisk</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "1d", kind: "uelastisk", m1: "10 g", v1: "400 m/s", m2: "2,0 kg", v2: "0 m/s" }))}>Kugle i klods</button>
        </> : (
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "2d", m1: "1200 kg", v1: "15 m/s", a1: "0", m2: "1600 kg", v2: "12 m/s", a2: "90" }))}>Bilsammenstød i et kryds</button>
        )}
      </div>
      <div className="sim-cols">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Legemerne">
            <div className="sim-row">
              <QField label="Masse 1" sym="m_1" unit="kg" value={s.m1} onChange={set("m1")} />
              <QField label={s.mode === "1d" ? "Hastighed 1 (+ til højre)" : "Fart 1"} sym="v_1" unit="m/s" value={s.v1} onChange={set("v1")} />
              {s.mode === "2d" ? <label className="sim-field"><span className="sim-field-label">Retning 1 (° fra +x)</span>
                <input className="cyc-in" aria-label="Retning 1 i grader" value={s.a1} onChange={(e) => set("a1")(e.target.value)} /></label> : null}
            </div>
            <div className="sim-row" style={{ marginTop: 8 }}>
              <QField label="Masse 2" sym="m_2" unit="kg" value={s.m2} onChange={set("m2")} />
              <QField label={s.mode === "1d" ? "Hastighed 2 (+ til højre)" : "Fart 2"} sym="v_2" unit="m/s" value={s.v2} onChange={set("v2")} />
              {s.mode === "2d" ? <label className="sim-field"><span className="sim-field-label">Retning 2 (° fra +x)</span>
                <input className="cyc-in" aria-label="Retning 2 i grader" value={s.a2} onChange={(e) => set("a2")(e.target.value)} /></label> : null}
            </div>
            {s.mode === "1d" ? (
              <div className="sim-row" style={{ marginTop: 8 }}>
                <label className="sim-field"><span className="sim-field-label">Stødet er</span>
                  <select className="sim-select" value={s.kind} onChange={(e) => setS((o) => ({ ...o, kind: e.target.value as Kind }))}>
                    <option value="elastisk">elastisk (energien bevaret)</option>
                    <option value="uelastisk">fuldstændig uelastisk (hænger sammen)</option>
                    <option value="e">delvist elastisk (stødkoefficient e)</option>
                  </select></label>
                {s.kind === "e" ? <label className="sim-field"><span className="sim-field-label">Stødkoefficient e (0–1)</span>
                  <input className="cyc-in" aria-label="Stødkoefficient" value={s.e} onChange={(e) => set("e")(e.target.value)} /></label> : null}
              </div>
            ) : null}
            {s.mode === "1d" && s.kind === "e" && !(eNum >= 0 && eNum <= 1) ? <p className="sim-msg sim-msg--bad">e skal være et tal mellem 0 og 1.</p> : null}
          </Panel>
          {ok && s.mode === "1d" ? <OneD m1={m1!} v1={v1!} m2={m2!} v2={v2!} e={eNum} /> : null}
          {ok && s.mode === "2d" ? <TwoD m1={m1!} v1={v1!} m2={m2!} v2={v2!} a1={Number(s.a1.replace(",", "."))} a2={Number(s.a2.replace(",", "."))} /> : null}
        </div>
        <div>
          {ok && s.mode === "1d" ? <OneDPicture m1={m1!} v1={v1!} m2={m2!} v2={v2!} e={eNum} /> : null}
          {ok && s.mode === "2d" ? <TwoDPicture m1={m1!} v1={v1!} m2={m2!} v2={v2!} a1={Number(s.a1.replace(",", "."))} a2={Number(s.a2.replace(",", "."))} /> : null}
        </div>
      </div>
    </div>
  );
}

/** Velocities after a 1D collision with coefficient of restitution e (1 elastic, 0 sticking). */
export function after1d(m1: number, v1: number, m2: number, v2: number, e: number) {
  const P = m1 * v1 + m2 * v2, M = m1 + m2;
  return { u1: (P - m2 * e * (v1 - v2)) / M, u2: (P + m1 * e * (v1 - v2)) / M };
}

function OneD({ m1, v1, m2, v2, e }: { m1: number; v1: number; m2: number; v2: number; e: number }) {
  const { u1, u2 } = after1d(m1, v1, m2, v2, e);
  const K = (m: number, v: number) => 0.5 * m * v * v;
  const Ki = K(m1, v1) + K(m2, v2), Kf = K(m1, u1) + K(m2, u2);
  const approaching = v1 > v2;
  return (
    <Panel title="Resultat">
      {!approaching ? <p className="sim-msg">Legeme 1 indhenter ikke legeme 2 (v₁ ≤ v₂) – der sker intet stød. Tallene nedenfor gælder, hvis de alligevel støder.</p> : null}
      <table className="sim-table">
        <thead><tr><th /><th>Før</th><th>Efter</th></tr></thead>
        <tbody>
          <tr><td>v₁</td><td>{fmt(v1)} m/s</td><td>{fmt(u1)} m/s</td></tr>
          <tr><td>v₂</td><td>{fmt(v2)} m/s</td><td>{fmt(u2)} m/s</td></tr>
          <tr><td>p₁ + p₂</td><td>{fmt(m1 * v1 + m2 * v2)} kg·m/s</td><td>{fmt(m1 * u1 + m2 * u2)} kg·m/s</td></tr>
          <tr><td>K₁ + K₂</td><td>{fmt(Ki)} J</td><td>{fmt(Kf)} J</td></tr>
        </tbody>
      </table>
      <dl className="sim-kv" style={{ marginTop: 8 }}>
        <dt>Tabt kinetisk energi</dt><dd>{fmt(Ki - Kf)} J ({Ki ? fmt(((Ki - Kf) / Ki) * 100, 3) : "0"} % af K før)</dd>
        <dt>K efter / K før</dt><dd>{Ki ? fmt(Kf / Ki) : "–"}</dd>
        <dt>Massemidtpunktets hastighed</dt><dd>{fmt((m1 * v1 + m2 * v2) / (m1 + m2))} m/s (den samme før og efter)</dd>
        <dt>Stødkoefficient e = −(v₂′ − v₁′)/(v₂ − v₁)</dt><dd>{fmt(e, 3)}</dd>
      </dl>
    </Panel>
  );
}

function OneDPicture({ m1, v1, m2, v2, e }: { m1: number; v1: number; m2: number; v2: number; e: number }) {
  const { u1, u2 } = after1d(m1, v1, m2, v2, e);
  const W = 520, H = 250;
  const vmax = Math.max(Math.abs(v1), Math.abs(v2), Math.abs(u1), Math.abs(u2), 1e-9);
  const size = (m: number) => 22 + 26 * Math.cbrt(m / Math.max(m1, m2));
  const row = (y: number, label: string, a: number, b: number) => {
    const s1 = size(m1), s2 = size(m2), x1 = W / 2 - 8 - s1, x2 = W / 2 + 8;
    const arrow = (x: number, v: number) => {
      const len = (v / vmax) * 110;
      return Math.abs(len) < 2 ? <text x={x} y={y - 6} className="col-v" textAnchor="middle">0</text>
        : <><line x1={x} y1={y - 8} x2={x + len} y2={y - 8} className="col-arrow" markerEnd="url(#colarrow)" />
          <text x={x + len / 2} y={y - 14} className="col-v" textAnchor="middle">{fmt(v, 3)} m/s</text></>;
    };
    return (
      <g>
        <text x={8} y={y + 24} className="col-label">{label}</text>
        <line x1={20} x2={W - 20} y1={y + 32} y2={y + 32} className="col-ground" />
        <rect x={x1} y={y + 32 - s1} width={s1} height={s1} className="col-b1" />
        <rect x={x2} y={y + 32 - s2} width={s2} height={s2} className="col-b2" />
        <text x={x1 + s1 / 2} y={y + 28} className="col-m" textAnchor="middle">1</text>
        <text x={x2 + s2 / 2} y={y + 28} className="col-m" textAnchor="middle">2</text>
        {arrow(x1 + s1 / 2, a)}{arrow(x2 + s2 / 2, b)}
      </g>
    );
  };
  return (
    <Panel title="Før og efter">
      <svg className="sim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Stød før og efter">
        <ArrowDefs id="colarrow" color="#e0bb65" />
        {row(40, "Før", v1, v2)}
        {row(160, "Efter", u1, u2)}
      </svg>
    </Panel>
  );
}

function sum2d(m1: number, v1: number, a1: number, m2: number, v2: number, a2: number) {
  const r = Math.PI / 180;
  const px = m1 * v1 * Math.cos(a1 * r) + m2 * v2 * Math.cos(a2 * r);
  const py = m1 * v1 * Math.sin(a1 * r) + m2 * v2 * Math.sin(a2 * r);
  return { px, py, p: Math.hypot(px, py), ang: (Math.atan2(py, px) * 180) / Math.PI };
}

function TwoD({ m1, v1, m2, v2, a1, a2 }: { m1: number; v1: number; m2: number; v2: number; a1: number; a2: number }) {
  if (!Number.isFinite(a1) || !Number.isFinite(a2)) return <p className="sim-msg sim-msg--bad">Skriv retningerne i grader, fx 0 og 90.</p>;
  const { px, py, p, ang } = sum2d(m1, v1, a1, m2, v2, a2);
  const M = m1 + m2, v = p / M;
  const Ki = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2, Kf = 0.5 * M * v * v;
  return (
    <Panel title="Resultat">
      <dl className="sim-kv">
        <dt>Samlet impuls (x, y)</dt><dd>{fmt(px)}, {fmt(py)} kg·m/s</dd>
        <dt>Fælles fart efter</dt><dd>{fmt(v)} m/s</dd>
        <dt>Retning efter</dt><dd>{fmt(ang, 3)}° fra +x</dd>
        <dt>K før / efter</dt><dd>{fmt(Ki)} J / {fmt(Kf)} J</dd>
        <dt>Tabt kinetisk energi</dt><dd>{fmt(Ki - Kf)} J ({Ki ? fmt(((Ki - Kf) / Ki) * 100, 3) : "0"} %)</dd>
      </dl>
      <p className="sim-hint">Impulsbevarelse for hver akse: m₁v₁ₓ + m₂v₂ₓ = (m₁ + m₂)vₓ og det samme for y.</p>
    </Panel>
  );
}

function TwoDPicture({ m1, v1, m2, v2, a1, a2 }: { m1: number; v1: number; m2: number; v2: number; a1: number; a2: number }) {
  if (!Number.isFinite(a1) || !Number.isFinite(a2)) return null;
  const r = Math.PI / 180;
  const p1 = { x: m1 * v1 * Math.cos(a1 * r), y: m1 * v1 * Math.sin(a1 * r) };
  const p2 = { x: m2 * v2 * Math.cos(a2 * r), y: m2 * v2 * Math.sin(a2 * r) };
  const pts = [{ x: 0, y: 0 }, p1, { x: p1.x + p2.x, y: p1.y + p2.y }];
  const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
  const W = 420, H = 340, pad = 40;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-9);
  const sc = Math.min((W - 2 * pad), (H - 2 * pad)) / span;
  const X = (x: number) => pad + (x - Math.min(...xs)) * sc, Y = (y: number) => H - pad - (y - Math.min(...ys)) * sc;
  return (
    <Panel title="Impulserne lagt sammen">
      <svg className="sim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Impulsvektorer">
        <ArrowDefs id="p1arrow" color="#56a8f5" /><ArrowDefs id="p2arrow" color="#e06c75" /><ArrowDefs id="ptarrow" color="#e0bb65" />
        <line x1={X(0)} y1={Y(0)} x2={X(p1.x)} y2={Y(p1.y)} className="col-p1" markerEnd="url(#p1arrow)" />
        <line x1={X(p1.x)} y1={Y(p1.y)} x2={X(p1.x + p2.x)} y2={Y(p1.y + p2.y)} className="col-p2" markerEnd="url(#p2arrow)" />
        <line x1={X(0)} y1={Y(0)} x2={X(p1.x + p2.x)} y2={Y(p1.y + p2.y)} className="col-pt" markerEnd="url(#ptarrow)" />
        <text x={(X(0) + X(p1.x)) / 2} y={(Y(0) + Y(p1.y)) / 2 - 8} className="col-v">p₁</text>
        <text x={(X(p1.x) + X(p1.x + p2.x)) / 2 + 8} y={(Y(p1.y) + Y(p1.y + p2.y)) / 2} className="col-v">p₂</text>
        <text x={(X(0) + X(p1.x + p2.x)) / 2 - 12} y={(Y(0) + Y(p1.y + p2.y)) / 2 - 6} className="col-v" textAnchor="end">p efter</text>
      </svg>
    </Panel>
  );
}
