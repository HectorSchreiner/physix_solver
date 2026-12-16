import { Fragment, useMemo, useRef, useState } from "react";
import { ArrowDefs, Panel, QField, fmt, svgPoint, usePersisted, useSI } from "./kit";

/*
 * Feltområder og partikelbane: rectangles with a uniform magnetic field into/out of the page (and, if
 * wanted, an electric field in the plane). Launch a charged particle and follow its path: radius and
 * period in each region (exact formulas), and where/when it leaves (stepped with the Boris method – a
 * fixed, deterministic scheme that keeps the speed in a pure magnetic field).
 */

type Region = { id: number; x: number; y: number; w: number; h: number; B: string; out: boolean; Ex: string; Ey: string };
type State = {
  width: string; regions: Region[];
  preset: string; q: string; m: string; v: string; angle: string; start: { x: number; y: number };
};
const PARTICLES: Record<string, { label: string; q: string; m: string }> = {
  proton: { label: "Proton", q: "1.602e-19 C", m: "1.673e-27 kg" },
  electron: { label: "Elektron", q: "-1.602e-19 C", m: "9.109e-31 kg" },
  alpha: { label: "Alfapartikel", q: "3.204e-19 C", m: "6.645e-27 kg" },
  cl: { label: "Cl⁻-ion (35 u)", q: "-1.602e-19 C", m: "5.8135e-26 kg" },
  custom: { label: "Anden", q: "", m: "" },
};
const INITIAL: State = {
  width: "20 cm",
  regions: [{ id: 1, x: 0.3, y: 0.15, w: 0.4, h: 0.7, B: "1 T", out: false, Ex: "", Ey: "" }],
  preset: "cl", q: PARTICLES.cl.q, m: PARTICLES.cl.m, v: "2.76e4 m/s", angle: "0°", start: { x: 0.05, y: 0.5 },
};
const W = 640, H = 440;

export function MagRegionsTool() {
  const [s, setS] = usePersisted<State>("magregions", INITIAL);
  const [sel, setSel] = useState<number | null>(s.regions[0]?.id ?? null);
  const [draw, setDraw] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [dragStart, setDragStart] = useState(false);
  const svg = useRef<SVGSVGElement>(null);

  const width = useSI(s.width, "m").value ?? 0.2;
  const q = useSI(s.q, "C").value, m = useSI(s.m, "kg").value, v = useSI(s.v, "m/s").value;
  const ang = useSI(s.angle, "rad").value ?? 0;
  const height = (width * H) / W;
  // field values of all regions (parsed one by one through child components would be heavy; parse locally)
  const fields = s.regions.map((r) => ({ ...r, Bv: parseT(r.B) * (r.out ? 1 : -1), Exv: parseVm(r.Ex), Eyv: parseVm(r.Ey) }));

  const sim = useMemo(() => {
    if (!q || !m || !v) return null;
    const inside = (x: number, y: number) => fields.find((r) => x >= r.x * width && x <= (r.x + r.w) * width && y >= r.y * height && y <= (r.y + r.h) * height);
    const Bmax = Math.max(0, ...fields.map((r) => Math.abs(r.Bv)));
    const Tc = Bmax ? (2 * Math.PI * m) / (Math.abs(q) * Bmax) : Infinity;
    const dt = Math.min(Tc / 720, width / (v * 3000));
    let x = s.start.x * width, y = s.start.y * height, vx = v * Math.cos(ang), vy = v * Math.sin(ang), t = 0;
    const path: [number, number][] = [[x, y]];
    const visits: { id: number; tIn: number; tOut?: number; x?: number; y?: number; vx?: number; vy?: number }[] = [];
    let cur: number | null = inside(x, y)?.id ?? null;
    if (cur !== null) visits.push({ id: cur, tIn: 0 });
    let exit: { x: number; y: number; t: number; vx: number; vy: number } | null = null;
    for (let i = 0; i < 400000; i++) {
      const r = inside(x, y);
      const B = r?.Bv ?? 0, Ex = r?.Exv ?? 0, Ey = r?.Eyv ?? 0;
      // Boris: half E kick, B rotation, half E kick
      const qm = q / m;
      let ux = vx + (qm * Ex * dt) / 2, uy = vy + (qm * Ey * dt) / 2;
      const tz = (qm * B * dt) / 2, sz = (2 * tz) / (1 + tz * tz);
      const px = ux + uy * tz, py = uy - ux * tz;
      ux += py * sz; uy -= px * sz;
      vx = ux + (qm * Ex * dt) / 2; vy = uy + (qm * Ey * dt) / 2;
      x += vx * dt; y += vy * dt; t += dt;
      if (i % 4 === 0) path.push([x, y]);
      const now = inside(x, y)?.id ?? null;
      if (now !== cur) {
        if (cur !== null) Object.assign(visits[visits.length - 1], { tOut: t, x, y, vx, vy });
        if (now !== null) visits.push({ id: now, tIn: t });
        cur = now;
      }
      if (x < 0 || x > width || y < 0 || y > height) { exit = { x, y, t, vx, vy }; break; }
    }
    path.push([x, y]);
    return { path, visits, exit, end: { x, y, vx, vy, t } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, m, v, ang, width, height, s.start.x, s.start.y, JSON.stringify(fields)]);

  const toPx = (x: number, y: number) => ({ px: (x / width) * W, py: H - (y / height) * H });
  const frac = (e: React.MouseEvent) => { const p = svgPoint(svg.current, e); return { x: p.x / W, y: 1 - p.y / H }; };
  const onDown = (e: React.MouseEvent) => {
    const f = frac(e);
    if (Math.hypot((f.x - s.start.x) * W, (f.y - s.start.y) * H) < 12) { setDragStart(true); return; }
    const hit = s.regions.find((r) => f.x >= r.x && f.x <= r.x + r.w && f.y >= r.y && f.y <= r.y + r.h);
    if (hit) { setSel(hit.id); return; }
    setDraw({ x0: f.x, y0: f.y, x1: f.x, y1: f.y });
  };
  const onMove = (e: React.MouseEvent) => {
    const f = frac(e);
    if (dragStart) setS((o) => ({ ...o, start: { x: Math.max(0, Math.min(1, f.x)), y: Math.max(0, Math.min(1, f.y)) } }));
    else if (draw) setDraw({ ...draw, x1: f.x, y1: f.y });
  };
  const onUp = () => {
    setDragStart(false);
    if (draw && Math.abs(draw.x1 - draw.x0) > 0.03 && Math.abs(draw.y1 - draw.y0) > 0.03) {
      const id = Math.max(0, ...s.regions.map((r) => r.id)) + 1;
      const r: Region = { id, x: Math.min(draw.x0, draw.x1), y: Math.min(draw.y0, draw.y1), w: Math.abs(draw.x1 - draw.x0), h: Math.abs(draw.y1 - draw.y0),
        B: "0.5 T", out: false, Ex: "", Ey: "" };
      setS((o) => ({ ...o, regions: [...o.regions, r] }));
      setSel(id);
    }
    setDraw(null);
  };
  const setRegion = (id: number, patch: Partial<Region>) => setS((o) => ({ ...o, regions: o.regions.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  const selR = s.regions.find((r) => r.id === sel);
  const d = sim?.path.map(([x, y], i) => { const p = toPx(x, y); return `${i ? "L" : "M"}${p.px.toFixed(1)},${p.py.toFixed(1)}`; }).join("") ?? "";
  const st = toPx(s.start.x * width, s.start.y * height);
  const dirOf = (B: number) => (q === undefined ? "" : q * B > 0 ? "med uret" : "mod uret");

  return (
    <div className="sim">
      <p className="sim-lead">
        Træk et rektangel op for at lave et felt-område, og klik på et område for at sætte feltet. Træk partiklens
        startpunkt (den hvide prik). Retningen er vinklen fra vandret (0° = mod højre, 90° = opad).
      </p>
      <div className="sim-cols">
        <Panel title="Område">
          <svg ref={svg} className="sim-svg" viewBox={`0 0 ${W} ${H}`} onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp}
            onMouseLeave={onUp} role="img" aria-label="Felt-områder og bane">
            <ArrowDefs id="marrow" color="#dfe1e5" />
            <defs>
              <pattern id="bin" width="22" height="22" patternUnits="userSpaceOnUse"><text x="6" y="16" className="mag-sym">×</text></pattern>
              <pattern id="bout" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="2.2" className="mag-dot" /></pattern>
            </defs>
            {fields.map((r) => {
              const a = toPx(r.x * width, (r.y + r.h) * height);
              return (
                <g key={r.id} className={`mag-region${sel === r.id ? " is-sel" : ""}`}>
                  <rect x={a.px} y={a.py} width={r.w * W} height={r.h * H} fill={r.Bv ? `url(#${r.out ? "bout" : "bin"})` : "none"} />
                  <rect x={a.px} y={a.py} width={r.w * W} height={r.h * H} className="mag-frame" />
                  <text x={a.px + 6} y={a.py + 16} className="mag-label">B = {r.B || "0"} {r.out ? "ud" : "ind"}{r.Exv || r.Eyv ? " + E" : ""}</text>
                </g>
              );
            })}
            {draw ? <rect className="mag-draw" x={Math.min(draw.x0, draw.x1) * W} y={(1 - Math.max(draw.y0, draw.y1)) * H}
              width={Math.abs(draw.x1 - draw.x0) * W} height={Math.abs(draw.y1 - draw.y0) * H} /> : null}
            <path d={d} className="mag-path" />
            <line x1={st.px} y1={st.py} x2={st.px + 30 * Math.cos(ang)} y2={st.py - 30 * Math.sin(ang)} stroke="#dfe1e5" strokeWidth={2} markerEnd="url(#marrow)" />
            <circle cx={st.px} cy={st.py} r={6} className="mag-start" />
            {sim?.exit ? (() => { const p = toPx(sim.exit.x, sim.exit.y); return <circle cx={p.px} cy={p.py} r={5} className="mag-exit" />; })() : null}
          </svg>
          <div className="sim-row" style={{ marginTop: 8 }}>
            <QField label="Områdets bredde" unit="m" value={s.width} onChange={(w) => setS((o) => ({ ...o, width: w }))} width={8} />
            <span className="sim-hint">Højde: {fmt(height)} m · × = ind i planet, • = ud af planet</span>
          </div>
        </Panel>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Partikel">
            <div className="sim-row">
              <label className="sim-field"><span className="sim-field-label">Partikel</span>
                <select className="sim-select" value={s.preset} onChange={(e) => {
                  const k = e.target.value; const p = PARTICLES[k];
                  setS((o) => ({ ...o, preset: k, ...(k !== "custom" ? { q: p.q, m: p.m } : {}) }));
                }}>
                  {Object.entries(PARTICLES).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
                </select>
              </label>
              <QField label="Ladning" sym="q" unit="C" value={s.q} onChange={(x) => setS((o) => ({ ...o, q: x, preset: "custom" }))} />
              <QField label="Masse" sym="m" unit="kg" value={s.m} onChange={(x) => setS((o) => ({ ...o, m: x, preset: "custom" }))} />
              <QField label="Fart" sym="v" unit="m/s" value={s.v} onChange={(x) => setS((o) => ({ ...o, v: x }))} />
              <QField label="Retning" sym="\theta" unit="°" value={s.angle} onChange={(x) => setS((o) => ({ ...o, angle: x }))} width={6} />
            </div>
          </Panel>
          {selR ? (
            <Panel title={`Område ${selR.id}`} actions={
              <button type="button" className="link-btn" onClick={() => { setS((o) => ({ ...o, regions: o.regions.filter((r) => r.id !== selR.id) })); setSel(null); }}>Slet</button>
            }>
              <div className="sim-row">
                <QField label="Magnetfelt" sym="B" unit="T" value={selR.B} onChange={(x) => setRegion(selR.id, { B: x })} />
                <div className="sim-tabs" role="group" aria-label="Feltets retning">
                  <button type="button" className={!selR.out ? "is-on" : ""} onClick={() => setRegion(selR.id, { out: false })}>× ind</button>
                  <button type="button" className={selR.out ? "is-on" : ""} onClick={() => setRegion(selR.id, { out: true })}>• ud</button>
                </div>
                <QField label="E vandret" sym="E_x" unit="V/m" value={selR.Ex} onChange={(x) => setRegion(selR.id, { Ex: x })} placeholder="0" />
                <QField label="E lodret" sym="E_y" unit="V/m" value={selR.Ey} onChange={(x) => setRegion(selR.id, { Ey: x })} placeholder="0" />
              </div>
              {q && m && v && parseT(selR.B) ? (
                <dl className="sim-kv" style={{ marginTop: 8 }}>
                  <dt>Radius r = mv/(|q|B)</dt><dd>{fmt((m * v) / (Math.abs(q) * parseT(selR.B)))} m</dd>
                  <dt>Omløbstid T = 2πm/(|q|B)</dt><dd>{fmt((2 * Math.PI * m) / (Math.abs(q) * parseT(selR.B)))} s</dd>
                  <dt>Drejer</dt><dd>{dirOf(parseT(selR.B) * (selR.out ? 1 : -1))}</dd>
                  {parseVm(selR.Ey) || parseVm(selR.Ex) ? <><dt>Fart uden afbøjning E/B</dt>
                    <dd>{fmt(Math.hypot(parseVm(selR.Ex), parseVm(selR.Ey)) / parseT(selR.B))} m/s</dd></> : null}
                </dl>
              ) : null}
            </Panel>
          ) : null}
          {sim ? (
            <Panel title="Banen">
              <dl className="sim-kv">
                {sim.exit ? <>
                  <dt>Forlader tegningen i</dt><dd>({fmt(near0(sim.exit.x, width))}; {fmt(near0(sim.exit.y, width))}) m</dd>
                  <dt>Efter tiden</dt><dd>{fmt(sim.exit.t)} s</dd>
                  <dt>Retning ud</dt><dd>{fmt(Math.atan2(sim.exit.vy, sim.exit.vx) * 180 / Math.PI, 3)}°</dd>
                </> : <><dt>Banen</dt><dd>går i ring inde i området</dd></>}
                {sim.visits.map((vv, i) => {
                  const r = fields.find((f) => f.id === vv.id);
                  return (
                    <Fragment key={i}>
                      <dt>Tid i område {vv.id}</dt><dd>{vv.tOut !== undefined ? `${fmt(vv.tOut - vv.tIn)} s` : "bliver der"}</dd>
                      {vv.x !== undefined && r ? <>
                        <dt>Forlader område {vv.id} i</dt>
                        <dd>({fmt(near0(vv.x - r.x * width, width))}; {fmt(near0(vv.y! - r.y * height, width))}) m fra områdets nederste venstre hjørne</dd>
                        <dt>Retning ud af område {vv.id}</dt><dd>{fmt(Math.atan2(vv.vy!, vv.vx!) * 180 / Math.PI, 3)}°</dd>
                      </> : null}
                    </Fragment>
                  );
                })}
              </dl>
              <p className="sim-hint">Koordinater fra nederste venstre hjørne. Udgangspunktet er regnet trin for trin (ca. 0,1 % nøjagtighed).</p>
            </Panel>
          ) : <p className="sim-msg">Giv partiklens ladning, masse og fart.</p>}
        </div>
      </div>
    </div>
  );
}

/** Step overshoot at an edge (a few µm on a 20 cm drawing) is shown as 0. */
const near0 = (v: number, scale: number) => (Math.abs(v) < scale * 1e-4 ? 0 : v);

/** "0,5 T", "200 mT", "50 µT" → T (positive). Parsed locally so the path follows the inputs at once;
 *  the field itself (QField) shows a Danish message if the text cannot be read. */
function parseT(text: string): number {
  return Math.abs(parseWithPrefix(text, ["T"]));
}
function parseVm(text: string): number {
  return parseWithPrefix(text, ["V/m", "N/C"]);
}
function parseWithPrefix(text: string, units: string[]): number {
  const t = text.trim().replace(",", ".").replace(/−/g, "-").replace(/\s+/g, "");
  if (!t) return 0;
  const alt = units.map((u) => u.replace("/", "\\/")).join("|");
  const m = t.match(new RegExp(`^([+-]?\\d*\\.?\\d+(?:e[+-]?\\d+)?)(?:([pnµumkM])?(${alt}))?$`));
  if (!m) return 0;
  const f = { p: 1e-12, n: 1e-9, µ: 1e-6, u: 1e-6, m: 1e-3, k: 1e3, M: 1e6 }[m[2] as "p"] ?? 1;
  return parseFloat(m[1]) * f;
}
