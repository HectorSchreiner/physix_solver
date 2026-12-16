import { useState } from "react";
import { Axes, Frame, Panel, QField, fmt, svgPoint, sx, sy, usePersisted, useSI, ux } from "./kit";

/*
 * Sløjfe gennem et felt: a rectangular loop (width w along the motion, height h) pulled at constant speed v
 * into a region of width D with a uniform field B into the page, through it and out. The flux Φ = B·h·(overlap)
 * changes only while an edge crosses the field's border: ε = Bhv, I = ε/R and a braking force F = IhB.
 */

type State = { w: string; h: string; D: string; B: string; v: string; R: string; N: string };
const INITIAL: State = { w: "10 cm", h: "5 cm", D: "25 cm", B: "0,50 T", v: "2,0 m/s", R: "0,20 Ω", N: "1" };

export function SlidingLoopTool() {
  const [s, setS] = usePersisted<State>("slidingloop", INITIAL);
  const [cursor, setCursor] = useState<number | null>(null);
  const set = (k: keyof State) => (x: string) => setS((o) => ({ ...o, [k]: x }));
  const w = useSI(s.w, "m").value, h = useSI(s.h, "m").value, D = useSI(s.D, "m").value;
  const B = useSI(s.B, "T").value, v = useSI(s.v, "m/s").value, R = useSI(s.R, "ohm").value, N = useSI(s.N, "").value ?? 1;
  const ok = w && h && D && B !== undefined && v && R;
  // leading edge at x = v t, field from 0 to D; overlap = min(x, D) − max(x − w, 0), clamped
  const overlap = (x: number) => (ok ? Math.max(0, Math.min(x, D!) - Math.max(x - w!, 0)) : 0);
  const tEnd = ok ? (w! + D!) / v! : 1;
  const ts = Array.from({ length: 241 }, (_, i) => (i / 240) * tEnd * 1.15 - tEnd * 0.05);
  const Phi = (t: number) => N * (B ?? 0) * (h ?? 0) * overlap((v ?? 0) * t);
  const dOv = (t: number) => { const x = (v ?? 0) * t, d = 1e-9 * (w ?? 1); return (overlap(x + d) - overlap(x - d)) / (2 * d); };
  // with B into the page the flux along the out-of-page normal is −B·h·overlap, so ε (positive = counterclockwise)
  // = −dΦ_out/dt = +N·B·h·v·d(overlap)/dx: entering gives a counterclockwise current
  const emf = (t: number) => N * (B ?? 0) * (h ?? 0) * (v ?? 0) * dOv(t);
  const I = (t: number) => (R ? emf(t) / R : 0);
  const F = (t: number) => Math.abs(I(t)) * N * (h ?? 0) * (B ?? 0);
  const phases = ok ? [
    { t0: 0, t1: Math.min(w!, D!) / v!, text: "forkanten går ind: fluxen ind i papiret vokser → strøm mod uret" },
    ...(w! < D! ? [{ t0: w! / v!, t1: D! / v!, text: "hele sløjfen er i feltet: fluxen er konstant → ingen strøm" }]
      : [{ t0: D! / v!, t1: w! / v!, text: "feltet dækker en fast del af sløjfen: fluxen er konstant → ingen strøm" }]),
    { t0: Math.max(w!, D!) / v!, t1: (w! + D!) / v!, text: "bagkanten går ud: fluxen aftager → strøm med uret" },
  ] : [];

  const plot = (fn: (t: number) => number, label: string, unit: string, color: string) => {
    const ys = ts.map(fn);
    const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), sp = hi - lo || 1;
    const f: Frame = { x0: ts[0], x1: ts[ts.length - 1], y0: lo - sp * 0.15, y1: hi + sp * 0.2, w: 520, h: 180, pad: 60 };
    return (
      <svg className="sim-svg" viewBox={`0 0 ${f.w} ${f.h}`} role="img" aria-label={label}
        onMouseDown={(e) => setCursor(ux(f, svgPoint(e.currentTarget, e).x))}>
        <Axes f={f} xlabel="t (s)" ylabel={`${label} (${unit})`} />
        <path d={ts.map((t, i) => `${i ? "L" : "M"}${sx(f, t)},${sy(f, fn(t))}`).join("")} fill="none" stroke={color} strokeWidth={2.2} />
        {cursor !== null ? <line className="ind-cursor" x1={sx(f, cursor)} x2={sx(f, cursor)} y1={f.pad} y2={f.h - f.pad} /> : null}
      </svg>
    );
  };
  const now = cursor === null ? null : phases.find((p) => cursor >= p.t0 && cursor <= p.t1);

  return (
    <div className="sim">
      <p className="sim-lead">Feltet peger ind i papiret mellem x = 0 og x = D. Sløjfens forkant er ved x = 0 til t = 0. Klik i en graf for at aflæse et tidspunkt.</p>
      <div className="sim-cols">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Opstilling">
            <div className="sim-row">
              <QField label="Sløjfens bredde (i bevægelsesretningen)" sym="w" unit="m" value={s.w} onChange={set("w")} />
              <QField label="Sløjfens højde" sym="h" unit="m" value={s.h} onChange={set("h")} />
              <QField label="Feltets bredde" sym="D" unit="m" value={s.D} onChange={set("D")} />
              <QField label="Magnetfelt" sym="B" unit="T" value={s.B} onChange={set("B")} />
              <QField label="Fart" sym="v" unit="m/s" value={s.v} onChange={set("v")} />
              <QField label="Modstand" sym="R" unit="Ω" value={s.R} onChange={set("R")} />
              <QField label="Vindinger" sym="N" unit="" value={s.N} onChange={set("N")} width={5} />
            </div>
          </Panel>
          {ok ? (
            <Panel title="Resultat">
              <dl className="sim-kv">
                <dt>emf mens en kant krydser feltgrænsen</dt><dd>ε = NBhv = {fmt(N * B! * h! * v!)} V</dd>
                <dt>Strøm</dt><dd>I = ε/R = {fmt((N * B! * h! * v!) / R!)} A</dd>
                <dt>Bremsende kraft</dt><dd>F = NIhB = {fmt(((N * B! * h! * v!) / R!) * N * h! * B!)} N</dd>
                <dt>Effekt (træk = varme)</dt><dd>P = Fv = {fmt(((N * B! * h! * v!) ** 2) / R!)} W</dd>
              </dl>
              <ul className="sim-list">{phases.map((p, i) => <li key={i} className={now === p ? "is-now" : ""}>{fmt(p.t0, 3)}–{fmt(p.t1, 3)} s: {p.text}</li>)}</ul>
            </Panel>
          ) : <p className="sim-msg">Udfyld sløjfe, felt, fart og modstand.</p>}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {ok ? <>
            <Panel title="Flux Φ(t)">{plot(Phi, "Φ", "Wb", "#56a8f5")}</Panel>
            <Panel title="Strøm I(t) – positiv mod uret">{plot(I, "I", "A", "#e0bb65")}</Panel>
            <Panel title="Bremsende kraft F(t)">{plot(F, "F", "N", "#e06c75")}</Panel>
          </> : null}
        </div>
      </div>
    </div>
  );
}
