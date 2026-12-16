import { useRef, useState } from "react";
import { ArrowDefs, Panel, QField, fmt, svgPoint, usePersisted, useSI } from "./kit";

/*
 * Lederbræt: long straight wires perpendicular to the page (current out • or in ×). A point P shows the total
 * B (vector and size), a selected wire shows the force per metre from the others, and "B = 0 i P" finds the
 * current one wire must carry. Currents are numbers ("5 A") or multiples of I ("2I"); with I the answers
 * come out in units of μ0I/(2πd) and μ0I²/(2πd). A second part: a rectangular loop beside a long wire.
 */

const MU0 = 4 * Math.PI * 1e-7;
type Wire = { id: number; x: number; y: number; I: string; out: boolean };
type State = {
  wires: Wire[]; probe: { x: number; y: number }; d: string;
  loopI: string; loopi: string; loopA: string; loopB: string; loopH: string; loopSame: boolean;
};
const INITIAL: State = {
  wires: [
    { id: 1, x: -2, y: 2, I: "2I", out: true }, { id: 2, x: 2, y: 2, I: "I", out: false },
    { id: 3, x: 2, y: -2, I: "2I", out: true }, { id: 4, x: -2, y: -2, I: "I", out: true },
  ],
  probe: { x: 0, y: 0 }, d: "5 cm",
  loopI: "7 A", loopi: "3 A", loopA: "30 cm", loopB: "30 cm", loopH: "10 cm", loopSame: true,
};
const W = 600, H = 400, CELL = 40, GX = W / CELL / 2, GY = H / CELL / 2;
const toPx = (x: number, y: number) => ({ px: W / 2 + x * CELL, py: H / 2 - y * CELL });
const snap = (v: number) => Math.round(v * 2) / 2;

/** "2I", "−I/2", "5 A", "300 mA" → {sym, v}. */
function parseI(text: string): { sym: boolean; v: number } | null {
  const t = text.trim().replace(/−/g, "-").replace(",", ".").replace(/\s+/g, "");
  let m = t.match(/^([+-]?)(\d*\.?\d*)\*?I(?:\/(\d+(?:\.\d+)?))?$/);
  if (m) return { sym: true, v: (m[1] === "-" ? -1 : 1) * (m[2] ? parseFloat(m[2]) : 1) / (m[3] ? parseFloat(m[3]) : 1) };
  m = t.match(/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(m|k)?A?$/);
  if (m) return { sym: false, v: parseFloat(m[1]) * (m[2] === "m" ? 1e-3 : m[2] === "k" ? 1e3 : 1) };
  return null;
}

export function WiresTool() {
  const [s, setS] = usePersisted<State>("wires", INITIAL);
  const [sel, setSel] = usePersisted<number | null>("wires.sel", 4);
  const [drag, setDrag] = useState<number | "P" | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const d = useSI(s.d, "m").value ?? 0.05;

  const parsed = s.wires.map((w) => ({ ...w, p: parseI(w.I) }));
  const bad = parsed.filter((w) => !w.p);
  const sym = parsed.some((w) => w.p?.sym);
  const mixed = sym && parsed.some((w) => w.p && !w.p.sym);
  const ok = !bad.length && !mixed;
  // q-like mode: μ0/(2π) = 1, I = 1, d = 1
  const k = sym ? 1 : MU0 / (2 * Math.PI), dd = sym ? 1 : d;
  const sgn = (w: { out: boolean }) => (w.out ? 1 : -1);
  const ws = parsed.filter((w) => w.p).map((w) => ({ id: w.id, x: w.x * dd, y: w.y * dd, I: w.p!.v * sgn(w) }));

  /** Field per unit (signed, out = +) current of a wire at (x, y). */
  const unit = (w: { x: number; y: number }, x: number, y: number) => {
    const rx = x - w.x, ry = y - w.y, r2 = rx * rx + ry * ry;
    if (r2 < 1e-18) return null;
    return { Bx: (-k * ry) / r2, By: (k * rx) / r2 };
  };
  const Bat = (x: number, y: number, skip?: number) => ws.reduce((acc, w) => {
    if (w.id === skip || !acc) return acc;
    const u = unit(w, x, y);
    return u ? { Bx: acc.Bx + w.I * u.Bx, By: acc.By + w.I * u.By } : null;
  }, { Bx: 0, By: 0 } as { Bx: number; By: number } | null);

  const P = ok ? Bat(s.probe.x * dd, s.probe.y * dd) : null;
  const selW = ws.find((w) => w.id === sel);
  const fOnSel = selW ? (() => { const b = Bat(selW.x, selW.y, selW.id); return b ? { Fx: -selW.I * b.By, Fy: selW.I * b.Bx } : null; })() : null;
  // the current the selected wire must carry for B = 0 at P
  const zero = selW && ok ? (() => {
    const others = Bat(s.probe.x * dd, s.probe.y * dd, selW.id);
    const u = unit(selW, s.probe.x * dd, s.probe.y * dd);
    if (!others || !u) return null;
    const uu = u.Bx * u.Bx + u.By * u.By;
    const I = -(others.Bx * u.Bx + others.By * u.By) / uu;
    const rest = Math.hypot(others.Bx + I * u.Bx, others.By + I * u.By);
    const scale = Math.hypot(others.Bx, others.By) || 1;
    return { I, possible: rest < 1e-9 * scale };
  })() : null;
  const uB = sym ? "μ₀I/(2πd)" : "T", uF = sym ? "μ₀I²/(2πd)" : "N/m", uI = sym ? "I" : "A";

  const onDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const p = svgPoint(svg.current, e);
    const g = { x: (p.x - W / 2) / CELL, y: (H / 2 - p.y) / CELL };
    if (Math.hypot(s.probe.x - g.x, s.probe.y - g.y) < 0.35) { setDrag("P"); return; }
    const hit = s.wires.find((w) => Math.hypot(w.x - g.x, w.y - g.y) < 0.4);
    if (hit) { setSel(hit.id); setDrag(hit.id); return; }
    const id = Math.max(0, ...s.wires.map((w) => w.id)) + 1;
    setS((o) => ({ ...o, wires: [...o.wires, { id, x: snap(g.x), y: snap(g.y), I: sym ? "I" : "1 A", out: true }] }));
    setSel(id);
  };
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drag === null) return;
    const p = svgPoint(svg.current, e);
    const pos = { x: snap(Math.max(-GX, Math.min(GX, (p.x - W / 2) / CELL))), y: snap(Math.max(-GY, Math.min(GY, (H / 2 - p.y) / CELL))) };
    if (drag === "P") setS((o) => ({ ...o, probe: pos }));
    else setS((o) => ({ ...o, wires: o.wires.map((w) => (w.id === drag ? { ...w, ...pos } : w)) }));
  };
  const setWire = (id: number, patch: Partial<Wire>) => setS((o) => ({ ...o, wires: o.wires.map((w) => (w.id === id ? { ...w, ...patch } : w)) }));

  // ---- loop beside a long wire
  const LI = useSI(s.loopI, "A").value, Li = useSI(s.loopi, "A").value, La = useSI(s.loopA, "m").value;
  const Lb = useSI(s.loopB, "m").value, Lh = useSI(s.loopH, "m").value;
  const loop = LI !== undefined && Li !== undefined && La && Lb && Lh ? (() => {
    const near = (MU0 * LI * Li * La) / (2 * Math.PI * Lh);
    const far = (MU0 * LI * Li * La) / (2 * Math.PI * (Lh + Lb));
    return { near, far, net: near - far };
  })() : null;

  return (
    <div className="sim">
      <p className="sim-lead">
        Klik for at sætte en lang leder vinkelret på papiret, træk for at flytte (også punktet P). Vælg en leder for at
        se kraften på den og den strøm, den skal have, for at feltet i P bliver nul.
      </p>
      <div className="sim-cols">
        <Panel title="Ledere (set ovenfra)">
          <svg ref={svg} className="sim-svg" viewBox={`0 0 ${W} ${H}`} onMouseDown={onDown} onMouseMove={onMove}
            onMouseUp={() => setDrag(null)} onMouseLeave={() => setDrag(null)} role="img" aria-label="Lederbræt">
            <ArrowDefs id="warrow" color="#e0bb65" />
            <ArrowDefs id="wfarrow" color="#56a8f5" />
            {Array.from({ length: 2 * GX + 1 }, (_, i) => <line key={`v${i}`} className="sim-grid" x1={i * CELL} x2={i * CELL} y1={0} y2={H} />)}
            {Array.from({ length: 2 * GY + 1 }, (_, i) => <line key={`h${i}`} className="sim-grid" y1={i * CELL} y2={i * CELL} x1={0} x2={W} />)}
            {parsed.map((w) => {
              const { px, py } = toPx(w.x, w.y);
              return (
                <g key={w.id} className={`wire${sel === w.id ? " is-sel" : ""}`}>
                  <circle cx={px} cy={py} r={13} />
                  {w.out ? <circle cx={px} cy={py} r={3.5} className="wire-dot" />
                    : <path d={`M${px - 6},${py - 6}L${px + 6},${py + 6}M${px + 6},${py - 6}L${px - 6},${py + 6}`} className="wire-x" />}
                  <text x={px + 16} y={py - 12} className="wire-label">{w.id}: {w.I}</text>
                </g>
              );
            })}
            {(() => {
              const { px, py } = toPx(s.probe.x, s.probe.y);
              const m = P ? Math.hypot(P.Bx, P.By) : 0;
              return (
                <g className="chg-probe">
                  {P && m > 1e-15 ? <line x1={px} y1={py} x2={px + (44 * P.Bx) / m} y2={py - (44 * P.By) / m} className="chg-E" markerEnd="url(#warrow)" /> : null}
                  <circle cx={px} cy={py} r={6} /><text x={px + 9} y={py + 16}>P</text>
                </g>
              );
            })()}
            {selW && fOnSel ? (() => {
              const m = Math.hypot(fOnSel.Fx, fOnSel.Fy), c = toPx(selW.x / dd, selW.y / dd);
              return m ? <line x1={c.px} y1={c.py} x2={c.px + (44 * fOnSel.Fx) / m} y2={c.py - (44 * fOnSel.Fy) / m} className="chg-F" markerEnd="url(#wfarrow)" /> : null;
            })() : null}
          </svg>
          <div className="sim-row" style={{ marginTop: 8 }}>
            <QField label="Gitterafstand" sym="d" unit="m" value={s.d} onChange={(v) => setS((o) => ({ ...o, d: v }))} width={8} />
            <span className="sim-hint">• strøm ud af papiret, × ind i papiret. Feltet går mod uret om en strøm ud af papiret.</span>
          </div>
        </Panel>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Ledere">
            <table className="sim-table">
              <thead><tr><th>Leder</th><th>Strøm</th><th>Retning</th><th>x, y (d)</th><th /></tr></thead>
              <tbody>
                {s.wires.map((w) => (
                  <tr key={w.id} className={sel === w.id ? "is-sel" : ""} onClick={() => setSel(w.id)}>
                    <td>{w.id}</td>
                    <td><input className="cyc-in" value={w.I} aria-label={`Strøm i leder ${w.id}`} onChange={(e) => setWire(w.id, { I: e.target.value })} /></td>
                    <td>
                      <div className="sim-tabs">
                        <button type="button" className={w.out ? "is-on" : ""} onClick={() => setWire(w.id, { out: true })}>• ud</button>
                        <button type="button" className={!w.out ? "is-on" : ""} onClick={() => setWire(w.id, { out: false })}>× ind</button>
                      </div>
                    </td>
                    <td>{fmt(w.x, 3)}, {fmt(w.y, 3)}</td>
                    <td><button type="button" className="link-btn" aria-label={`Slet leder ${w.id}`}
                      onClick={(e) => { e.stopPropagation(); setS((o) => ({ ...o, wires: o.wires.filter((x) => x.id !== w.id) })); }}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {bad.length ? <p className="sim-msg sim-msg--bad">Kunne ikke læse {bad.map((b) => `'${b.I}'`).join(", ")} – skriv fx 5 A eller 2I.</p> : null}
            {mixed ? <p className="sim-msg sim-msg--bad">Bland ikke tal og I – skriv alle strømme som tal eller alle som multipla af I.</p> : null}
          </Panel>
          {ok && P ? (
            <Panel title="Feltet i P">
              <dl className="sim-kv">
                <dt>|B|</dt><dd>{fmt(Math.hypot(P.Bx, P.By))} {uB}</dd>
                <dt>B<sub>x</sub>, B<sub>y</sub></dt><dd>{fmt(P.Bx)}, {fmt(P.By)} {uB}</dd>
                <dt>Retning</dt><dd>{Math.hypot(P.Bx, P.By) < 1e-15 ? "feltet er nul" : `${fmt(Math.atan2(P.By, P.Bx) * 180 / Math.PI, 3)}° fra +x`}</dd>
              </dl>
            </Panel>
          ) : null}
          {ok && selW ? (
            <Panel title={`Leder ${selW.id}`}>
              <dl className="sim-kv">
                {fOnSel ? <><dt>Kraft pr. meter fra de andre</dt><dd>{fmt(Math.hypot(fOnSel.Fx, fOnSel.Fy))} {uF}</dd>
                  <dt>Retning</dt><dd>{Math.hypot(fOnSel.Fx, fOnSel.Fy) ? `${fmt(Math.atan2(fOnSel.Fy, fOnSel.Fx) * 180 / Math.PI, 3)}° fra +x` : "ingen kraft"}</dd></> : null}
                {zero ? <><dt>Strøm for B = 0 i P</dt>
                  <dd>{zero.possible ? `${fmt(Math.abs(zero.I))} ${uI} ${zero.I >= 0 ? "ud af" : "ind i"} papiret` : "umuligt – feltet fra de andre står ikke vinkelret på retningen til lederen"}</dd></> : null}
              </dl>
            </Panel>
          ) : null}
        </div>
      </div>

      <Panel title="Sløjfe ved en lang leder (i samme plan)">
        <div className="sim-row">
          <QField label="Strøm i den lange leder" sym="I" unit="A" value={s.loopI} onChange={(v) => setS((o) => ({ ...o, loopI: v }))} />
          <QField label="Strøm i sløjfen" sym="i" unit="A" value={s.loopi} onChange={(v) => setS((o) => ({ ...o, loopi: v }))} />
          <QField label="Sidelængde parallel med lederen" sym="a" unit="m" value={s.loopA} onChange={(v) => setS((o) => ({ ...o, loopA: v }))} />
          <QField label="Sidelængde vinkelret på lederen" sym="b" unit="m" value={s.loopB} onChange={(v) => setS((o) => ({ ...o, loopB: v }))} />
          <QField label="Afstand til nærmeste side" sym="h" unit="m" value={s.loopH} onChange={(v) => setS((o) => ({ ...o, loopH: v }))} />
          <label className="sim-field"><span className="sim-field-label">Nærmeste side har strømmen</span>
            <select className="sim-select" value={s.loopSame ? "same" : "opp"} onChange={(e) => setS((o) => ({ ...o, loopSame: e.target.value === "same" }))}>
              <option value="same">samme retning som I</option><option value="opp">modsat I</option>
            </select></label>
        </div>
        {loop ? (
          <dl className="sim-kv" style={{ marginTop: 10 }}>
            <dt>Nærmeste side: μ₀Iia/(2πh)</dt><dd>{fmt(loop.near)} N ({s.loopSame ? "tiltrækkes" : "frastødes"})</dd>
            <dt>Fjerneste side: μ₀Iia/(2π(h+b))</dt><dd>{fmt(loop.far)} N ({s.loopSame ? "frastødes" : "tiltrækkes"})</dd>
            <dt>De to andre sider</dt><dd>ophæver hinanden</dd>
            <dt>Samlet kraft</dt><dd>{fmt(loop.net)} N {s.loopSame ? "mod lederen" : "væk fra lederen"}</dd>
          </dl>
        ) : null}
      </Panel>
    </div>
  );
}
