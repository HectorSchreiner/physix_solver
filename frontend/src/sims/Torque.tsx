import { ArrowDefs, NumIn, Panel, QField, fmt, usePersisted, useSI } from "./kit";

/*
 * Kraftmoment og impulsmoment:
 * 1) Arbitrary 2D forces around a pivot: torque tau = x*Fy - y*Fx (+ CCW), net torque, angular
 *    acceleration alpha = sum(tau)/I, pivot reaction force, and balancing force/arm.
 * 2) Angular momentum conservation: two coaxial rotating bodies coupling (dropped disc), or a
 *    particle colliding with a pivoted rigid body (sticking).
 */

const RAD = Math.PI / 180;

type ForceItem = { label: string; x: number; y: number; F: number; deg: number };
type State = {
  mode: "torque" | "angmom";
  I: string;
  forces: ForceItem[];
  // angular momentum
  amKind: "coaxial" | "impact";
  I1: string; w1: string; I2: string; w2: string;
  m: string; v: string; r: string; I0: string; w0: string;
};

const INITIAL: State = {
  mode: "torque",
  I: "2,0 kg*m^2",
  forces: [
    { label: "F₁", x: -1.5, y: 0, F: 20, deg: -90 },
    { label: "F₂", x: 1.0, y: 0, F: 30, deg: -90 },
  ],
  amKind: "coaxial",
  I1: "0,50 kg*m^2", w1: "10 rad/s", I2: "0,50 kg*m^2", w2: "0 rad/s",
  m: "0,20 kg", v: "5,0 m/s", r: "0,80 m", I0: "0,40 kg*m^2", w0: "0 rad/s",
};

export function evalTorques(forces: ForceItem[]) {
  const rows = forces.map((f) => {
    const rad = f.deg * RAD;
    const fx = f.F * Math.cos(rad);
    const fy = f.F * Math.sin(rad);
    const tau = f.x * fy - f.y * fx; // + is counter-clockwise (mod uret)
    const r = Math.hypot(f.x, f.y);
    const arm = f.F > 1e-12 ? Math.abs(tau) / f.F : 0;
    return { ...f, fx, fy, tau, r, arm };
  });
  const sumTau = rows.reduce((a, b) => a + b.tau, 0);
  const sumFx = rows.reduce((a, b) => a + b.fx, 0);
  const sumFy = rows.reduce((a, b) => a + b.fy, 0);
  return { rows, sumTau, sumFx, sumFy };
}

export function TorqueTool() {
  const [s, setS] = usePersisted<State>("torque", INITIAL);
  const set = (k: keyof State) => (x: string) => setS((o) => ({ ...o, [k]: x }));

  return (
    <div className="sim">
      <div className="sim-row">
        <div className="sim-tabs" role="group" aria-label="Tilstand">
          <button type="button" className={s.mode === "torque" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "torque" }))}>Kraftmoment og ligevægt</button>
          <button type="button" className={s.mode === "angmom" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "angmom" }))}>Impulsmomentbevarelse</button>
        </div>
        {s.mode === "torque" ? <>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "torque", I: "2,0 kg*m^2", forces: [{ label: "F₁", x: -1.5, y: 0, F: 20, deg: -90 }, { label: "F₂", x: 1.0, y: 0, F: 30, deg: -90 }] }))}>Vippe i ligevægt</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "torque", I: "1,0 kg*m^2", forces: [{ label: "F₁", x: 0, y: 1, F: 10, deg: 135 }, { label: "F₂", x: 0, y: -1, F: 10, deg: -45 }] }))}>Kraftpar på skive (45°)</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "torque", I: "4,0 kg*m^2", forces: [{ label: "Tyngde", x: 1.0, y: 0, F: 49.1, deg: -90 }, { label: "Snor", x: 2.0, y: 0, F: 35, deg: 150 }] }))}>Stang med skrå snor</button>
        </> : <>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "angmom", amKind: "coaxial", I1: "0,50 kg*m^2", w1: "10 rad/s", I2: "0,50 kg*m^2", w2: "0 rad/s" }))}>Skive på roterende skive</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "angmom", amKind: "impact", m: "0,20 kg", v: "5,0 m/s", r: "0,80 m", I0: "0,40 kg*m^2", w0: "0 rad/s" }))}>Kugle rammer stang</button>
        </>}
      </div>
      {s.mode === "torque" ? <TorqueView s={s} set={set} setS={setS} /> : <AngMomView s={s} set={set} setS={setS} />}
    </div>
  );
}

function TorqueView({ s, set, setS }: { s: State; set: (k: keyof State) => (x: string) => void; setS: (f: (o: State) => State) => void }) {
  const I = useSI(s.I, "kg*m^2").value;
  const { rows, sumTau, sumFx, sumFy } = evalTorques(s.forces);
  const alpha = I && I > 0 ? sumTau / I : null;
  const upd = (i: number, patch: Partial<ForceItem>) =>
    setS((o) => ({ ...o, forces: o.forces.map((f, j) => (j === i ? { ...f, ...patch } : f)) }));
  const add = () => setS((o) => ({
    ...o,
    forces: [...o.forces, { label: `F${o.forces.length + 1}`, x: 1, y: 0, F: 10, deg: -90 }],
  }));

  return (
    <div className="sim-cols">
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Panel title="Kræfter omkring drejepunktet (0, 0)">
          <p className="sim-hint" style={{ marginTop: 0, marginBottom: 8 }}>
            Retning i grader fra +x: 0° = højre, 90° = op, −90° = ned, 180° = venstre. Positivt kraftmoment er mod uret.
          </p>
          <table className="sim-table">
            <thead><tr><th>Kraft</th><th>x (m)</th><th>y (m)</th><th>F (N)</th><th>Retning (°)</th><th>τ (N·m)</th><th /></tr></thead>
            <tbody>
              {rows.map((f, i) => (
                <tr key={i}>
                  <td>{f.label}</td>
                  <td><NumIn value={f.x} onChange={(x) => upd(i, { x })} label={`x for ${f.label}`} width={6} /></td>
                  <td><NumIn value={f.y} onChange={(y) => upd(i, { y })} label={`y for ${f.label}`} width={6} /></td>
                  <td><NumIn value={f.F} onChange={(F) => upd(i, { F })} label={`Størrelse af ${f.label}`} width={6} /></td>
                  <td><NumIn value={f.deg} onChange={(deg) => upd(i, { deg })} label={`Retning af ${f.label}`} width={6} /></td>
                  <td className={Math.abs(f.tau) < 1e-9 ? "" : f.tau > 0 ? "sim-pos" : "sim-neg"}>{fmt(f.tau, 4)}</td>
                  <td>{s.forces.length > 1 ? <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, forces: o.forces.filter((_, j) => j !== i) }))}>×</button> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="sim-row" style={{ marginTop: 10 }}>
            <button type="button" className="btn btn--small" onClick={add}>+ Tilføj kraft</button>
            <QField label="Inertimoment (valgfri)" sym="I" unit="kg·m²" value={s.I} onChange={set("I")} />
          </div>
        </Panel>

        <Panel title="Resultat">
          <dl className="sim-kv">
            <dt>Samlet kraftmoment Στ (+ mod uret)</dt>
            <dd><strong>{fmt(sumTau)} N·m</strong> ({Math.abs(sumTau) < 1e-6 ? "ligevægt" : sumTau > 0 ? "drejer mod uret" : "drejer med uret"})</dd>
            {alpha !== null ? <><dt>Vinkelacceleration α = Στ / I</dt><dd><strong>{fmt(alpha)} rad/s²</strong></dd></> : null}
            <dt>Sum af ydre kræfter</dt><dd>ΣF_x = {fmt(sumFx)} N · ΣF_y = {fmt(sumFy)} N</dd>
            <dt>Reaktionskraft i drejepunktet (for ΣF = 0)</dt>
            <dd>R_x = {fmt(-sumFx)} N · R_y = {fmt(-sumFy)} N (|R| = {fmt(Math.hypot(sumFx, sumFy))} N)</dd>
          </dl>
        </Panel>
      </div>

      <div>
        <TorqueDiagram rows={rows} sumTau={sumTau} />
      </div>
    </div>
  );
}

function TorqueDiagram({ rows, sumTau }: { rows: ReturnType<typeof evalTorques>["rows"]; sumTau: number }) {
  const W = 460, H = 320, cx = W / 2, cy = H / 2;
  const rMax = Math.max(1, ...rows.map((r) => Math.max(Math.abs(r.x), Math.abs(r.y))));
  const fMax = Math.max(1e-6, ...rows.map((r) => Math.abs(r.F)));
  const scale = 105 / rMax;
  const px = (x: number) => cx + x * scale;
  const py = (y: number) => cy - y * scale;

  return (
    <Panel title="Skitse af kræfter og arme">
      <svg className="sim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Kraftmoment omkring drejepunkt">
        <ArrowDefs id="tq-pos" color="#6aab73" />
        <ArrowDefs id="tq-neg" color="#e06c75" />
        <ArrowDefs id="tq-zero" color="#9aa0a8" />
        {/* Axes */}
        <line x1={20} y1={cy} x2={W - 20} y2={cy} stroke="#2f3136" strokeWidth={1} />
        <line x1={cx} y1={20} x2={cx} y2={H - 20} stroke="#2f3136" strokeWidth={1} />
        {/* Pivot */}
        <polygon points={`${cx},${cy} ${cx - 8},${cy + 14} ${cx + 8},${cy + 14}`} fill="#e0bb65" />
        <circle cx={cx} cy={cy} r={4} fill="#dfe3ea" />

        {rows.map((f, i) => {
          const x0 = px(f.x), y0 = py(f.y);
          const len = (Math.abs(f.F) / fMax) * 68;
          const rad = f.deg * RAD;
          const dx = Math.sign(f.F) * len * Math.cos(rad);
          const dy = -Math.sign(f.F) * len * Math.sin(rad);
          const col = Math.abs(f.tau) < 1e-9 ? "#9aa0a8" : f.tau > 0 ? "#6aab73" : "#e06c75";
          const mid = Math.abs(f.tau) < 1e-9 ? "tq-zero" : f.tau > 0 ? "tq-pos" : "tq-neg";
          return (
            <g key={i}>
              <line x1={cx} y1={cy} x2={x0} y2={y0} stroke="#61afef" strokeWidth={2} strokeDasharray="4 2" />
              <circle cx={x0} cy={y0} r={3.5} fill="#61afef" />
              {len >= 4 ? (
                <line x1={x0} y1={y0} x2={x0 + dx} y2={y0 + dy} stroke={col} strokeWidth={2.4} markerEnd={`url(#${mid})`} />
              ) : null}
              <text x={x0 + dx * 1.18} y={y0 + dy * 1.18 + 4} fill={col} fontSize={11} fontWeight={600} textAnchor="middle">{f.label}</text>
            </g>
          );
        })}
        <text x={14} y={22} fill="#9aa0a8" fontSize={12}>
          Grøn: τ &gt; 0 (mod uret) · Rød: τ &lt; 0 (med uret) · Στ = {fmt(sumTau, 3)} N·m
        </text>
      </svg>
    </Panel>
  );
}

function AngMomView({ s, set, setS }: { s: State; set: (k: keyof State) => (x: string) => void; setS: (f: (o: State) => State) => void }) {
  const I1 = useSI(s.I1, "kg*m^2").value, w1 = useSI(s.w1, "rad/s").value;
  const I2 = useSI(s.I2, "kg*m^2").value, w2 = useSI(s.w2, "rad/s").value;
  const m = useSI(s.m, "kg").value, v = useSI(s.v, "m/s").value;
  const r = useSI(s.r, "m").value, I0 = useSI(s.I0, "kg*m^2").value, w0 = useSI(s.w0, "rad/s").value;

  const coaxialOk = s.amKind === "coaxial" && !!I1 && I1 > 0 && I2 !== undefined && I2 >= 0 && w1 !== undefined && w2 !== undefined && I1 + I2 > 0;
  const impactOk = s.amKind === "impact" && !!m && m > 0 && v !== undefined && r !== undefined && I0 !== undefined && I0 >= 0 && w0 !== undefined && I0 + m * r * r > 0;

  let L = 0, If = 0, wf = 0, Ki = 0, Kf = 0;
  if (coaxialOk) {
    L = I1! * w1! + I2! * w2!;
    If = I1! + I2!;
    wf = L / If;
    Ki = 0.5 * I1! * w1! * w1! + 0.5 * I2! * w2! * w2!;
    Kf = 0.5 * If * wf * wf;
  } else if (impactOk) {
    L = m! * v! * r! + I0! * w0!;
    If = I0! + m! * r! * r!;
    wf = L / If;
    Ki = 0.5 * m! * v! * v! + 0.5 * I0! * w0! * w0!;
    Kf = 0.5 * If * wf * wf;
  }

  return (
    <div className="sim-cols">
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Panel title="Impulsmomentbevarelse (L før = L efter)">
          <div className="sim-row" style={{ marginBottom: 10 }}>
            <label className="sim-field"><span className="sim-field-label">Type</span>
              <select className="sim-select" aria-label="Type rotationsstød" value={s.amKind} onChange={(e) => setS((o) => ({ ...o, amKind: e.target.value as "coaxial" | "impact" }))}>
                <option value="coaxial">To roterende legemer kobles sammen (fx to skiver)</option>
                <option value="impact">Partikel rammer og hænger fast på roterende legeme</option>
              </select></label>
          </div>
          {s.amKind === "coaxial" ? (
            <>
              <div className="sim-row">
                <QField label="Inertimoment 1" sym="I_1" unit="kg·m²" value={s.I1} onChange={set("I1")} />
                <QField label="Vinkelhastighed 1" sym="\omega_1" unit="rad/s" value={s.w1} onChange={set("w1")} />
              </div>
              <div className="sim-row" style={{ marginTop: 8 }}>
                <QField label="Inertimoment 2" sym="I_2" unit="kg·m²" value={s.I2} onChange={set("I2")} />
                <QField label="Vinkelhastighed 2" sym="\omega_2" unit="rad/s" value={s.w2} onChange={set("w2")} />
              </div>
            </>
          ) : (
            <>
              <div className="sim-row">
                <QField label="Partikelmasse" sym="m" unit="kg" value={s.m} onChange={set("m")} />
                <QField label="Fart (vinkelret på armen)" sym="v" unit="m/s" value={s.v} onChange={set("v")} />
                <QField label="Arm til aksen" sym="r" unit="m" value={s.r} onChange={set("r")} />
              </div>
              <div className="sim-row" style={{ marginTop: 8 }}>
                <QField label="Legemets inertimoment" sym="I_0" unit="kg·m²" value={s.I0} onChange={set("I0")} />
                <QField label="Start-vinkelhastighed" sym="\omega_0" unit="rad/s" value={s.w0} onChange={set("w0")} />
              </div>
            </>
          )}
        </Panel>
      </div>

      <div>
        {coaxialOk || impactOk ? (
          <Panel title="Resultat">
            <dl className="sim-kv">
              <dt>Bevaret impulsmoment L</dt><dd>{fmt(L)} kg·m²/s</dd>
              <dt>Samlet inertimoment efter I_efter</dt><dd>{fmt(If)} kg·m²</dd>
              <dt>Fælles vinkelhastighed ω_efter = L / I_efter</dt><dd><strong>{fmt(wf)} rad/s</strong> ({fmt(wf / (2 * Math.PI), 4)} omdr./s)</dd>
              <dt>Kinetisk energi før K_før</dt><dd>{fmt(Ki)} J</dd>
              <dt>Kinetisk energi efter K_efter</dt><dd>{fmt(Kf)} J</dd>
              <dt>Energitab ΔK = K_før − K_efter</dt><dd>{fmt(Ki - Kf)} J ({Ki > 1e-12 ? `${fmt(((Ki - Kf) / Ki) * 100, 3)} %` : "0 %"})</dd>
            </dl>
          </Panel>
        ) : <p className="sim-msg">Udfyld alle felter med gyldige tal.</p>}
      </div>
    </div>
  );
}
