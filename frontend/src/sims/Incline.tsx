import { ArrowDefs, Panel, QField, fmt, usePersisted, useSI } from "./kit";

/*
 * Skråplan og friktion: free-body diagram and dynamics for a block on a horizontal or inclined plane
 * (with static/kinetic friction and an external force along the plane, horizontal, or at any angle),
 * plus two stacked blocks with friction between them and against the floor. DTU convention: g = 9.82 m/s².
 */

const G = 9.82;
const RAD = Math.PI / 180;

type ForceDir = "langs" | "vandret" | "vinkel";
type State = {
  mode: "single" | "stack";
  // single block
  m: string; theta: string; mus: string; muk: string;
  F: string; fdir: ForceDir; phi: string; v0: string;
  // stacked blocks (m1 on top of m2)
  m1: string; m2: string;
  mus12: string; muk12: string;
  mus2: string; muk2: string;
  Fstack: string; pullOn: "top" | "bottom";
};

const INITIAL: State = {
  mode: "single",
  m: "2,0 kg", theta: "30", mus: "0,40", muk: "0,30",
  F: "0 N", fdir: "langs", phi: "0", v0: "0 m/s",
  m1: "1,0 kg", m2: "1,0 kg",
  mus12: "0,80", muk12: "0,50",
  mus2: "0", muk2: "0",
  Fstack: "10 N", pullOn: "bottom",
};

const num = (s: string) => {
  const n = Number(s.trim().replace(",", ".").replace(/−/g, "-"));
  return Number.isFinite(n) ? n : NaN;
};

export function solveSingle(m: number, thetaDeg: number, mus: number, muk: number, F: number, alphaDeg: number, v0: number) {
  const th = thetaDeg * RAD;
  const al = alphaDeg * RAD;
  const Fg = m * G;
  const Fgx = -Fg * Math.sin(th); // +x is up the slope (or right when theta = 0)
  const Fgy = -Fg * Math.cos(th);
  const Fx = F * Math.cos(al);
  const Fy = F * Math.sin(al);
  const FNraw = -Fgy - Fy;
  const liftoff = FNraw < -1e-9;
  const FN = Math.max(0, FNraw);
  const Fdriv = Fx + Fgx;
  const fsMax = mus * FN;
  const fk = muk * FN;

  let status: "hvile" | "op" | "ned" | "loefer";
  let f: number; // friction along +x
  let a: number;

  if (liftoff) {
    status = "loefer";
    f = 0;
    a = Fdriv / m;
  } else if (Math.abs(v0) > 1e-9) {
    const dir = Math.sign(v0);
    status = dir > 0 ? "op" : "ned";
    f = -dir * fk;
    a = (Fdriv + f) / m;
  } else if (Math.abs(Fdriv) <= fsMax + 1e-9) {
    status = "hvile";
    f = -Fdriv;
    a = 0;
  } else {
    const dir = Math.sign(Fdriv);
    status = dir > 0 ? "op" : "ned";
    f = -dir * fk;
    a = (Fdriv + f) / m;
  }

  // Threshold forces along current direction alpha (valid when denominator > 0)
  const denUp = Math.cos(al) + mus * Math.sin(al);
  const FstartUp = denUp > 1e-9 ? (Fg * (Math.sin(th) + mus * Math.cos(th))) / denUp : null;
  const denHold = Math.cos(al) - mus * Math.sin(al);
  const Fhold = denHold > 1e-9 ? Math.max(0, (Fg * (Math.sin(th) - mus * Math.cos(th))) / denHold) : null;
  const thetaCrit = Math.atan(mus) / RAD;

  // Stopping time/distance if initial velocity opposes acceleration
  const brakes = Math.abs(v0) > 1e-9 && v0 * a < -1e-9;
  const tStop = brakes ? -v0 / a : null;
  const sStop = brakes ? -(v0 * v0) / (2 * a) : null;

  return { Fg, Fgx, Fgy, Fx, Fy, FN, liftoff, Fdriv, fsMax, fk, f, a, status, FstartUp, Fhold, thetaCrit, tStop, sStop };
}

export function solveStack(m1: number, m2: number, mus12: number, muk12: number, mus2: number, muk2: number, F: number, pullOn: "top" | "bottom") {
  const FN1 = m1 * G;
  const FN2 = (m1 + m2) * G;
  const fs12 = mus12 * FN1, fk12 = muk12 * FN1;
  const fs2 = mus2 * FN2, fk2 = muk2 * FN2;
  const dir = F === 0 ? 1 : Math.sign(F);
  const Fmag = Math.abs(F);

  let status: "hvile" | "sammen" | "glider";
  let a1 = 0, a2 = 0, f12 = 0, f2 = 0; // f12 = friction on m1 from m2 (+x); f2 = friction on m2 from floor (+x)

  if (pullOn === "bottom") {
    if (Fmag <= fs2 + 1e-9) {
      status = "hvile";
      f2 = -F;
      f12 = 0;
    } else {
      const aTogether = (Fmag - fk2) / (m1 + m2);
      const reqF12 = m1 * aTogether;
      if (reqF12 <= fs12 + 1e-9) {
        status = "sammen";
        a1 = a2 = dir * aTogether;
        f12 = dir * reqF12;
        f2 = -dir * fk2;
      } else {
        status = "glider";
        f12 = dir * fk12;
        f2 = -dir * fk2;
        a1 = f12 / m1;
        a2 = (F - f12 + f2) / m2;
      }
    }
  } else {
    // Pull on top block (m1)
    if (Fmag <= fs12 + 1e-9 && Fmag <= fs2 + 1e-9) {
      status = "hvile";
      f12 = -F;
      f2 = -F;
    } else if (Fmag <= fs12 + 1e-9) {
      // Top does not slip relative to bottom, bottom overcomes floor friction
      const aTogether = (Fmag - fk2) / (m1 + m2);
      const reqF12 = m2 * aTogether + fk2;
      if (reqF12 <= fs12 + 1e-9) {
        status = "sammen";
        a1 = a2 = dir * aTogether;
        f12 = -dir * reqF12;
        f2 = -dir * fk2;
      } else {
        status = "glider";
        f12 = -dir * fk12;
        a1 = (F + f12) / m1;
        if (fk12 > fs2 + 1e-9) {
          f2 = -dir * fk2;
          a2 = (-f12 + f2) / m2;
        } else {
          f2 = f12; // static friction from floor holds m2 still
          a2 = 0;
        }
      }
    } else {
      // Fmag > fs12: check if moving together needs less than fs12
      const aTogether = Math.max(0, (Fmag - fk2) / (m1 + m2));
      const reqF12 = m2 * aTogether + fk2;
      if (Fmag > fs2 + 1e-9 && reqF12 <= fs12 + 1e-9) {
        status = "sammen";
        a1 = a2 = dir * aTogether;
        f12 = -dir * reqF12;
        f2 = -dir * fk2;
      } else {
        status = "glider";
        f12 = -dir * fk12;
        a1 = (F + f12) / m1;
        if (fk12 > fs2 + 1e-9) {
          f2 = -dir * fk2;
          a2 = (-f12 + f2) / m2;
        } else {
          f2 = f12;
          a2 = 0;
        }
      }
    }
  }

  // Max force before slipping between m1 and m2
  const FmaxTogether = pullOn === "bottom"
    ? (m1 + m2) * (fs12 / m1) + fk2
    : m2 > 0 ? (fs12 - fk2) * (m1 + m2) / m2 + fk2 : fs12;

  return { FN1, FN2, fs12, fk12, fs2, fk2, status, a1, a2, f12, f2, FmaxTogether: Math.max(0, FmaxTogether) };
}

export function InclineTool() {
  const [s, setS] = usePersisted<State>("incline", INITIAL);
  const set = (k: keyof State) => (x: string) => setS((o) => ({ ...o, [k]: x }));

  return (
    <div className="sim">
      <div className="sim-row">
        <div className="sim-tabs" role="group" aria-label="Opstilling">
          <button type="button" className={s.mode === "single" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "single" }))}>Klods på skråplan</button>
          <button type="button" className={s.mode === "stack" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "stack" }))}>To klodser oven på hinanden</button>
        </div>
        {s.mode === "single" ? <>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "single", m: "2,0 kg", theta: "30", mus: "0,40", muk: "0,30", F: "15 N", fdir: "vandret", phi: "0", v0: "0 m/s" }))}>Skråplan med vandret træk</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "single", m: "5,0 kg", theta: "0", mus: "0,50", muk: "0,35", F: "30 N", fdir: "langs", phi: "0", v0: "0 m/s" }))}>Vandret plan med friktion</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "single", m: "2,0 kg", theta: "25", mus: "0,30", muk: "0,20", F: "0 N", fdir: "langs", phi: "0", v0: "4,0 m/s" }))}>Glider op og bremser</button>
        </> : <>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "stack", m1: "1,0 kg", m2: "1,0 kg", mus12: "0,80", muk12: "0,50", mus2: "0", muk2: "0", Fstack: "10 N", pullOn: "bottom" }))}>Træk i nederste (glat gulv)</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "stack", m1: "2,0 kg", m2: "3,0 kg", mus12: "0,40", muk12: "0,30", mus2: "0,20", muk2: "0,15", Fstack: "25 N", pullOn: "top" }))}>Træk i øverste (ru gulv)</button>
        </>}
      </div>
      {s.mode === "single" ? <SingleView s={s} set={set} setS={setS} /> : <StackView s={s} set={set} setS={setS} />}
    </div>
  );
}

function SingleView({ s, set, setS }: { s: State; set: (k: keyof State) => (x: string) => void; setS: (f: (o: State) => State) => void }) {
  const m = useSI(s.m, "kg").value;
  const F = useSI(s.F, "N").value ?? 0;
  const v0 = useSI(s.v0, "m/s").value ?? 0;
  const th = num(s.theta), mus = num(s.mus), muk = num(s.muk), phi = num(s.phi);
  const alpha = s.fdir === "langs" ? 0 : s.fdir === "vandret" ? -th : phi;

  const badAngle = !(th >= 0 && th < 90);
  const badMu = !(mus >= 0 && muk >= 0);
  const badPhi = s.fdir === "vinkel" && !Number.isFinite(phi);
  const ok = !!m && m > 0 && !badAngle && !badMu && !badPhi;
  const r = ok ? solveSingle(m!, th, mus, muk, F, alpha, v0) : null;

  const statusText = r
    ? r.status === "loefer" ? "Klodsen løftes fra underlaget (F_N = 0)"
      : r.status === "hvile" ? "I hvile – statisk friktion holder klodsen"
      : r.status === "op" ? (th === 0 ? "Bevæger sig mod højre (+x)" : "Bevæger sig op ad skråplanet (+x)")
      : (th === 0 ? "Bevæger sig mod venstre (−x)" : "Bevæger sig ned ad skråplanet (−x)")
    : "";

  return (
    <div className="sim-cols">
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Panel title="Klods, plan og kraft">
          <div className="sim-row">
            <QField label="Masse" sym="m" unit="kg" value={s.m} onChange={set("m")} />
            <label className="sim-field"><span className="sim-field-label">Hældning θ (0–89)</span>
              <span className="sim-field-row"><input className="cyc-in" aria-label="Hældning i grader" value={s.theta} onChange={(e) => set("theta")(e.target.value)} /><span className="sim-unit">°</span></span></label>
            <label className="sim-field"><span className="sim-field-label">Statisk μₛ</span>
              <input className="cyc-in" aria-label="Statisk friktion" value={s.mus} onChange={(e) => set("mus")(e.target.value)} /></label>
            <label className="sim-field"><span className="sim-field-label">Kinetisk μₖ</span>
              <input className="cyc-in" aria-label="Kinetisk friktion" value={s.muk} onChange={(e) => set("muk")(e.target.value)} /></label>
          </div>
          <div className="sim-row" style={{ marginTop: 8 }}>
            <QField label="Ydre kraft (+ op/højre)" sym="F" unit="N" value={s.F} onChange={set("F")} />
            <label className="sim-field"><span className="sim-field-label">Retning af F</span>
              <select className="sim-select" aria-label="Retning af kraft" value={s.fdir} onChange={(e) => setS((o) => ({ ...o, fdir: e.target.value as ForceDir }))}>
                <option value="langs">langs planet (0°)</option>
                <option value="vandret">vandret (0° med vandret)</option>
                <option value="vinkel">vinkel φ over planet</option>
              </select></label>
            {s.fdir === "vinkel" ? (
              <label className="sim-field"><span className="sim-field-label">Vinkel φ</span>
                <span className="sim-field-row"><input className="cyc-in" aria-label="Kraftens vinkel" value={s.phi} onChange={(e) => set("phi")(e.target.value)} /><span className="sim-unit">°</span></span></label>
            ) : null}
            <QField label="Startfart (+ op/højre)" sym="v_0" unit="m/s" value={s.v0} onChange={set("v0")} />
          </div>
          {badAngle ? <p className="sim-msg sim-msg--bad" style={{ marginTop: 8 }}>Hældningen θ skal være mellem 0° og 89°.</p> : null}
          {badMu ? <p className="sim-msg sim-msg--bad" style={{ marginTop: 8 }}>Friktionskoefficienter skal være ≥ 0.</p> : null}
          {muk > mus && !badMu ? <p className="sim-msg" style={{ marginTop: 8 }}>Bemærk: normalt er μₖ ≤ μₛ.</p> : null}
        </Panel>

        {r ? (
          <Panel title="Kræfter og acceleration">
            <p className="sim-msg" style={{ marginBottom: 10 }}>{statusText}</p>
            <dl className="sim-kv">
              <dt>Acceleration a langs planet (+ op/højre)</dt><dd><strong>{fmt(r.a)} m/s²</strong></dd>
              <dt>Normalkraft F_N</dt><dd>{fmt(r.FN)} N</dd>
              <dt>Friktionskraft f (+ op/højre)</dt><dd>{fmt(r.f)} N (|f| = {fmt(Math.abs(r.f))} N)</dd>
              <dt>Maks. statisk friktion f_s,maks = μₛ F_N</dt><dd>{fmt(r.fsMax)} N</dd>
              <dt>Kinetisk friktion f_k = μₖ F_N</dt><dd>{fmt(r.fk)} N</dd>
              <dt>Tyngdekraft langs / vinkelret</dt><dd>F_g,x = {fmt(r.Fgx)} N · F_g,y = {fmt(r.Fgy)} N (mg = {fmt(r.Fg)} N)</dd>
              {Math.abs(F) > 1e-9 ? <><dt>Ydre kraft langs / vinkelret</dt><dd>F_x = {fmt(r.Fx)} N · F_y = {fmt(r.Fy)} N</dd></> : null}
              <dt>Kritisk hældning (F = 0): arctan(μₛ)</dt><dd>{fmt(r.thetaCrit, 3)}°</dd>
              {r.FstartUp !== null ? <><dt>Mindste F for at sætte i gang opad/højre</dt><dd>{fmt(r.FstartUp)} N</dd></> : null}
              {th > 0 && r.Fhold !== null ? <><dt>Mindste F for at holde klodsen i ro</dt><dd>{fmt(r.Fhold)} N</dd></> : null}
              {r.tStop !== null && r.sStop !== null ? (
                <><dt>Bremser til hvile</dt><dd>t = {fmt(r.tStop)} s · strækning = {fmt(r.sStop)} m</dd></>
              ) : null}
            </dl>
          </Panel>
        ) : null}
      </div>

      <div>
        {r ? <SingleDiagram th={th} alpha={alpha} F={F} r={r} /> : null}
      </div>
    </div>
  );
}

function SingleDiagram({ th, alpha, F, r }: { th: number; alpha: number; F: number; r: ReturnType<typeof solveSingle> }) {
  const W = 480, H = 320;
  const rad = th * RAD;
  const bx = 240, by = 185; // block center in SVG
  // Unit vectors in SVG coords (y points down!):
  // +x (up slope, right-up): (cos th, -sin th)
  // +y (normal out of slope): (-sin th, -cos th)
  const ux = Math.cos(rad), uy = -Math.sin(rad);
  const nx = -Math.sin(rad), ny = -Math.cos(rad);
  const fmax = Math.max(r.Fg, r.FN, Math.abs(r.f), Math.abs(F), 1e-6);
  const L = (v: number) => (v / fmax) * 90;

  const vec = (dx: number, dy: number, color: string, label: string, id: string) => {
    const len = Math.hypot(dx, dy);
    if (len < 4) return null;
    const tx = bx + dx + (dx / len) * 14;
    const ty = by + dy + (dy / len) * 14;
    return (
      <g>
        <line x1={bx} y1={by} x2={bx + dx} y2={by + dy} stroke={color} strokeWidth={2.4} markerEnd={`url(#${id})`} />
        <text x={tx} y={ty + 4} fill={color} fontSize={12} fontWeight={600} textAnchor="middle">{label}</text>
      </g>
    );
  };

  // Plane endpoints through point under block (distance 20 along -n)
  const px0 = bx - 20 * nx - 190 * ux, py0 = by - 20 * ny - 190 * uy;
  const px1 = bx - 20 * nx + 190 * ux, py1 = by - 20 * ny + 190 * uy;
  const baseY = Math.max(py0, py1);

  return (
    <Panel title="Frit-legeme-diagram">
      <svg className="sim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Frit-legeme-diagram på skråplan">
        <ArrowDefs id="inc-g" color="#e06c75" />
        <ArrowDefs id="inc-n" color="#61afef" />
        <ArrowDefs id="inc-f" color="#e0bb65" />
        <ArrowDefs id="inc-ext" color="#6aab73" />
        {/* Inclined wedge / ground */}
        {th > 0.1 ? (
          <polygon points={`${px0},${py0} ${px1},${py1} ${px1},${baseY}`} fill="rgba(255,255,255,0.04)" stroke="#555a63" strokeWidth={1.5} />
        ) : null}
        <line x1={20} y1={baseY} x2={W - 20} y2={baseY} stroke="#555a63" strokeWidth={1.5} />
        <line x1={px0} y1={py0} x2={px1} y2={py1} stroke="#8a909b" strokeWidth={2} />
        {th > 0.1 ? <text x={px0 + 38} y={baseY - 6} fill="#9aa0a8" fontSize={11}>θ = {fmt(th, 3)}°</text> : null}

        {/* Block rotated by -th */}
        <g transform={`translate(${bx},${by}) rotate(${-th})`}>
          <rect x={-26} y={-20} width={52} height={40} rx={3} fill="rgba(97,175,239,0.18)" stroke="#61afef" strokeWidth={1.6} />
          <text x={0} y={4} fill="#dfe3ea" fontSize={12} textAnchor="middle">m</text>
        </g>

        {/* Force vectors */}
        {vec(0, L(r.Fg), "#e06c75", "F_g", "inc-g")}
        {vec(L(r.FN) * nx, L(r.FN) * ny, "#61afef", "F_N", "inc-n")}
        {vec(L(r.f) * ux, L(r.f) * uy, "#e0bb65", "f", "inc-f")}
        {Math.abs(F) > 1e-9 ? vec(L(F) * (Math.cos(alpha * RAD) * ux + Math.sin(alpha * RAD) * nx), L(F) * (Math.cos(alpha * RAD) * uy + Math.sin(alpha * RAD) * ny), "#6aab73", "F", "inc-ext") : null}

        {/* Acceleration direction badge */}
        <text x={14} y={24} fill="#9aa0a8" fontSize={12}>
          {Math.abs(r.a) < 1e-6 ? "a = 0 (ligevægt)" : `a = ${fmt(r.a, 3)} m/s² (${r.a > 0 ? "+x op/højre" : "−x ned/venstre"})`}
        </text>
      </svg>
    </Panel>
  );
}

function StackView({ s, set, setS }: { s: State; set: (k: keyof State) => (x: string) => void; setS: (f: (o: State) => State) => void }) {
  const m1 = useSI(s.m1, "kg").value, m2 = useSI(s.m2, "kg").value;
  const F = useSI(s.Fstack, "N").value ?? 0;
  const mus12 = num(s.mus12), muk12 = num(s.muk12), mus2 = num(s.mus2), muk2 = num(s.muk2);
  const badMu = !(mus12 >= 0 && muk12 >= 0 && mus2 >= 0 && muk2 >= 0);
  const ok = !!m1 && !!m2 && m1 > 0 && m2 > 0 && !badMu;
  const r = ok ? solveStack(m1!, m2!, mus12, muk12, mus2, muk2, F, s.pullOn) : null;

  const statusText = r
    ? r.status === "hvile" ? "Begge klodser ligger stille"
      : r.status === "sammen" ? "Klodserne følges ad uden at glide mod hinanden (a₁ = a₂)"
      : "Klodserne glider mod hinanden (a₁ ≠ a₂)"
    : "";

  return (
    <div className="sim-cols">
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Panel title="Klodser og friktion">
          <div className="sim-row">
            <QField label="Øverste masse" sym="m_1" unit="kg" value={s.m1} onChange={set("m1")} />
            <QField label="Nederste masse" sym="m_2" unit="kg" value={s.m2} onChange={set("m2")} />
            <QField label="Vandret træk" sym="F" unit="N" value={s.Fstack} onChange={set("Fstack")} />
            <label className="sim-field"><span className="sim-field-label">Trækker i</span>
              <select className="sim-select" aria-label="Trækker i klods" value={s.pullOn} onChange={(e) => setS((o) => ({ ...o, pullOn: e.target.value as "top" | "bottom" }))}>
                <option value="bottom">nederste klods (m₂)</option>
                <option value="top">øverste klods (m₁)</option>
              </select></label>
          </div>
          <div className="sim-row" style={{ marginTop: 8 }}>
            <label className="sim-field"><span className="sim-field-label">Mellem klodser μₛ,₁₂</span>
              <input className="cyc-in" aria-label="Statisk friktion mellem klodser" value={s.mus12} onChange={(e) => set("mus12")(e.target.value)} /></label>
            <label className="sim-field"><span className="sim-field-label">Mellem klodser μₖ,₁₂</span>
              <input className="cyc-in" aria-label="Kinetisk friktion mellem klodser" value={s.muk12} onChange={(e) => set("muk12")(e.target.value)} /></label>
            <label className="sim-field"><span className="sim-field-label">Mod gulv μₛ,₂</span>
              <input className="cyc-in" aria-label="Statisk friktion mod gulv" value={s.mus2} onChange={(e) => set("mus2")(e.target.value)} /></label>
            <label className="sim-field"><span className="sim-field-label">Mod gulv μₖ,₂</span>
              <input className="cyc-in" aria-label="Kinetisk friktion mod gulv" value={s.muk2} onChange={(e) => set("muk2")(e.target.value)} /></label>
          </div>
          {badMu ? <p className="sim-msg sim-msg--bad" style={{ marginTop: 8 }}>Friktionskoefficienter skal være ≥ 0.</p> : null}
        </Panel>

        {r ? (
          <Panel title="Resultat">
            <p className="sim-msg" style={{ marginBottom: 10 }}>{statusText}</p>
            <dl className="sim-kv">
              <dt>Acceleration af m₁ (øverste)</dt><dd><strong>{fmt(r.a1)} m/s²</strong></dd>
              <dt>Acceleration af m₂ (nederste)</dt><dd><strong>{fmt(r.a2)} m/s²</strong></dd>
              <dt>Friktion på m₁ fra m₂</dt><dd>{fmt(r.f12)} N (maks. statisk: {fmt(r.fs12)} N)</dd>
              <dt>Friktion på m₂ fra gulv</dt><dd>{fmt(r.f2)} N (maks. statisk: {fmt(r.fs2)} N)</dd>
              <dt>Normalkræfter</dt><dd>F_N1 = {fmt(r.FN1)} N · F_N2 = {fmt(r.FN2)} N</dd>
              <dt>Største F uden glidning mellem klodserne</dt><dd>{fmt(r.FmaxTogether)} N</dd>
            </dl>
          </Panel>
        ) : null}
      </div>

      <div>
        {r ? (
          <Panel title="Skitse">
            <svg className="sim-svg" viewBox="0 0 460 260" role="img" aria-label="To klodser oven på hinanden">
              <ArrowDefs id="st-ext" color="#6aab73" />
              <ArrowDefs id="st-f" color="#e0bb65" />
              <line x1={30} y1={210} x2={430} y2={210} stroke="#8a909b" strokeWidth={2} />
              <rect x={135} y={145} width={190} height={65} rx={3} fill="rgba(97,175,239,0.16)" stroke="#61afef" strokeWidth={1.6} />
              <text x={230} y={182} fill="#dfe3ea" fontSize={12} textAnchor="middle">m₂ (a₂ = {fmt(r.a2, 3)} m/s²)</text>
              <rect x={155} y={85} width={150} height={60} rx={3} fill="rgba(224,187,101,0.16)" stroke="#e0bb65" strokeWidth={1.6} />
              <text x={230} y={120} fill="#dfe3ea" fontSize={12} textAnchor="middle">m₁ (a₁ = {fmt(r.a1, 3)} m/s²)</text>
              {Math.abs(F) > 1e-9 ? (
                <g>
                  <line x1={s.pullOn === "bottom" ? 325 : 305} y1={s.pullOn === "bottom" ? 177 : 115}
                    x2={(s.pullOn === "bottom" ? 325 : 305) + Math.sign(F) * 65} y2={s.pullOn === "bottom" ? 177 : 115}
                    stroke="#6aab73" strokeWidth={2.5} markerEnd="url(#st-ext)" />
                  <text x={(s.pullOn === "bottom" ? 325 : 305) + Math.sign(F) * 78} y={(s.pullOn === "bottom" ? 177 : 115) + 4} fill="#6aab73" fontSize={12} fontWeight={600} textAnchor="middle">F</text>
                </g>
              ) : null}
              {Math.abs(r.f12) > 1e-6 ? (
                <g>
                  <line x1={230} y1={141} x2={230 + Math.sign(r.f12) * 55} y2={141} stroke="#e0bb65" strokeWidth={2} markerEnd="url(#st-f)" />
                  <text x={230 + Math.sign(r.f12) * 68} y={138} fill="#e0bb65" fontSize={11} textAnchor="middle">f₁₂</text>
                </g>
              ) : null}
            </svg>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
