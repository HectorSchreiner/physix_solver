import { useMemo, useRef, useState } from "react";
import { Axes, Frame, Panel, QField, fmt, svgPoint, sx, sy, usePersisted, useSI, ux, uy } from "./kit";

/*
 * B(t) → ε(t) og I(t): a loop (N turns, area A, resistance R) in a uniform field perpendicular to the page.
 * B(t) is drawn as straight pieces between points; ε = −N·A·dB/dt is then constant on each piece.
 * Sign convention: B positive OUT of the page, current positive COUNTERCLOCKWISE (the right-hand rule links
 * the two, so a positive ε drives a counterclockwise current). The reverse mode takes I(t) and gives B(t).
 */

type Pt = { t: number; v: number };
type State = {
  mode: "B" | "I"; shape: "circle" | "square" | "area"; size: string; N: string; R: string;
  pts: Pt[]; B0: string; tScale: "s" | "ms"; vScale: "T" | "mT" | "A" | "mA";
};
const INITIAL: State = {
  mode: "B", shape: "square", size: "10 cm", N: "1", R: "35 mΩ",
  pts: [{ t: 0, v: 0.42 }, { t: 2, v: 2.94 }], B0: "0 T", tScale: "s", vScale: "T",
};
const SCALE: Record<string, number> = { s: 1, ms: 1e-3, T: 1, mT: 1e-3, A: 1, mA: 1e-3 };

export function InductionTool() {
  const [s, setS] = usePersisted<State>("induction", INITIAL);
  const [cursor, setCursor] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const size = useSI(s.size, s.shape === "area" ? "m^2" : "m").value;
  const N = useSI(s.N, "").value ?? 1;
  const R = useSI(s.R, "ohm").value;
  const B0 = useSI(s.B0, "T").value ?? 0;
  const A = size === undefined ? undefined : s.shape === "circle" ? Math.PI * size * size : s.shape === "square" ? size * size : size;
  const ts = SCALE[s.tScale], vs = SCALE[s.vScale];
  const pts = [...s.pts].sort((a, b) => a.t - b.t);

  // pieces: for B mode, ε on each piece; for I mode, B along the way (B0 + integral)
  const pieces = useMemo(() => {
    const out: { t0: number; t1: number; emf: number | null; I: number | null; B0: number; B1: number }[] = [];
    let Bacc = B0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const dt = (b.t - a.t) * ts;
      if (dt <= 0) continue;
      if (s.mode === "B") {
        const dB = (b.v - a.v) * vs;
        const emf = A !== undefined ? (-N * A * dB) / dt : null;
        out.push({ t0: a.t, t1: b.t, emf, I: emf !== null && R ? emf / R : null, B0: a.v * vs, B1: b.v * vs });
      } else {
        // I(t) linear on the piece: ε = I R, dB/dt = −ε/(N A) → B changes by −R ∫I dt /(N A)
        const intI = ((a.v + b.v) / 2) * vs * dt;
        const dB = A && R ? (-R * intI) / (N * A) : 0;
        out.push({ t0: a.t, t1: b.t, emf: R ? ((a.v + b.v) / 2) * vs * R : null, I: ((a.v + b.v) / 2) * vs, B0: Bacc, B1: Bacc + dB });
        Bacc += dB;
      }
    }
    return out;
  }, [JSON.stringify(pts), s.mode, A, N, R, B0, ts, vs]);

  // graph of the given curve
  const tMax = Math.max(1e-9, ...pts.map((p) => p.t)) * 1.1;
  const vals = pts.map((p) => p.v);
  const vMin = Math.min(0, ...vals), vMax = Math.max(0, ...vals);
  const span = vMax - vMin || 1;
  const F: Frame = { x0: 0, x1: tMax, y0: vMin - span * 0.1, y1: vMax + span * 0.15, w: 600, h: 240, pad: 56 };
  const onDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const p = svgPoint(svg.current, e);
    const i = pts.findIndex((q) => Math.hypot(sx(F, q.t) - p.x, sy(F, q.v) - p.y) < 10);
    if (i >= 0) { setDrag(i); return; }
    const t = round3(ux(F, p.x)), v = round3(uy(F, p.y));
    if (t >= 0) setS((o) => ({ ...o, pts: [...o.pts, { t, v }].sort((a, b) => a.t - b.t) }));
  };
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drag === null) return;
    const p = svgPoint(svg.current, e);
    const t = Math.max(0, round3(ux(F, p.x))), v = round3(uy(F, p.y));
    setS((o) => { const arr = [...o.pts].sort((a, b) => a.t - b.t); arr[drag] = { t, v }; return { ...o, pts: arr }; });
  };

  // result graph: ε and I (B mode) or B (I mode)
  const out = s.mode === "B"
    ? pieces.map((p) => ({ t0: p.t0, t1: p.t1, y0: p.I ?? p.emf ?? 0, y1: p.I ?? p.emf ?? 0 }))
    : pieces.map((p) => ({ t0: p.t0, t1: p.t1, y0: p.B0, y1: p.B1 }));
  const oy = out.flatMap((o) => [o.y0, o.y1]);
  const oMin = Math.min(0, ...oy), oMax = Math.max(0, ...oy), ospan = oMax - oMin || 1;
  const G: Frame = { x0: 0, x1: tMax, y0: oMin - ospan * 0.15, y1: oMax + ospan * 0.15, w: 600, h: 200, pad: 56 };
  const at = cursor === null ? null : pieces.find((p) => cursor >= p.t0 && cursor <= p.t1) ?? null;
  const dir = (x: number | null) => (x === null ? "?" : Math.abs(x) < 1e-15 ? "ingen strøm" : x > 0 ? "mod uret" : "med uret");
  const yUnit = s.mode === "B" ? (R ? "A" : "V") : "T";

  return (
    <div className="sim">
      <p className="sim-lead">
        Klik i grafen for at tilføje et punkt; træk et punkt for at flytte det. Mellem punkterne er kurven en ret linje.
        B er positiv ud af planet, og strømmen er positiv mod uret. Klik i den nederste graf for at aflæse et tidspunkt.
      </p>
      <div className="sim-cols">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title={s.mode === "B" ? "Magnetfelt B(t)" : "Strøm I(t)"} actions={
            <div className="sim-tabs" role="group" aria-label="Hvad er givet">
              <button type="button" className={s.mode === "B" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "B", vScale: "T", pts: INITIAL.pts }))}>B(t) givet</button>
              <button type="button" className={s.mode === "I" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "I", vScale: "A", pts: [{ t: 0, v: 0 }, { t: 1, v: 0 }, { t: 1, v: 1 }, { t: 2, v: 1 }] }))}>I(t) givet</button>
            </div>
          }>
            <svg ref={svg} className="sim-svg" viewBox={`0 0 ${F.w} ${F.h}`} onMouseDown={onDown} onMouseMove={onMove}
              onMouseUp={() => setDrag(null)} onMouseLeave={() => setDrag(null)} role="img" aria-label="Givet graf">
              <Axes f={F} xlabel={`t (${s.tScale})`} ylabel={`${s.mode} (${s.vScale})`} />
              <path className="ind-given" d={pts.map((p, i) => `${i ? "L" : "M"}${sx(F, p.t)},${sy(F, p.v)}`).join("")} />
              {pts.map((p, i) => <circle key={i} className="ind-pt" cx={sx(F, p.t)} cy={sy(F, p.v)} r={6} />)}
            </svg>
            <div className="sim-row" style={{ marginTop: 8 }}>
              <label className="sim-field"><span className="sim-field-label">Tid i</span>
                <select className="sim-select" value={s.tScale} onChange={(e) => setS((o) => ({ ...o, tScale: e.target.value as "s" }))}><option>s</option><option>ms</option></select></label>
              <label className="sim-field"><span className="sim-field-label">{s.mode} i</span>
                <select className="sim-select" value={s.vScale} onChange={(e) => setS((o) => ({ ...o, vScale: e.target.value as "T" }))}>
                  {(s.mode === "B" ? ["T", "mT"] : ["A", "mA"]).map((u) => <option key={u}>{u}</option>)}
                </select></label>
              {s.mode === "I" ? <QField label="Feltet til t = 0" sym="B_0" unit="T" value={s.B0} onChange={(v) => setS((o) => ({ ...o, B0: v }))} /> : null}
            </div>
            <table className="sim-table" style={{ marginTop: 8 }}>
              <thead><tr><th>Punkt</th><th>t ({s.tScale})</th><th>{s.mode} ({s.vScale})</th><th /></tr></thead>
              <tbody>
                {pts.map((p, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td><NumIn value={p.t} onChange={(t) => setS((o) => ({ ...o, pts: o.pts.map((q, j) => (j === i ? { ...q, t } : q)) }))} label={`t for punkt ${i + 1}`} /></td>
                    <td><NumIn value={p.v} onChange={(v) => setS((o) => ({ ...o, pts: o.pts.map((q, j) => (j === i ? { ...q, v } : q)) }))} label={`${s.mode} for punkt ${i + 1}`} /></td>
                    <td><button type="button" className="link-btn" aria-label={`Slet punkt ${i + 1}`} onClick={() => setS((o) => ({ ...o, pts: o.pts.filter((_, j) => j !== i) }))}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <Panel title="Sløjfen">
            <div className="sim-row">
              <label className="sim-field"><span className="sim-field-label">Form</span>
                <select className="sim-select" value={s.shape} onChange={(e) => setS((o) => ({ ...o, shape: e.target.value as State["shape"] }))}>
                  <option value="square">Kvadrat (side)</option><option value="circle">Cirkel (radius)</option><option value="area">Areal</option>
                </select></label>
              <QField label={s.shape === "square" ? "Side" : s.shape === "circle" ? "Radius" : "Areal"} unit={s.shape === "area" ? "m²" : "m"}
                value={s.size} onChange={(v) => setS((o) => ({ ...o, size: v }))} />
              <QField label="Vindinger" sym="N" unit="" value={s.N} onChange={(v) => setS((o) => ({ ...o, N: v }))} width={6} />
              <QField label="Modstand" sym="R" unit="Ω" value={s.R} onChange={(v) => setS((o) => ({ ...o, R: v }))} />
            </div>
            {A !== undefined ? <p className="sim-hint">Areal A = {fmt(A)} m²</p> : null}
          </Panel>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title={s.mode === "B" ? (R ? "Induceret strøm I(t)" : "Induceret emf ε(t)") : "Magnetfelt B(t)"}>
            <svg className="sim-svg" viewBox={`0 0 ${G.w} ${G.h}`} role="img" aria-label="Resultat"
              onMouseDown={(e) => { const p = svgPoint(e.currentTarget, e); setCursor(Math.max(0, ux(G, p.x) / 1)); }}>
              <Axes f={G} xlabel={`t (${s.tScale})`} ylabel={`${s.mode === "B" ? (R ? "I" : "ε") : "B"} (${yUnit})`} />
              {out.map((o, i) => <line key={i} className="ind-out" x1={sx(G, o.t0)} x2={sx(G, o.t1)} y1={sy(G, o.y0)} y2={sy(G, o.y1)} />)}
              {s.mode === "B" ? out.slice(1).map((o, i) => <line key={`j${i}`} className="ind-jump" x1={sx(G, o.t0)} x2={sx(G, o.t0)} y1={sy(G, out[i].y1)} y2={sy(G, o.y0)} />) : null}
              {cursor !== null ? <line className="ind-cursor" x1={sx(G, cursor)} x2={sx(G, cursor)} y1={G.pad} y2={G.h - G.pad} /> : null}
            </svg>
            <table className="sim-table" style={{ marginTop: 8 }}>
              <thead><tr><th>Tidsrum ({s.tScale})</th>{s.mode === "B" ? <><th>dB/dt</th><th>ε</th><th>I</th><th>Retning</th></>
                : <><th>I</th><th>ε = IR</th><th>B ved slut</th></>}</tr></thead>
              <tbody>
                {pieces.map((p, i) => (
                  <tr key={i} className={at === p ? "is-sel" : ""}>
                    <td>{fmt(p.t0, 3)} – {fmt(p.t1, 3)}</td>
                    {s.mode === "B" ? <>
                      <td>{fmt((p.B1 - p.B0) / ((p.t1 - p.t0) * ts))} T/s</td>
                      <td>{fmt(p.emf)} V</td><td>{fmt(p.I)} A</td><td>{dir(p.emf)}</td>
                    </> : <>
                      <td>{fmt(p.I)} A</td><td>{fmt(p.emf)} V</td><td>{fmt(p.B1)} T</td>
                    </>}
                  </tr>
                ))}
              </tbody>
            </table>
            {cursor !== null && at ? (
              <p className="sim-msg" style={{ marginTop: 8 }}>
                t = {fmt(cursor, 3)} {s.tScale}: {s.mode === "B" ? `ε = ${fmt(at.emf)} V, I = ${fmt(at.I)} A, ${dir(at.emf)}` : `I = ${fmt(at.I)} A`}.
              </p>
            ) : null}
            <p className="sim-hint">
              Lenz: vokser fluxen ud af planet, løber strømmen med uret (dens felt peger ind i planet og modvirker ændringen).
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

/** A plain number field with Danish comma. */
function NumIn({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const [text, setText] = useState(String(value).replace(".", ","));
  const [prev, setPrev] = useState(value);
  if (prev !== value) { setPrev(value); setText(String(value).replace(".", ",")); }
  const bad = text.trim() !== "" && !Number.isFinite(Number(text.replace(",", ".")));
  return (
    <input className={`cyc-in${bad ? " is-bad" : ""}`} value={text} aria-label={label} spellCheck={false}
      onChange={(e) => { setText(e.target.value); const n = Number(e.target.value.replace(",", ".")); if (e.target.value.trim() && Number.isFinite(n)) onChange(n); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
  );
}
