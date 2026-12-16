import { useMemo, useRef, useState } from "react";
import { ArrowDefs, Panel, QField, fmt, svgPoint, usePersisted, useSI } from "./kit";

/*
 * Ladningsbræt: point charges on a grid. A probe point P shows the field (vector and components), the
 * potential and the force on a test charge; a selected charge shows the net force on it; the system's
 * potential energy is the sum over pairs. Charges are numbers ("2 nC") or multiples of q ("−2q"): with q the
 * answers come out in units of kq/d², kq/d, kq²/d² and kq²/d (d = the grid spacing).
 */

const K = 8.99e9;
type Q = { id: number; x: number; y: number; q: string };
type State = { charges: Q[]; probe: { x: number; y: number }; d: string; testQ: string; lines: boolean; arrows: boolean };

const INITIAL: State = {
  charges: [{ id: 1, x: -2, y: 0, q: "+q" }, { id: 2, x: 2, y: 0, q: "-q" }],
  probe: { x: 0, y: 2 }, d: "1 cm", testQ: "+q", lines: true, arrows: false,
};
const W = 640, H = 440, CELL = 40; // px per grid square
const GX = W / CELL / 2, GY = H / CELL / 2;
const toPx = (x: number, y: number) => ({ px: W / 2 + x * CELL, py: H / 2 - y * CELL });
const toGrid = (px: number, py: number) => ({ x: (px - W / 2) / CELL, y: (H / 2 - py) / CELL });
const snap = (v: number) => Math.round(v * 2) / 2;

/** "−2q", "q/2", "2,5 nC", "-3 µC" → {sym: true, v: −2} or {sym: false, v: −3e-6}. */
function parseCharge(text: string): { sym: boolean; v: number } | null {
  const t = text.trim().replace(/−/g, "-").replace(",", ".").replace(/\s+/g, "");
  let m = t.match(/^([+-]?)(\d*\.?\d*)(?:\*)?q(?:\/(\d+(?:\.\d+)?))?$/i);
  if (m) {
    const n = m[2] ? parseFloat(m[2]) : 1;
    return { sym: true, v: (m[1] === "-" ? -1 : 1) * n / (m[3] ? parseFloat(m[3]) : 1) };
  }
  m = t.match(/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(p|n|µ|u|m)?C$/i);
  if (m) {
    const f = { p: 1e-12, n: 1e-9, µ: 1e-6, u: 1e-6, m: 1e-3 }[(m[2] ?? "") as "p"] ?? 1;
    return { sym: false, v: parseFloat(m[1]) * f };
  }
  m = t.match(/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)$/);
  return m ? { sym: false, v: parseFloat(m[1]) } : null;
}

export function ChargesTool() {
  const [s, setS] = usePersisted<State>("charges", INITIAL);
  const [sel, setSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | "P" | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const { value: dSI, error: dErr } = useSI(s.d, "m");
  const d = dSI && dSI > 0 ? dSI : 0.01;

  const parsed = s.charges.map((c) => ({ ...c, p: parseCharge(c.q) }));
  const bad = parsed.filter((c) => !c.p);
  const symMode = parsed.some((c) => c.p?.sym);
  const mixed = symMode && parsed.some((c) => c.p && !c.p.sym);
  const test = parseCharge(s.testQ);
  const ok = !bad.length && !mixed;
  // in q-mode compute with k = q = d = 1 and label the units; else SI
  const kk = symMode ? 1 : K, dd = symMode ? 1 : d;
  const pts = parsed.filter((c) => c.p).map((c) => ({ id: c.id, x: c.x * dd, y: c.y * dd, q: c.p!.v }));

  const fieldAt = (x: number, y: number) => {
    let Ex = 0, Ey = 0, V = 0;
    for (const c of pts) {
      const rx = x - c.x, ry = y - c.y, r2 = rx * rx + ry * ry;
      if (r2 < 1e-18) return null;
      const r = Math.sqrt(r2);
      Ex += (kk * c.q * rx) / (r2 * r); Ey += (kk * c.q * ry) / (r2 * r); V += (kk * c.q) / r;
    }
    return { Ex, Ey, V };
  };
  const P = ok ? fieldAt(s.probe.x * dd, s.probe.y * dd) : null;
  const selC = pts.find((c) => c.id === sel);
  const forceOn = selC ? pts.filter((c) => c.id !== selC.id).reduce((acc, c) => {
    const rx = selC.x - c.x, ry = selC.y - c.y, r2 = rx * rx + ry * ry, r = Math.sqrt(r2);
    const f = (kk * c.q * selC.q) / (r2 * r);
    return { Fx: acc.Fx + f * rx, Fy: acc.Fy + f * ry };
  }, { Fx: 0, Fy: 0 }) : null;
  let U = 0;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    U += (kk * pts[i].q * pts[j].q) / Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
  }
  const tq = test ? (symMode === test.sym ? test.v : null) : null;

  const unitE = symMode ? "kq/d²" : "N/C", unitV = symMode ? "kq/d" : "V", unitF = symMode ? "kq²/d²" : "N", unitU = symMode ? "kq²/d" : "J";

  // ---- field lines from positive charges (or into negative ones if all are negative)
  const lines = useMemo(() => {
    if (!s.lines || !ok || !pts.length) return [];
    const srcs = pts.some((c) => c.q > 0) ? pts.filter((c) => c.q > 0) : pts;
    const dir = pts.some((c) => c.q > 0) ? 1 : -1;
    const out: string[] = [];
    const n = 14;
    for (const c of srcs) {
      const count = Math.max(6, Math.round(n * Math.min(3, Math.abs(c.q) / Math.max(...srcs.map((x) => Math.abs(x.q))))));
      for (let k = 0; k < count; k++) {
        const a = (2 * Math.PI * k) / count;
        let x = c.x + 0.25 * dd * Math.cos(a), y = c.y + 0.25 * dd * Math.sin(a);
        const path: string[] = [];
        for (let i = 0; i < 600; i++) {
          const { px, py } = toPx(x / dd, y / dd);
          path.push(`${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`);
          const f = fieldAt(x, y);
          if (!f) break;
          const m = Math.hypot(f.Ex, f.Ey) || 1;
          const h = 0.06 * dd;
          // midpoint step along the field
          const mx = x + (dir * h * f.Ex) / m / 2, my = y + (dir * h * f.Ey) / m / 2;
          const f2 = fieldAt(mx, my);
          if (!f2) break;
          const m2 = Math.hypot(f2.Ex, f2.Ey) || 1;
          x += (dir * h * f2.Ex) / m2; y += (dir * h * f2.Ey) / m2;
          if (Math.abs(x / dd) > GX + 1 || Math.abs(y / dd) > GY + 1) break;
          if (pts.some((o) => o.id !== c.id && Math.hypot(x - o.x, y - o.y) < 0.2 * dd)) break;
        }
        out.push(path.join(""));
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(pts), s.lines, ok, dd]);

  const onDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const pt = svgPoint(svg.current, e);
    const g = toGrid(pt.x, pt.y);
    const hit = s.charges.find((c) => Math.hypot(c.x - g.x, c.y - g.y) < 0.35);
    if (Math.hypot(s.probe.x - g.x, s.probe.y - g.y) < 0.35) { setDrag("P"); return; }
    if (hit) { setSel(hit.id); setDrag(hit.id); return; }
    // empty spot: a new charge (same kind of value as the others)
    const id = Math.max(0, ...s.charges.map((c) => c.id)) + 1;
    setS((o) => ({ ...o, charges: [...o.charges, { id, x: snap(g.x), y: snap(g.y), q: symMode || !o.charges.length ? "+q" : "+1 nC" }] }));
    setSel(id);
  };
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drag === null) return;
    const pt = svgPoint(svg.current, e);
    const g = toGrid(pt.x, pt.y);
    const pos = { x: snap(Math.max(-GX, Math.min(GX, g.x))), y: snap(Math.max(-GY, Math.min(GY, g.y))) };
    if (drag === "P") setS((o) => ({ ...o, probe: pos }));
    else setS((o) => ({ ...o, charges: o.charges.map((c) => (c.id === drag ? { ...c, ...pos } : c)) }));
  };
  const template = (charges: Omit<Q, "id">[], probe: { x: number; y: number }) =>
    setS((o) => ({ ...o, charges: charges.map((c, i) => ({ ...c, id: i + 1 })), probe }));
  const h3 = Math.sqrt(3);

  return (
    <div className="sim">
      <p className="sim-lead">
        Klik for at sætte en ladning, træk for at flytte (både ladninger og punktet P). Skriv ladningen som et tal (2 nC,
        −3 µC) eller som et multiplum af q (q, −2q) – så kommer svarene i enheder af k, q og gitterafstanden d.
      </p>
      <div className="sim-row">
        <button type="button" className="btn btn--small" onClick={() => template([{ x: -2, y: 0, q: "+q" }, { x: 2, y: 0, q: "-q" }], { x: 0, y: 2 })}>Dipol</button>
        <button type="button" className="btn btn--small" onClick={() => template([{ x: -2, y: 0, q: "+q" }, { x: 2, y: 0, q: "+q" }], { x: 0, y: 2 })}>To ens ladninger</button>
        <button type="button" className="btn btn--small" onClick={() => template(
          [{ x: 0, y: 2 * h3 / 3 * 2, q: "+q" }, { x: -2, y: -2 * h3 / 3, q: "+q" }, { x: 2, y: -2 * h3 / 3, q: "-q" }], { x: 0, y: 0 })}>Ligesidet trekant</button>
        <button type="button" className="btn btn--small" onClick={() => template(
          [{ x: 2, y: 0, q: "+q" }, { x: -2, y: 0, q: "+q" }, { x: 0, y: 2, q: "-q" }, { x: 0, y: -2, q: "-q" }], { x: 0, y: 0 })}>Kvadrat ±q</button>
        <button type="button" className="btn btn--small" onClick={() => template([], { x: 0, y: 0 })}>Tøm</button>
      </div>
      <div className="sim-cols">
        <Panel title="Bræt" actions={
          <div className="sim-row">
            <label className="sim-check"><input type="checkbox" checked={s.lines} onChange={(e) => setS((o) => ({ ...o, lines: e.target.checked }))} />Feltlinjer</label>
            <label className="sim-check"><input type="checkbox" checked={s.arrows} onChange={(e) => setS((o) => ({ ...o, arrows: e.target.checked }))} />Feltpile</label>
          </div>
        }>
          <svg ref={svg} className="sim-svg" viewBox={`0 0 ${W} ${H}`} onMouseDown={onDown} onMouseMove={onMove}
            onMouseUp={() => setDrag(null)} onMouseLeave={() => setDrag(null)} role="img" aria-label="Ladningsbræt">
            <ArrowDefs id="carrow" color="#e0bb65" />
            <ArrowDefs id="farrow" color="#56a8f5" />
            {Array.from({ length: 2 * GX + 1 }, (_, i) => <line key={`v${i}`} className="sim-grid" x1={i * CELL} x2={i * CELL} y1={0} y2={H} />)}
            {Array.from({ length: 2 * GY + 1 }, (_, i) => <line key={`h${i}`} className="sim-grid" y1={i * CELL} y2={i * CELL} x1={0} x2={W} />)}
            <line className="sim-axis" x1={0} x2={W} y1={H / 2} y2={H / 2} opacity={0.5} />
            <line className="sim-axis" y1={0} y2={H} x1={W / 2} x2={W / 2} opacity={0.5} />
            {lines.map((d, i) => <path key={i} d={d} className="chg-line" />)}
            {s.arrows && ok ? Array.from({ length: (2 * GX - 1) * (2 * GY - 1) }, (_, i) => {
              const gx = (i % (2 * GX - 1)) - GX + 1, gy = Math.floor(i / (2 * GX - 1)) - GY + 1;
              const f = fieldAt(gx * dd, gy * dd);
              if (!f) return null;
              const m = Math.hypot(f.Ex, f.Ey);
              if (!m) return null;
              const { px, py } = toPx(gx, gy);
              return <line key={i} x1={px - (8 * f.Ex) / m} y1={py + (8 * f.Ey) / m} x2={px + (8 * f.Ex) / m} y2={py - (8 * f.Ey) / m}
                className="chg-arrow" markerEnd="url(#carrow)" />;
            }) : null}
            {parsed.map((c) => {
              const { px, py } = toPx(c.x, c.y);
              const pos = (c.p?.v ?? 0) >= 0;
              return (
                <g key={c.id} className={`chg-q${pos ? " is-pos" : " is-neg"}${sel === c.id ? " is-sel" : ""}`}>
                  <circle cx={px} cy={py} r={13} />
                  <text x={px} y={py + 5} textAnchor="middle">{pos ? "+" : "−"}</text>
                  <text className="chg-label" x={px + 16} y={py - 12}>{c.q}</text>
                </g>
              );
            })}
            {(() => {
              const { px, py } = toPx(s.probe.x, s.probe.y);
              const m = P ? Math.hypot(P.Ex, P.Ey) : 0;
              return (
                <g className="chg-probe">
                  {P && m ? <line x1={px} y1={py} x2={px + (40 * P.Ex) / m} y2={py - (40 * P.Ey) / m} className="chg-E" markerEnd="url(#carrow)" /> : null}
                  {selC && forceOn ? (() => {
                    const fm = Math.hypot(forceOn.Fx, forceOn.Fy);
                    const c = toPx(selC.x / dd, selC.y / dd);
                    return fm ? <line x1={c.px} y1={c.py} x2={c.px + (44 * forceOn.Fx) / fm} y2={c.py - (44 * forceOn.Fy) / fm} className="chg-F" markerEnd="url(#farrow)" /> : null;
                  })() : null}
                  <circle cx={px} cy={py} r={6} />
                  <text x={px + 9} y={py + 16}>P</text>
                </g>
              );
            })()}
          </svg>
          <div className="sim-row" style={{ marginTop: 8 }}>
            <QField label="Gitterafstand" sym="d" unit="m" value={s.d} onChange={(v) => setS((o) => ({ ...o, d: v }))} width={8} />
            <label className="sim-field"><span className="sim-field-label">Prøveladning i P</span>
              <span className="sim-field-row"><input value={s.testQ} onChange={(e) => setS((o) => ({ ...o, testQ: e.target.value }))} aria-label="Prøveladning i P" style={{ width: "9ch" }} /></span>
            </label>
            <span className="sim-hint">P = ({fmt(s.probe.x, 3)}; {fmt(s.probe.y, 3)}) d</span>
          </div>
          {dErr ? <p className="sim-msg sim-msg--bad">{dErr}</p> : null}
        </Panel>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Ladninger">
            <table className="sim-table">
              <thead><tr><th>Ladning</th><th>x (d)</th><th>y (d)</th><th /></tr></thead>
              <tbody>
                {s.charges.map((c) => (
                  <tr key={c.id} className={sel === c.id ? "is-sel" : ""} onClick={() => setSel(c.id)}>
                    <td><input className="cyc-in" value={c.q} aria-label={`Ladning ${c.id}`}
                      onChange={(e) => setS((o) => ({ ...o, charges: o.charges.map((x) => (x.id === c.id ? { ...x, q: e.target.value } : x)) }))} /></td>
                    <td>{fmt(c.x, 3)}</td><td>{fmt(c.y, 3)}</td>
                    <td><button type="button" className="link-btn" aria-label={`Slet ladning ${c.id}`}
                      onClick={(e) => { e.stopPropagation(); setS((o) => ({ ...o, charges: o.charges.filter((x) => x.id !== c.id) })); }}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {bad.length ? <p className="sim-msg sim-msg--bad">Kunne ikke læse {bad.map((b) => `'${b.q}'`).join(", ")} – skriv fx 2 nC, −3 µC eller −2q.</p> : null}
            {mixed ? <p className="sim-msg sim-msg--bad">Bland ikke tal og q – skriv alle som tal eller alle som multipla af q.</p> : null}
          </Panel>
          {ok ? (
            <Panel title="I punktet P">
              <dl className="sim-kv">
                <dt>Felt E</dt><dd>{P ? `${fmt(Math.hypot(P.Ex, P.Ey))} ${unitE}` : "– (P ligger på en ladning)"}</dd>
                {P ? <><dt>E<sub>x</sub>, E<sub>y</sub></dt><dd>{fmt(P.Ex)}, {fmt(P.Ey)} {unitE}</dd>
                  <dt>Retning</dt><dd>{Math.hypot(P.Ex, P.Ey) < 1e-12 * Math.max(1, Math.abs(P.V)) ? "feltet er nul" : `${fmt(Math.atan2(P.Ey, P.Ex) * 180 / Math.PI, 3)}° fra +x`}</dd>
                  <dt>Potential V</dt><dd>{fmt(P.V)} {unitV}</dd></> : null}
                {P && tq !== null ? <><dt>Kraft på prøveladningen</dt><dd>{fmt(tq * Math.hypot(P.Ex, P.Ey))} {unitF}</dd>
                  <dt>Potentiel energi qV</dt><dd>{fmt(tq * P.V)} {unitU}</dd></> : null}
              </dl>
              {test && tq === null ? <p className="sim-hint">Prøveladningen skal skrives på samme måde som de andre (tal eller q).</p> : null}
            </Panel>
          ) : null}
          {ok && selC && forceOn ? (
            <Panel title={`Kraft på ladningen ${s.charges.find((c) => c.id === sel)?.q}`}>
              <dl className="sim-kv">
                <dt>|F|</dt><dd>{fmt(Math.hypot(forceOn.Fx, forceOn.Fy))} {unitF}</dd>
                <dt>F<sub>x</sub>, F<sub>y</sub></dt><dd>{fmt(forceOn.Fx)}, {fmt(forceOn.Fy)} {unitF}</dd>
                <dt>Retning</dt><dd>{Math.hypot(forceOn.Fx, forceOn.Fy) ? `${fmt(Math.atan2(forceOn.Fy, forceOn.Fx) * 180 / Math.PI, 3)}° fra +x` : "ingen kraft"}</dd>
              </dl>
            </Panel>
          ) : null}
          {ok && pts.length > 1 ? (
            <Panel title="Hele systemet">
              <dl className="sim-kv"><dt>Potentiel energi (alle par)</dt><dd>{fmt(U)} {unitU}</dd></dl>
              <p className="sim-hint">Arbejdet for at samle ladningerne fra uendelig afstand.</p>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
