import { useRef, useState } from "react";
import { Axes, Frame, NumIn, Panel, QField, fmt, svgPoint, sx, sy, usePersisted, useSI, ux, uy } from "./kit";

/*
 * Graf-areal: a force given as a piecewise-linear graph, F(x) or F(t). The area under it is the work
 * W = ∫F dx or the impulse J = ∫F dt (below the axis counts negative). With a mass and a start speed it
 * also gives the speed afterwards: ½mv₂² = ½mv₁² + W, or mv₂ = mv₁ + J.
 */

type Pt = { x: number; y: number };
type State = { mode: "fx" | "ft"; pts: Pt[]; a: string; b: string; m: string; v1: string };
const INITIAL: State = {
  mode: "ft", pts: [{ x: 0, y: 0 }, { x: 0.002, y: 4000 }, { x: 0.006, y: 0 }], a: "", b: "", m: "0,16 kg", v1: "0 m/s",
};

/** ∫ from a to b of the piecewise-linear F, and the positive and negative parts. */
export function areaOf(pts: Pt[], a: number, b: number) {
  let pos = 0, neg = 0;
  const p = [...pts].sort((u, v) => u.x - v.x);
  for (let i = 0; i + 1 < p.length; i++) {
    let x0 = p[i].x, x1 = p[i + 1].x;
    if (x1 <= x0) continue;
    const at = (x: number) => p[i].y + ((p[i + 1].y - p[i].y) * (x - p[i].x)) / (p[i + 1].x - p[i].x);
    x0 = Math.max(x0, a); x1 = Math.min(x1, b);
    if (x1 <= x0) continue;
    const y0 = at(x0), y1 = at(x1);
    if (y0 * y1 < 0) { // crosses zero: two triangles
      const xc = x0 + (y0 / (y0 - y1)) * (x1 - x0);
      const s1 = 0.5 * y0 * (xc - x0), s2 = 0.5 * y1 * (x1 - xc);
      for (const s of [s1, s2]) (s > 0 ? (pos += s) : (neg += s));
    } else {
      const s = 0.5 * (y0 + y1) * (x1 - x0);
      s > 0 ? (pos += s) : (neg += s);
    }
  }
  return { total: pos + neg, pos, neg };
}

export function GraphAreaTool() {
  const [s, setS] = usePersisted<State>("grapharea", INITIAL);
  const [drag, setDrag] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const fx = s.mode === "fx";
  const X = fx ? "x" : "t", XU = fx ? "m" : "s";
  const pts = [...s.pts].sort((u, v) => u.x - v.x);
  const lo = pts.length ? pts[0].x : 0, hi = pts.length ? pts[pts.length - 1].x : 1;
  const aIn = s.a.trim() ? Number(s.a.replace(",", ".")) : lo, bIn = s.b.trim() ? Number(s.b.replace(",", ".")) : hi;
  const a = Number.isFinite(aIn) ? aIn : lo, b = Number.isFinite(bIn) ? bIn : hi;
  const A = pts.length > 1 ? areaOf(pts, Math.min(a, b), Math.max(a, b)) : null;
  const m = useSI(s.m, "kg").value, v1 = useSI(s.v1, "m/s").value;

  const ys = pts.map((p) => p.y);
  const yMin = Math.min(0, ...ys), yMax = Math.max(0, ...ys), sp = yMax - yMin || 1, xs = hi - lo || 1;
  const F: Frame = { x0: lo - xs * 0.05, x1: hi + xs * 0.08, y0: yMin - sp * 0.12, y1: yMax + sp * 0.15, w: 560, h: 300, pad: 62 };
  const setPts = (next: Pt[]) => setS((o) => ({ ...o, pts: next }));
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drag === null) return;
    const q = svgPoint(svg.current, e);
    const nx = ux(F, q.x), ny = uy(F, q.y);
    const snapY = Math.round(ny / (sp / 50)) * (sp / 50);
    setPts(pts.map((p, i) => (i === drag ? { x: i === 0 || i === pts.length - 1 ? p.x : Math.max(pts[i - 1].x, Math.min(pts[i + 1].x, nx)), y: snapY } : p)));
  };
  // fill polygons between the curve and the axis, clipped to [a, b]
  const fill = (() => {
    if (pts.length < 2) return null;
    const a2 = Math.max(Math.min(a, b), lo), b2 = Math.min(Math.max(a, b), hi);
    if (b2 <= a2) return null;
    const at = (x: number) => {
      for (let i = 0; i + 1 < pts.length; i++) if (x >= pts[i].x && x <= pts[i + 1].x && pts[i + 1].x > pts[i].x)
        return pts[i].y + ((pts[i + 1].y - pts[i].y) * (x - pts[i].x)) / (pts[i + 1].x - pts[i].x);
      return 0;
    };
    const xsIn = [a2, ...pts.map((p) => p.x).filter((x) => x > a2 && x < b2), b2];
    const path = `M${sx(F, a2)},${sy(F, 0)}` + xsIn.map((x) => `L${sx(F, x)},${sy(F, at(x))}`).join("") + `L${sx(F, b2)},${sy(F, 0)}Z`;
    return <path d={path} className="ga-fill" />;
  })();

  const result = A ? (fx
    ? (() => {
      if (!m || v1 === undefined) return null;
      const K2 = 0.5 * m * v1 * v1 + A.total;
      return <><dt>Fart efter (½mv₂² = ½mv₁² + W)</dt><dd>{K2 >= 0 ? `${fmt(Math.sqrt((2 * K2) / m))} m/s` : "legemet stopper, før det når hertil"}</dd></>;
    })()
    : (() => {
      if (!m || v1 === undefined) return null;
      return <><dt>Hastighed efter (mv₂ = mv₁ + J)</dt><dd>{fmt(v1 + A.total / m)} m/s</dd>
        <dt>Gennemsnitlig kraft J/Δt</dt><dd>{Math.abs(b - a) > 0 ? `${fmt(A.total / Math.abs(b - a))} N` : "–"}</dd></>;
    })()) : null;

  return (
    <div className="sim">
      <div className="sim-row">
        <div className="sim-tabs" role="group" aria-label="Graf">
          <button type="button" className={fx ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "fx" }))}>F som funktion af x (arbejde)</button>
          <button type="button" className={!fx ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "ft" }))}>F som funktion af t (kraftstød)</button>
        </div>
        {fx ? <>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, a: "", b: "", pts: [{ x: 0, y: 0 }, { x: 0.1, y: 25 }] }))}>Fjeder F = kx</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, a: "", b: "", pts: [{ x: 0, y: 10 }, { x: 4, y: 10 }, { x: 6, y: 0 }, { x: 8, y: -5 }, { x: 10, y: -5 }] }))}>Trin og skråning</button>
        </> : <>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, a: "", b: "", pts: INITIAL.pts }))}>Spark (trekant)</button>
          <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, a: "", b: "", pts: [{ x: 0, y: 0 }, { x: 0.001, y: 1500 }, { x: 0.004, y: 1500 }, { x: 0.005, y: 0 }] }))}>Trapez</button>
        </>}
      </div>
      <div className="sim-cols">
        <Panel title={fx ? "F(x) – træk punkterne" : "F(t) – træk punkterne"}>
          <svg ref={svg} className="sim-svg" viewBox={`0 0 ${F.w} ${F.h}`} onMouseMove={onMove} onMouseUp={() => setDrag(null)} onMouseLeave={() => setDrag(null)} role="img" aria-label="Kraftgraf">
            <Axes f={F} xlabel={`${X} (${XU})`} ylabel="F (N)" />
            {fill}
            <path d={pts.map((p, i) => `${i ? "L" : "M"}${sx(F, p.x)},${sy(F, p.y)}`).join("")} className="ga-line" />
            {pts.map((p, i) => <circle key={i} cx={sx(F, p.x)} cy={sy(F, p.y)} r={6} className="ga-pt" onMouseDown={() => setDrag(i)} />)}
          </svg>
          <table className="sim-table" style={{ marginTop: 8 }}>
            <thead><tr><th>Punkt</th><th>{X} ({XU})</th><th>F (N)</th><th /></tr></thead>
            <tbody>
              {pts.map((p, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td><NumIn value={p.x} label={`${X} i punkt ${i + 1}`} onChange={(v) => setPts(pts.map((q, j) => (j === i ? { ...q, x: v } : q)))} /></td>
                  <td><NumIn value={p.y} label={`F i punkt ${i + 1}`} onChange={(v) => setPts(pts.map((q, j) => (j === i ? { ...q, y: v } : q)))} /></td>
                  <td>{pts.length > 2 ? <button type="button" className="link-btn" aria-label={`Slet punkt ${i + 1}`} onClick={() => setPts(pts.filter((_, j) => j !== i))}>×</button> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" className="btn btn--small" style={{ marginTop: 8 }}
            onClick={() => { const l = pts[pts.length - 1]; setPts([...pts, { x: +(l.x + (xs / Math.max(pts.length - 1, 1))).toPrecision(6), y: l.y }]); }}>Tilføj punkt</button>
        </Panel>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Arealet">
            <div className="sim-row">
              <label className="sim-field"><span className="sim-field-label">Fra {X} ({XU})</span>
                <input className="cyc-in" aria-label="Fra" value={s.a} placeholder={fmt(lo, 3)} onChange={(e) => setS((o) => ({ ...o, a: e.target.value }))} /></label>
              <label className="sim-field"><span className="sim-field-label">Til {X} ({XU})</span>
                <input className="cyc-in" aria-label="Til" value={s.b} placeholder={fmt(hi, 3)} onChange={(e) => setS((o) => ({ ...o, b: e.target.value }))} /></label>
            </div>
            {A ? (
              <dl className="sim-kv" style={{ marginTop: 8 }}>
                <dt>{fx ? "Arbejde W = ∫F dx" : "Kraftstød J = ∫F dt"}</dt><dd><strong>{fmt(A.total)} {fx ? "J" : "N·s"}</strong></dd>
                <dt>Over / under aksen</dt><dd>{fmt(A.pos)} / {fmt(A.neg)} {fx ? "J" : "N·s"}</dd>
              </dl>
            ) : <p className="sim-msg">Graf­en skal have mindst to punkter.</p>}
          </Panel>
          <Panel title="Legemet">
            <div className="sim-row">
              <QField label="Masse" sym="m" unit="kg" value={s.m} onChange={(x) => setS((o) => ({ ...o, m: x }))} />
              <QField label={fx ? "Fart før" : "Hastighed før"} sym="v_1" unit="m/s" value={s.v1} onChange={(x) => setS((o) => ({ ...o, v1: x }))} />
            </div>
            {result ? <dl className="sim-kv" style={{ marginTop: 8 }}>{result}</dl> : null}
          </Panel>
        </div>
      </div>
    </div>
  );
}
