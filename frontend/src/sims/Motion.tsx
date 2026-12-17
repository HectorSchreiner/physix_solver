import { Axes, Frame, NumIn, Panel, QField, fmt, sx, sy, usePersisted, useSI } from "./kit";

/*
 * Bevægelsesgrafer & mødepunkt:
 * 1) Piecewise 1D motion given either as constant-acceleration intervals a(t) or linear v(t) vertices,
 *    producing synchronized x(t), v(t), a(t) graphs, total displacement and path length, and readout at any t.
 * 2) Two bodies in 1D with (x0, v0, a): exact meeting time(s), position(s), velocities, and closest approach.
 */

type ASeg = { dt: number; a: number };
type VPt = { t: number; v: number };
type State = {
  mode: "piecewise" | "meet";
  inputKind: "a" | "v";
  x0: string; v0: string; tRead: string;
  aSegs: ASeg[];
  vPts: VPt[];
  // two-body meeting
  xa: string; va: string; aa: string;
  xb: string; vb: string; ab: string;
};

const INITIAL: State = {
  mode: "piecewise",
  inputKind: "a",
  x0: "0 m", v0: "0 m/s", tRead: "2,0 s",
  aSegs: [{ dt: 1, a: 1 }, { dt: 1, a: 0.5 }],
  vPts: [{ t: 0, v: 0 }, { t: 4, v: 4 }, { t: 8, v: 4 }, { t: 10, v: 0 }],
  xa: "0 m", va: "6,0 m/s", aa: "0 m/s^2",
  xb: "0 m", vb: "0 m/s", ab: "0,50 m/s^2",
};

type CompiledSeg = { t0: number; t1: number; x0: number; v0: number; a: number; x1: number; v1: number; dist: number };

export function compileFromA(x0: number, v0: number, segs: ASeg[]): CompiledSeg[] {
  const out: CompiledSeg[] = [];
  let t = 0, x = x0, v = v0;
  for (const s of segs) {
    if (!(s.dt > 0)) continue;
    const t1 = t + s.dt;
    const v1 = v + s.a * s.dt;
    const x1 = x + v * s.dt + 0.5 * s.a * s.dt * s.dt;
    let dist = Math.abs(x1 - x);
    // If velocity changes sign inside the segment, split path length at v = 0
    if (Math.abs(s.a) > 1e-12 && v * v1 < 0) {
      const tz = -v / s.a;
      const xz = x + v * tz + 0.5 * s.a * tz * tz;
      dist = Math.abs(xz - x) + Math.abs(x1 - xz);
    }
    out.push({ t0: t, t1, x0: x, v0: v, a: s.a, x1, v1, dist });
    t = t1; x = x1; v = v1;
  }
  return out;
}

export function compileFromV(x0: number, pts: VPt[]): CompiledSeg[] {
  const sorted = [...pts].sort((p, q) => p.t - q.t);
  const out: CompiledSeg[] = [];
  let x = x0;
  for (let i = 0; i < sorted.length - 1; i++) {
    const p0 = sorted[i], p1 = sorted[i + 1];
    const dt = p1.t - p0.t;
    if (!(dt > 1e-12)) continue;
    const a = (p1.v - p0.v) / dt;
    const x1 = x + 0.5 * (p0.v + p1.v) * dt;
    let dist = Math.abs(x1 - x);
    if (Math.abs(a) > 1e-12 && p0.v * p1.v < 0) {
      const tz = -p0.v / a;
      const xz = x + 0.5 * p0.v * tz;
      dist = Math.abs(xz - x) + Math.abs(x1 - xz);
    }
    out.push({ t0: p0.t, t1: p1.t, x0: x, v0: p0.v, a, x1, v1: p1.v, dist });
    x = x1;
  }
  return out;
}

function evalSegs(segs: CompiledSeg[], t: number): { x: number; v: number; a: number } | null {
  if (!segs.length) return null;
  const clamped = Math.max(segs[0].t0, Math.min(segs[segs.length - 1].t1, t));
  const seg = segs.find((s) => clamped <= s.t1 + 1e-12) ?? segs[segs.length - 1];
  const dt = clamped - seg.t0;
  return { x: seg.x0 + seg.v0 * dt + 0.5 * seg.a * dt * dt, v: seg.v0 + seg.a * dt, a: seg.a };
}

export function solveMeeting(xa: number, va: number, aa: number, xb: number, vb: number, ab: number) {
  // Solve 0.5*(aa-ab)*t^2 + (va-vb)*t + (xa-xb) = 0 for t >= 0
  const A = 0.5 * (aa - ab), B = va - vb, C = xa - xb;
  const roots: number[] = [];
  if (Math.abs(A) < 1e-12) {
    if (Math.abs(B) > 1e-12) {
      const t = -C / B;
      if (t >= -1e-9) roots.push(Math.max(0, t));
    }
  } else {
    const D = B * B - 4 * A * C;
    if (D >= -1e-12) {
      const sd = Math.sqrt(Math.max(0, D));
      for (const r of [(-B - sd) / (2 * A), (-B + sd) / (2 * A)]) {
        if (r >= -1e-9) roots.push(Math.max(0, r));
      }
    }
  }
  const unique = roots.sort((u, v) => u - v).filter((t, i, arr) => i === 0 || Math.abs(t - arr[i - 1]) > 1e-6);
  const pos = (x0: number, v0: number, a: number, t: number) => x0 + v0 * t + 0.5 * a * t * t;
  const vel = (v0: number, a: number, t: number) => v0 + a * t;
  const meets = unique.map((t) => ({ t, x: pos(xa, va, aa, t), va: vel(va, aa, t), vb: vel(vb, ab, t) }));
  // Time of extremal separation (va(t) == vb(t))
  const tSameV = Math.abs(aa - ab) > 1e-12 ? -(va - vb) / (aa - ab) : null;
  const closest = tSameV !== null && tSameV > 1e-9
    ? { t: tSameV, dx: Math.abs(pos(xa, va, aa, tSameV) - pos(xb, vb, ab, tSameV)) }
    : null;
  return { meets, closest, sameAlways: Math.abs(A) < 1e-12 && Math.abs(B) < 1e-12 && Math.abs(C) < 1e-12 };
}

export function MotionTool() {
  const [s, setS] = usePersisted<State>("motion", INITIAL);
  const set = (k: keyof State) => (x: string) => setS((o) => ({ ...o, [k]: x }));

  return (
    <div className="sim">
      <div className="sim-row">
        <div className="sim-tabs" role="group" aria-label="Tilstand">
          <button type="button" className={s.mode === "piecewise" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "piecewise" }))}>Stykvis bevægelse</button>
          <button type="button" className={s.mode === "meet" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "meet" }))}>To legemer (mødepunkt)</button>
        </div>
        {s.mode === "piecewise" ? <>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "piecewise", inputKind: "a", x0: "0 m", v0: "0 m/s", tRead: "2,0 s", aSegs: [{ dt: 1, a: 1 }, { dt: 1, a: 0.5 }] }))}>To accelerationsfaser</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "piecewise", inputKind: "v", x0: "10 m", tRead: "10 s", vPts: [{ t: 0, v: 0 }, { t: 4, v: 4 }, { t: 8, v: 4 }, { t: 10, v: 0 }] }))}>v(t)-graf (areal = Δx)</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "piecewise", inputKind: "a", x0: "0 m", v0: "8,0 m/s", tRead: "6,0 s", aSegs: [{ dt: 6, a: -2 }] }))}>Opbremsning og vending</button>
        </> : <>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "meet", xa: "0 m", va: "6,0 m/s", aa: "0 m/s^2", xb: "0 m", vb: "0 m/s", ab: "0,50 m/s^2" }))}>Indhentning (konstant v vs. a)</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, mode: "meet", xa: "0 m", va: "50 m/s", aa: "-9,82 m/s^2", xb: "100 m", vb: "0 m/s", ab: "-9,82 m/s^2" }))}>Kast op + slip fra 100 m</button>
        </>}
      </div>
      {s.mode === "piecewise" ? <PiecewiseView s={s} set={set} setS={setS} /> : <MeetView s={s} set={set} />}
    </div>
  );
}

function PiecewiseView({ s, set, setS }: { s: State; set: (k: keyof State) => (x: string) => void; setS: (f: (o: State) => State) => void }) {
  const x0 = useSI(s.x0, "m").value ?? 0;
  const v0 = useSI(s.v0, "m/s").value ?? 0;
  const tRead = useSI(s.tRead, "s").value;
  const segs = s.inputKind === "a" ? compileFromA(x0, v0, s.aSegs) : compileFromV(x0, s.vPts);
  const tMin = segs.length ? segs[0].t0 : 0;
  const tMax = segs.length ? segs[segs.length - 1].t1 : 1;
  const totalDx = segs.length ? segs[segs.length - 1].x1 - segs[0].x0 : 0;
  const totalDist = segs.reduce((acc, g) => acc + g.dist, 0);
  const tVal = tRead !== undefined ? tRead : tMax;
  const atT = evalSegs(segs, tVal);

  const updA = (i: number, patch: Partial<ASeg>) => setS((o) => ({ ...o, aSegs: o.aSegs.map((g, j) => (j === i ? { ...g, ...patch } : g)) }));
  const updV = (i: number, patch: Partial<VPt>) => setS((o) => ({ ...o, vPts: o.vPts.map((g, j) => (j === i ? { ...g, ...patch } : g)) }));

  return (
    <div className="sim-cols">
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Panel title="Input" actions={
          <div className="sim-tabs" role="group" aria-label="Inputtype">
            <button type="button" className={s.inputKind === "a" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, inputKind: "a" }))}>Giv a(t)</button>
            <button type="button" className={s.inputKind === "v" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, inputKind: "v" }))}>Giv v(t)</button>
          </div>
        }>
          <div className="sim-row">
            <QField label="Startposition" sym="x_0" unit="m" value={s.x0} onChange={set("x0")} />
            {s.inputKind === "a" ? <QField label="Starthastighed" sym="v_0" unit="m/s" value={s.v0} onChange={set("v0")} /> : null}
            <QField label="Aflæs til tiden" sym="t" unit="s" value={s.tRead} onChange={set("tRead")} />
          </div>

          {s.inputKind === "a" ? (
            <div style={{ marginTop: 10 }}>
              <table className="sim-table">
                <thead><tr><th>Fase</th><th>Varighed Δt (s)</th><th>Acceleration a (m/s²)</th><th /></tr></thead>
                <tbody>
                  {s.aSegs.map((g, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td><NumIn value={g.dt} onChange={(dt) => updA(i, { dt })} label={`Varighed fase ${i + 1}`} width={7} /></td>
                      <td><NumIn value={g.a} onChange={(a) => updA(i, { a })} label={`Acceleration fase ${i + 1}`} width={8} /></td>
                      <td>{s.aSegs.length > 1 ? <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, aSegs: o.aSegs.filter((_, j) => j !== i) }))}>×</button> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button type="button" className="btn btn--small" style={{ marginTop: 8 }} onClick={() => setS((o) => ({ ...o, aSegs: [...o.aSegs, { dt: 1, a: 0 }] }))}>+ Tilføj fase</button>
            </div>
          ) : (
            <div style={{ marginTop: 10 }}>
              <table className="sim-table">
                <thead><tr><th>Punkt</th><th>Tid t (s)</th><th>Hastighed v (m/s)</th><th /></tr></thead>
                <tbody>
                  {s.vPts.map((pt, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td><NumIn value={pt.t} onChange={(t) => updV(i, { t })} label={`Tid punkt ${i + 1}`} width={7} /></td>
                      <td><NumIn value={pt.v} onChange={(v) => updV(i, { v })} label={`Hastighed punkt ${i + 1}`} width={8} /></td>
                      <td>{s.vPts.length > 2 ? <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, vPts: o.vPts.filter((_, j) => j !== i) }))}>×</button> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button type="button" className="btn btn--small" style={{ marginTop: 8 }} onClick={() => setS((o) => ({ ...o, vPts: [...o.vPts, { t: (o.vPts[o.vPts.length - 1]?.t ?? 0) + 2, v: 0 }] }))}>+ Tilføj punkt</button>
            </div>
          )}
        </Panel>

        {atT && segs.length ? (
          <Panel title="Resultat">
            <dl className="sim-kv">
              <dt>Til t = {fmt(Math.max(tMin, Math.min(tMax, tVal)), 4)} s</dt>
              <dd><strong>x = {fmt(atT.x)} m</strong> · v = {fmt(atT.v)} m/s · a = {fmt(atT.a)} m/s²</dd>
              <dt>Slutposition (t = {fmt(tMax)} s)</dt><dd>{fmt(segs[segs.length - 1].x1)} m</dd>
              <dt>Samlet forskydning Δx</dt><dd>{fmt(totalDx)} m</dd>
              <dt>Tilbagelagt vej (areal af |v|)</dt><dd>{fmt(totalDist)} m</dd>
              <dt>Gennemsnitshastighed Δx / Δt</dt><dd>{tMax > tMin ? `${fmt(totalDx / (tMax - tMin))} m/s` : "–"}</dd>
            </dl>
          </Panel>
        ) : <p className="sim-msg">Tilføj mindst én gyldig fase (Δt &gt; 0).</p>}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {segs.length ? <>
          <MotionPlot title="Position x(t)" ylabel="x (m)" segs={segs} tCursor={tVal} color="#61afef"
            evalAt={(seg, dt) => seg.x0 + seg.v0 * dt + 0.5 * seg.a * dt * dt} />
          <MotionPlot title="Hastighed v(t)" ylabel="v (m/s)" segs={segs} tCursor={tVal} color="#6aab73"
            evalAt={(seg, dt) => seg.v0 + seg.a * dt} />
          <MotionPlot title="Acceleration a(t)" ylabel="a (m/s²)" segs={segs} tCursor={tVal} color="#e0bb65"
            evalAt={(seg) => seg.a} step />
        </> : null}
      </div>
    </div>
  );
}

function MotionPlot({ title, ylabel, segs, tCursor, color, evalAt, step = false }: {
  title: string; ylabel: string; segs: CompiledSeg[]; tCursor: number; color: string;
  evalAt: (seg: CompiledSeg, dt: number) => number; step?: boolean;
}) {
  const t0 = segs[0].t0, t1 = segs[segs.length - 1].t1;
  const pts: [number, number][] = [];
  for (const seg of segs) {
    const N = step ? 2 : 24;
    for (let i = 0; i <= N; i++) {
      const dt = ((seg.t1 - seg.t0) * i) / N;
      pts.push([seg.t0 + dt, evalAt(seg, dt)]);
    }
  }
  let y0 = Math.min(0, ...pts.map((p) => p[1]));
  let y1 = Math.max(0, ...pts.map((p) => p[1]));
  const span = Math.max(y1 - y0, 1);
  y0 -= 0.12 * span; y1 += 0.12 * span;
  const f: Frame = { x0: t0, x1: Math.max(t1, t0 + 1e-6), y0, y1, w: 460, h: 150, pad: 38 };
  const d = pts.map(([t, y], i) => `${i === 0 ? "M" : "L"}${sx(f, t).toFixed(1)},${sy(f, y).toFixed(1)}`).join(" ");
  const tc = Math.max(t0, Math.min(t1, tCursor));

  return (
    <Panel title={title}>
      <svg className="sim-svg" viewBox={`0 0 ${f.w} ${f.h}`} role="img" aria-label={title}>
        <Axes f={f} xlabel="t (s)" ylabel={ylabel} />
        <line x1={sx(f, tc)} x2={sx(f, tc)} y1={f.pad} y2={f.h - f.pad} stroke="#e06c75" strokeDasharray="4 3" strokeWidth={1.3} />
        <path d={d} fill="none" stroke={color} strokeWidth={2.2} />
      </svg>
    </Panel>
  );
}

function MeetView({ s, set }: { s: State; set: (k: keyof State) => (x: string) => void }) {
  const xa = useSI(s.xa, "m").value, va = useSI(s.va, "m/s").value, aa = useSI(s.aa, "m/s^2").value;
  const xb = useSI(s.xb, "m").value, vb = useSI(s.vb, "m/s").value, ab = useSI(s.ab, "m/s^2").value;
  const ok = xa !== undefined && va !== undefined && aa !== undefined && xb !== undefined && vb !== undefined && ab !== undefined;
  const r = ok ? solveMeeting(xa!, va!, aa!, xb!, vb!, ab!) : null;

  // Choose plot time horizon
  const tMax = r
    ? Math.max(4, ...r.meets.map((m) => m.t * 1.35), r.closest ? r.closest.t * 1.5 : 0)
    : 10;

  return (
    <div className="sim-cols">
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Panel title="To legemer langs samme akse">
          <p className="sim-sub" style={{ marginTop: 0 }}>Legeme A</p>
          <div className="sim-row">
            <QField label="Startposition" sym="x_{0A}" unit="m" value={s.xa} onChange={set("xa")} />
            <QField label="Starthastighed" sym="v_{0A}" unit="m/s" value={s.va} onChange={set("va")} />
            <QField label="Acceleration" sym="a_A" unit="m/s²" value={s.aa} onChange={set("aa")} />
          </div>
          <p className="sim-sub">Legeme B</p>
          <div className="sim-row">
            <QField label="Startposition" sym="x_{0B}" unit="m" value={s.xb} onChange={set("xb")} />
            <QField label="Starthastighed" sym="v_{0B}" unit="m/s" value={s.vb} onChange={set("vb")} />
            <QField label="Acceleration" sym="a_B" unit="m/s²" value={s.ab} onChange={set("ab")} />
          </div>
        </Panel>

        {r ? (
          <Panel title="Mødepunkt">
            {r.sameAlways ? (
              <p className="sim-msg">De to legemer har identisk bevægelse for alle t ≥ 0.</p>
            ) : r.meets.length === 0 ? (
              <p className="sim-msg">Legemerne mødes ikke for t ≥ 0.</p>
            ) : (
              <table className="sim-table">
                <thead><tr><th>Tid t</th><th>Position x</th><th>v_A(t)</th><th>v_B(t)</th></tr></thead>
                <tbody>
                  {r.meets.map((m, i) => (
                    <tr key={i}>
                      <td><strong>{fmt(m.t)} s</strong></td>
                      <td><strong>{fmt(m.x)} m</strong></td>
                      <td>{fmt(m.va)} m/s</td>
                      <td>{fmt(m.vb)} m/s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {r.closest ? (
              <dl className="sim-kv" style={{ marginTop: 8 }}>
                <dt>Samme hastighed (v_A = v_B)</dt>
                <dd>t = {fmt(r.closest.t)} s · afstand |x_A − x_B| = {fmt(r.closest.dx)} m</dd>
              </dl>
            ) : null}
          </Panel>
        ) : null}
      </div>

      <div>
        {ok && r ? (() => {
          const N = 60;
          const posA = (t: number) => xa! + va! * t + 0.5 * aa! * t * t;
          const posB = (t: number) => xb! + vb! * t + 0.5 * ab! * t * t;
          const ts = Array.from({ length: N + 1 }, (_, i) => (tMax * i) / N);
          const ys = [...ts.map(posA), ...ts.map(posB)];
          let y0 = Math.min(...ys), y1 = Math.max(...ys);
          const span = Math.max(y1 - y0, 1);
          y0 -= 0.1 * span; y1 += 0.1 * span;
          const f: Frame = { x0: 0, x1: tMax, y0, y1, w: 480, h: 300, pad: 42 };
          const path = (fn: (t: number) => number) => ts.map((t, i) => `${i === 0 ? "M" : "L"}${sx(f, t).toFixed(1)},${sy(f, fn(t)).toFixed(1)}`).join(" ");
          return (
            <Panel title="Position x(t) for A og B">
              <svg className="sim-svg" viewBox={`0 0 ${f.w} ${f.h}`} role="img" aria-label="Position for to legemer">
                <Axes f={f} xlabel="t (s)" ylabel="x (m)" />
                <path d={path(posA)} fill="none" stroke="#61afef" strokeWidth={2.2} />
                <path d={path(posB)} fill="none" stroke="#e0bb65" strokeWidth={2.2} />
                {r.meets.map((m, i) => (
                  <g key={i}>
                    <circle cx={sx(f, m.t)} cy={sy(f, m.x)} r={5} fill="#e06c75" />
                    <text x={sx(f, m.t) + 8} y={sy(f, m.x) - 6} fill="#e06c75" fontSize={11}>({fmt(m.t, 3)} s; {fmt(m.x, 3)} m)</text>
                  </g>
                ))}
                <text x={f.w - f.pad} y={20} fill="#61afef" fontSize={12} textAnchor="end">━ A</text>
                <text x={f.w - f.pad - 40} y={20} fill="#e0bb65" fontSize={12} textAnchor="end">━ B</text>
              </svg>
            </Panel>
          );
        })() : null}
      </div>
    </div>
  );
}
