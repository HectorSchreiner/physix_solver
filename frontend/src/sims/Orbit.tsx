import { useRef, useState } from "react";
import { ArrowDefs, Panel, QField, fmt, svgPoint, usePersisted, useSI } from "./kit";

/*
 * Banetegner: an elliptical orbit from its closest and farthest distance (central body in a focus). Drag the
 * point along the orbit: distance r(θ) = a(1 − e²)/(1 + e cos θ), speed from vis-viva v² = GM(2/r − 1/a),
 * the velocity's direction, energy and angular momentum (constant). Circle: r_p = r_a.
 */

const G = 6.674e-11;
const BODIES: Record<string, { label: string; M: string }> = {
  earth: { label: "Jorden", M: "5.97e24 kg" }, sun: { label: "Solen", M: "1.99e30 kg" },
  moon: { label: "Månen", M: "7.35e22 kg" }, mars: { label: "Mars", M: "6.42e23 kg" }, custom: { label: "Andet", M: "" },
};
type State = { body: string; M: string; rp: string; ra: string; m: string; theta: number };
const INITIAL: State = { body: "earth", M: BODIES.earth.M, rp: "7000 km", ra: "20000 km", m: "1000 kg", theta: 60 };

export function OrbitTool() {
  const [s, setS] = usePersisted<State>("orbit", INITIAL);
  const [drag, setDrag] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const M = useSI(s.M, "kg").value, rp = useSI(s.rp, "m").value, ra = useSI(s.ra, "m").value, m = useSI(s.m, "kg").value;
  const valid = M && rp && ra && ra >= rp;
  const a = valid ? (rp + ra) / 2 : 0, e = valid ? (ra - rp) / (ra + rp) : 0, p = a * (1 - e * e);
  const GM = (M ?? 0) * G;
  const th = (s.theta * Math.PI) / 180;
  const r = valid ? p / (1 + e * Math.cos(th)) : 0;
  const v = valid ? Math.sqrt(GM * (2 / r - 1 / a)) : 0;
  const T = valid ? 2 * Math.PI * Math.sqrt(a ** 3 / GM) : 0;
  const L = valid ? Math.sqrt(GM * p) : 0; // per kg
  const Ekg = valid ? -GM / (2 * a) : 0;
  const gamma = Math.atan2(e * Math.sin(th), 1 + e * Math.cos(th)); // flight-path angle above the local horizontal

  // drawing: focus at origin, perihelion to the right
  const Wd = 560, Hd = 380;
  const scale = valid ? Math.min((Wd - 60) / (2 * a), (Hd - 60) / (2 * a * Math.sqrt(1 - e * e))) : 1;
  const cx = Wd / 2 + (valid ? a * e * scale : 0), cy = Hd / 2; // focus position on screen (ellipse centre at Wd/2)
  const P = (t: number) => { const rr = p / (1 + e * Math.cos(t)); return { x: cx + rr * Math.cos(t) * scale, y: cy - rr * Math.sin(t) * scale }; };
  const path = valid ? Array.from({ length: 181 }, (_, i) => P((i / 180) * 2 * Math.PI)).map((q, i) => `${i ? "L" : "M"}${q.x.toFixed(1)},${q.y.toFixed(1)}`).join("") : "";
  const sat = P(th);
  // velocity direction on screen: radial unit (cos th, sin th) and tangential (−sin th, cos th); angle γ above tangential
  const dir = { x: -Math.sin(th) * Math.cos(gamma) + Math.cos(th) * Math.sin(gamma), y: Math.cos(th) * Math.cos(gamma) + Math.sin(th) * Math.sin(gamma) };
  const onMove = (e2: React.MouseEvent<SVGSVGElement>) => {
    if (!drag) return;
    const q = svgPoint(svg.current, e2);
    const ang = Math.atan2(-(q.y - cy), q.x - cx);
    setS((o) => ({ ...o, theta: Math.round(((ang * 180) / Math.PI + 360) % 360) }));
  };

  return (
    <div className="sim">
      <p className="sim-lead">Træk satellitten rundt i banen. Vinklen θ måles fra perihelium (nærmeste punkt), og banen gennemløbes mod uret.</p>
      <div className="sim-cols">
        <Panel title="Banen">
          <svg ref={svg} className="sim-svg" viewBox={`0 0 ${Wd} ${Hd}`} onMouseMove={onMove} onMouseUp={() => setDrag(false)} onMouseLeave={() => setDrag(false)} role="img" aria-label="Bane">
            <ArrowDefs id="oarrow" color="#e0bb65" />
            {valid ? <>
              <path d={path} className="orb-path" />
              <circle cx={cx} cy={cy} r={10} className="orb-body" />
              <line x1={cx} y1={cy} x2={sat.x} y2={sat.y} className="orb-r" />
              {(() => { const pp = P(0), aa = P(Math.PI); return <>
                <circle cx={pp.x} cy={pp.y} r={4} className="orb-mark" /><text x={pp.x + 8} y={pp.y + 4} className="orb-t">perihelium</text>
                <circle cx={aa.x} cy={aa.y} r={4} className="orb-mark" /><text x={aa.x - 8} y={aa.y + 4} className="orb-t" textAnchor="end">aphelium</text>
              </>; })()}
              <line x1={sat.x} y1={sat.y} x2={sat.x + 26 + 34 * (v / Math.sqrt(GM * (2 / rp! - 1 / a))) * dir.x} y2={sat.y - (26 + 34 * (v / Math.sqrt(GM * (2 / rp! - 1 / a)))) * dir.y}
                className="orb-v" markerEnd="url(#oarrow)" />
              <circle cx={sat.x} cy={sat.y} r={8} className="orb-sat" onMouseDown={() => setDrag(true)} />
            </> : null}
          </svg>
          <div className="sim-row" style={{ marginTop: 8 }}>
            <label className="sim-field"><span className="sim-field-label">Vinkel θ fra perihelium</span>
              <input type="range" min={0} max={359} value={s.theta} onChange={(ev) => setS((o) => ({ ...o, theta: Number(ev.target.value) }))} aria-label="Vinkel fra perihelium" />
            </label>
            <span className="sim-hint">θ = {s.theta}°</span>
          </div>
        </Panel>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Bane og centrallegeme">
            <div className="sim-row">
              <label className="sim-field"><span className="sim-field-label">Centrallegeme</span>
                <select className="sim-select" value={s.body} onChange={(ev) => { const k = ev.target.value; setS((o) => ({ ...o, body: k, ...(k !== "custom" ? { M: BODIES[k].M } : {}) })); }}>
                  {Object.entries(BODIES).map(([k, b]) => <option key={k} value={k}>{b.label}</option>)}
                </select></label>
              <QField label="Masse" sym="M" unit="kg" value={s.M} onChange={(x) => setS((o) => ({ ...o, M: x, body: "custom" }))} />
              <QField label="Mindste afstand" sym="r_p" unit="m" value={s.rp} onChange={(x) => setS((o) => ({ ...o, rp: x }))} />
              <QField label="Største afstand" sym="r_a" unit="m" value={s.ra} onChange={(x) => setS((o) => ({ ...o, ra: x }))} />
              <QField label="Satellittens masse" sym="m" unit="kg" value={s.m} onChange={(x) => setS((o) => ({ ...o, m: x }))} placeholder="evt." />
            </div>
            <p className="sim-hint">Afstande fra centrallegemets centrum. Cirkelbane: samme mindste og største afstand.</p>
            {M && rp && ra && ra < rp ? <p className="sim-msg sim-msg--bad">Største afstand skal være mindst lige så stor som mindste.</p> : null}
          </Panel>
          {valid ? (
            <Panel title="Resultat">
              <dl className="sim-kv">
                <dt>Halve storakse a</dt><dd>{fmt(a)} m</dd>
                <dt>Excentricitet e</dt><dd>{fmt(e)}</dd>
                <dt>Omløbstid T</dt><dd>{fmt(T)} s = {T > 3.156e7 ? `${fmt(T / 3.156e7, 3)} år` : T > 86400 * 2 ? `${fmt(T / 86400, 3)} døgn` : `${fmt(T / 3600, 3)} h`}</dd>
                <dt>Fart ved perihelium / aphelium</dt><dd>{fmt(Math.sqrt(GM * (2 / rp! - 1 / a)))} / {fmt(Math.sqrt(GM * (2 / ra! - 1 / a)))} m/s</dd>
                <dt>I punktet: afstand r</dt><dd>{fmt(r)} m</dd>
                <dt>I punktet: fart v</dt><dd>{fmt(v)} m/s</dd>
                <dt>Fartens vinkel med vandret*</dt><dd>{fmt((gamma * 180) / Math.PI, 3)}°</dd>
                <dt>Energi pr. kg (konstant)</dt><dd>{fmt(Ekg)} J/kg</dd>
                <dt>Impulsmoment pr. kg (konstant)</dt><dd>{fmt(L)} m²/s</dd>
                {m ? <><dt>Kinetisk / potentiel energi</dt><dd>{fmt(0.5 * m * v * v)} / {fmt((-GM * m) / r)} J</dd>
                  <dt>Samlet energi</dt><dd>{fmt(Ekg * m)} J</dd></> : null}
              </dl>
              <p className="sim-hint">*Vinklen mellem farten og vinkelret på r. Fart og afstand: r·v·cos(vinklen) er konstant (impulsmomentet).</p>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
