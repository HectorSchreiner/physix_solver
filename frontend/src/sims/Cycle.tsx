import { useMemo, useRef, useState } from "react";
import { toolsApi } from "../api";
import { ArrowDefs, Axes, Frame, Panel, QField, fmt, signOf, svgPoint, sx, sy, usePersisted, useSolve, ux, uy } from "./kit";

/*
 * Kredsprocesbygger: sketch an ideal-gas path in a pV diagram (click to add states, pick the process type),
 * get the signs of W, Q, ΔE and ΔS from the sketch alone, and – with numbers – everything else from the
 * backend (p, V, T in every state, W, Q, ΔE, ΔS per process, efficiency, Carnot limit, pV/TV/TS diagrams).
 */

type Kind = "isobar" | "isokor" | "isoterm" | "adiabat" | "linear";
type St = { id: string; x: number; y: number; p: string; V: string; T: string };
type Pr = { a: string; b: string; kind: Kind };
type State = { gas: "mono" | "di" | "poly" | "gamma"; gamma: string; n: string; states: St[]; procs: Pr[]; next: Kind };

const KINDS: { id: Kind; label: string; hint: string }[] = [
  { id: "isobar", label: "Isobar", hint: "konstant tryk" },
  { id: "isokor", label: "Isokor", hint: "konstant volumen" },
  { id: "isoterm", label: "Isoterm", hint: "konstant temperatur" },
  { id: "adiabat", label: "Adiabat", hint: "ingen varme" },
  { id: "linear", label: "Ret linje", hint: "fri linje i pV" },
];
const CV = { mono: 1.5, di: 2.5, poly: 3 } as const;
const F: Frame = { x0: 0, x1: 4.4, y0: 0, y1: 2.4, w: 620, h: 380, pad: 40 };
const INITIAL: State = {
  gas: "mono", gamma: "1.4", n: "",
  states: [
    { id: "A", x: 1, y: 2, p: "", V: "", T: "" },
    { id: "B", x: 3, y: 2, p: "", V: "", T: "" },
  ],
  procs: [{ a: "A", b: "B", kind: "isobar" }],
  next: "isoterm",
};

type Result = {
  gamma: number; n: number | null;
  states: { id: string; p: number | null; V: number | null; T: number | null; how: Record<string, string | null> }[];
  processes: { a: string; b: string; kind: Kind; W: number | null; Q: number | null; dE: number | null; dS: number | null }[];
  totals: { W?: number; Q?: number; Q_in?: number; Q_out?: number; dE?: number; dS?: number; e?: number; K_R?: number; K_P?: number;
    machine?: string; e_carnot?: number; T_max?: number; T_min?: number };
  closed: boolean;
  curves: { a: string; b: string; points: { V: number; p: number; T: number | null; S?: number }[] }[];
};

const nextId = (ids: string[]) => {
  for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (!ids.includes(c)) return c;
  return `P${ids.length + 1}`;
};

function gammaOf(s: State): number {
  if (s.gas === "gamma") {
    const g = parseFloat(s.gamma.replace(",", "."));
    return g > 1 ? g : 1.4;
  }
  const cv = CV[s.gas];
  return (cv + 1) / cv;
}
const cvOf = (s: State) => (s.gas === "gamma" ? 1 / (gammaOf(s) - 1) : CV[s.gas]);

/** Points along a process in the sketch (V on x, p on y). */
function sketchPath(a: St, b: St, kind: Kind, gamma: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 40; i++) {
    const f = i / 40;
    if (kind === "isokor") { pts.push([a.x, a.y + (b.y - a.y) * f]); continue; }
    const V = a.x + (b.x - a.x) * f;
    const p = kind === "isobar" ? a.y : kind === "isoterm" ? (a.y * a.x) / V : kind === "adiabat" ? a.y * (a.x / V) ** gamma : a.y + (b.y - a.y) * f;
    pts.push([V, p]);
  }
  return pts;
}

/** Signs from the sketch alone (nR = 1, so T = pV). */
function sketchSigns(s: State) {
  const g = gammaOf(s), cv = cvOf(s);
  const by = new Map(s.states.map((x) => [x.id, x]));
  return s.procs.map((pr) => {
    const a = by.get(pr.a)!, b = by.get(pr.b)!;
    const pa = a.y, Va = a.x, pb = b.y, Vb = b.x;
    let dE = cv * (pb * Vb - pa * Va);
    let W = 0;
    if (pr.kind === "isobar") W = pa * (Vb - Va);
    else if (pr.kind === "isoterm") { W = pa * Va * Math.log(Vb / Va); dE = 0; }
    else if (pr.kind === "adiabat") W = -dE;
    else if (pr.kind === "linear") W = ((pa + pb) / 2) * (Vb - Va);
    const Q = pr.kind === "adiabat" ? 0 : dE + W;
    const dS = pr.kind === "adiabat" ? 0 : cv * Math.log((pb * Vb) / (pa * Va)) + Math.log(Vb / Va);
    void g;
    return { ...pr, W, Q, dE, dS };
  });
}

export function CycleTool() {
  const [s, setS] = usePersisted<State>("cycle", INITIAL);
  const [sel, setSel] = useState<string | null>(s.states[s.states.length - 1]?.id ?? null);
  const [drag, setDrag] = useState<string | null>(null);
  const [view, setView] = useState<"pV" | "TV" | "TS">("pV");
  const svg = useRef<SVGSVGElement>(null);
  const gamma = gammaOf(s);
  const by = new Map(s.states.map((x) => [x.id, x]));

  const anyNumber = s.states.some((x) => x.p.trim() || x.V.trim() || x.T.trim());
  const body = { gas: { kind: s.gas, gamma: s.gamma }, n: s.n, states: s.states.map(({ id, p, V, T }) => ({ id, p, V, T })), processes: s.procs };
  const { data, error } = useSolve<Result>(() => (anyNumber ? toolsApi.cycle<Result>(body) : Promise.resolve(null as unknown as Result)),
    [JSON.stringify(body), anyNumber]);
  const res = anyNumber ? data : null;
  const signs = useMemo(() => sketchSigns(s), [s]);

  // ---- editing the sketch
  const snapped = (from: St, V: number, p: number, kind: Kind): { x: number; y: number } => {
    if (kind === "isobar") return { x: V, y: from.y };
    if (kind === "isokor") return { x: from.x, y: p };
    if (kind === "isoterm") return { x: V, y: (from.y * from.x) / V };
    if (kind === "adiabat") return { x: V, y: from.y * (from.x / V) ** gamma };
    return { x: V, y: p };
  };
  const clamp = (v: { x: number; y: number }) => ({ x: Math.min(F.x1 - 0.05, Math.max(0.15, v.x)), y: Math.min(F.y1 - 0.05, Math.max(0.08, v.y)) });

  const onCanvas = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drag) return;
    const pt = svgPoint(svg.current, e);
    const V = ux(F, pt.x), p = uy(F, pt.y);
    const id = nextId(s.states.map((x) => x.id));
    const from = sel ? by.get(sel) : undefined;
    const pos = clamp(from ? snapped(from, V, p, s.next) : { x: V, y: p });
    setS((o) => ({
      ...o,
      states: [...o.states, { id, ...pos, p: "", V: "", T: "" }],
      procs: from ? [...o.procs, { a: from.id, b: id, kind: o.next }] : o.procs,
    }));
    setSel(id);
  };
  const onState = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (e.shiftKey && sel && sel !== id && !s.procs.some((p) => p.a === sel && p.b === id)) {
      // Shift+click: connect the selected state to this one (e.g. back to A to close the cycle)
      setS((o) => ({ ...o, procs: [...o.procs, { a: sel, b: id, kind: o.next }] }));
    }
    setSel(id);
  };
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!drag) return;
    const pt = svgPoint(svg.current, e);
    const pos = clamp({ x: ux(F, pt.x), y: uy(F, pt.y) });
    setS((o) => ({ ...o, states: o.states.map((x) => (x.id === drag ? { ...x, ...pos } : x)) }));
  };
  const removeState = (id: string) => {
    setS((o) => ({ ...o, states: o.states.filter((x) => x.id !== id), procs: o.procs.filter((p) => p.a !== id && p.b !== id) }));
    setSel(null);
  };
  const setState = (id: string, patch: Partial<St>) => setS((o) => ({ ...o, states: o.states.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  const setProc = (i: number, patch: Partial<Pr> | null) =>
    setS((o) => ({ ...o, procs: patch ? o.procs.map((p, j) => (j === i ? { ...p, ...patch } : p)) : o.procs.filter((_, j) => j !== i) }));

  // "Luk kredsen": the last process's end back to the first process's start
  const first = s.procs[0]?.a, last = s.procs[s.procs.length - 1]?.b;
  const canClose = !!first && !!last && first !== last && !s.procs.some((p) => p.a === last && p.b === first);
  const closeCycle = () => setS((o) => ({ ...o, procs: [...o.procs, { a: last!, b: first!, kind: o.next }] }));

  // ---- the computed diagram (when every state has p and V)
  const computed = res && res.curves.length && res.curves.every((c) => c.points.length) ? res : null;

  return (
    <div className="sim">
      <p className="sim-lead">
        Klik i diagrammet for at sætte en ny tilstand – den forbindes til den valgte med processen ovenfor. Klik på en
        tilstand for at vælge den; Shift+klik forbinder den valgte med den, du klikker på. Træk for at flytte.
        Skriv tal til højre, så regnes resten ud.
      </p>
      <div className="sim-cols">
        <Panel title="Skitse (pV-diagram)" actions={
          <div className="sim-tabs" role="group" aria-label="Næste proces">
            {KINDS.map((k) => (
              <button key={k.id} type="button" className={s.next === k.id ? "is-on" : ""} title={k.hint}
                aria-pressed={s.next === k.id} onClick={() => setS((o) => ({ ...o, next: k.id }))}>{k.label}</button>
            ))}
          </div>
        }>
          <svg ref={svg} className="sim-svg" viewBox={`0 0 ${F.w} ${F.h}`} onClick={onCanvas} onMouseMove={onMove}
            onMouseUp={() => setDrag(null)} onMouseLeave={() => setDrag(null)} role="img" aria-label="pV-diagram">
            <ArrowDefs color="#dfe1e5" />
            <Axes f={F} xlabel="V" ylabel="p" grid={false} />
            {s.procs.map((pr, i) => {
              const a = by.get(pr.a), b = by.get(pr.b);
              if (!a || !b) return null;
              const pts = sketchPath(a, b, pr.kind, gamma);
              const d = pts.map(([V, p], j) => `${j ? "L" : "M"}${sx(F, V)},${sy(F, p)}`).join(" ");
              const mid = pts[20], mid2 = pts[22];
              return (
                <g key={i} className={`cyc-proc cyc-${pr.kind}`}>
                  <path d={d} fill="none" />
                  <line x1={sx(F, mid[0])} y1={sy(F, mid[1])} x2={sx(F, mid2[0])} y2={sy(F, mid2[1])} markerEnd="url(#arrow)" />
                </g>
              );
            })}
            {s.states.map((st) => (
              <g key={st.id} className={`cyc-state${sel === st.id ? " is-sel" : ""}`}
                onClick={(e) => onState(e, st.id)} onMouseDown={(e) => { e.stopPropagation(); setDrag(st.id); }}>
                <circle cx={sx(F, st.x)} cy={sy(F, st.y)} r={7} />
                <text x={sx(F, st.x) + 9} y={sy(F, st.y) - 9}>{st.id}</text>
              </g>
            ))}
          </svg>
          <div className="sim-row" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn--small" onClick={() => { setS(INITIAL); setSel("B"); }}>Start forfra</button>
            {sel ? <button type="button" className="btn btn--small" onClick={() => removeState(sel)}>Slet {sel}</button> : null}
            {canClose ? <button type="button" className="btn btn--small" onClick={closeCycle}>
              Luk kredsen ({last}→{first}, {KINDS.find((k) => k.id === s.next)!.label.toLowerCase()})</button> : null}
            <span className="sim-hint">Valgt: {sel ?? "ingen"} – næste klik laver en {KINDS.find((k) => k.id === s.next)!.label.toLowerCase()} fra {sel ?? "–"}.</span>
          </div>

          <h4 className="sim-sub">Fortegn ud fra skitsen</h4>
          <table className="sim-table">
            <thead><tr><th>Proces</th><th>Type</th><th>W (af gassen)</th><th>Q (tilført)</th><th>ΔE<sub>int</sub></th><th>ΔS</th><th /></tr></thead>
            <tbody>
              {signs.map((r, i) => (
                <tr key={i}>
                  <td>{r.a}→{r.b}</td>
                  <td>
                    <select className="sim-select" value={r.kind} aria-label={`Type for ${r.a}→${r.b}`}
                      onChange={(e) => setProc(i, { kind: e.target.value as Kind })}>
                      {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                    </select>
                  </td>
                  {[r.W, r.Q, r.dE, r.dS].map((v, j) => <td key={j} className={signClass(v)}>{signOf(v, 1e-9)}</td>)}
                  <td><button type="button" className="link-btn" aria-label={`Slet ${r.a}→${r.b}`} onClick={() => setProc(i, null)}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <CycleSummary s={s} signs={signs} />
        </Panel>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Tal">
            <div className="sim-row">
              <label className="sim-field"><span className="sim-field-label">Gas</span>
                <select className="sim-select" value={s.gas} onChange={(e) => setS((o) => ({ ...o, gas: e.target.value as State["gas"] }))}>
                  <option value="mono">Enatomig (C_V = 3R/2)</option>
                  <option value="di">Toatomig (C_V = 5R/2)</option>
                  <option value="poly">Fleratomig (C_V = 3R)</option>
                  <option value="gamma">Giv γ</option>
                </select>
              </label>
              {s.gas === "gamma" ? <QField label="γ" unit="" value={s.gamma} onChange={(v) => setS((o) => ({ ...o, gamma: v }))} width={6} /> : null}
              <QField label="Stofmængde" sym="n" unit="mol" value={s.n} onChange={(v) => setS((o) => ({ ...o, n: v }))} placeholder="evt." />
            </div>
            <table className="sim-table cyc-inputs">
              <thead><tr><th>Tilstand</th><th>p</th><th>V</th><th>T</th></tr></thead>
              <tbody>
                {s.states.map((st) => {
                  const r = res?.states.find((x) => x.id === st.id);
                  return (
                    <tr key={st.id} className={sel === st.id ? "is-sel" : ""} onClick={() => setSel(st.id)}>
                      <td>{st.id}</td>
                      {(["p", "V", "T"] as const).map((v) => (
                        <td key={v}>
                          <input className="cyc-in" value={st[v]} spellCheck={false} aria-label={`${v} i ${st.id}`}
                            placeholder={r?.[v] ? shown(v, r[v]!) : st.id !== s.states[0]?.id ? "?" : v === "p" ? "fx 1 atm" : v === "V" ? "fx 30 L" : "fx 20 °C"}
                            onChange={(e) => setState(st.id, { [v]: e.target.value })}
                            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="sim-hint">Skriv med enhed (1 atm, 30 L, 230 °C). Grå tal er regnet ud. Tryk i Pa, volumen i m³ og temperatur i K, hvis du ikke skriver enhed.</p>
            {error ? <p className="sim-msg sim-msg--bad" role="alert">{error}</p> : null}
          </Panel>

          {res ? (
            <Panel title="Resultat">
              <table className="sim-table">
                <thead><tr><th>Proces</th><th>W</th><th>Q</th><th>ΔE<sub>int</sub></th><th>ΔS</th></tr></thead>
                <tbody>
                  {res.processes.map((p, i) => (
                    <tr key={i}>
                      <td>{p.a}→{p.b} <span className="muted small">{p.kind}</span></td>
                      <td className={signClass(p.W)}>{e(p.W, "J")}</td>
                      <td className={signClass(p.Q)}>{e(p.Q, "J")}</td>
                      <td className={signClass(p.dE)}>{e(p.dE, "J")}</td>
                      <td className={signClass(p.dS)}>{e(p.dS, "J/K")}</td>
                    </tr>
                  ))}
                  {res.totals.W !== undefined ? (
                    <tr><td><strong>I alt</strong></td><td>{e(res.totals.W, "J")}</td><td>{e(res.totals.Q ?? null, "J")}</td>
                      <td>{e(res.totals.dE ?? null, "J")}</td><td>{e(res.totals.dS ?? null, "J/K")}</td></tr>
                  ) : null}
                </tbody>
              </table>
              <dl className="sim-kv" style={{ marginTop: 10 }}>
                {res.n ? <><dt>Stofmængde n</dt><dd>{fmt(res.n)} mol</dd></> : null}
                <dt>γ</dt><dd>{fmt(res.gamma)}</dd>
                {res.totals.Q_in !== undefined ? <><dt>Varme ind / ud</dt><dd>{e(res.totals.Q_in, "J")} / {e(res.totals.Q_out ?? null, "J")}</dd></> : null}
                {res.totals.e !== undefined ? <><dt>Effektivitet (motor)</dt><dd>{fmt(res.totals.e)} = {fmt(res.totals.e * 100, 3)} %</dd></> : null}
                {res.totals.K_R !== undefined ? <><dt>K<sub>R</sub> / K<sub>P</sub></dt><dd>{fmt(res.totals.K_R)} / {fmt(res.totals.K_P)}</dd></> : null}
                {res.totals.e_carnot !== undefined ? <><dt>Carnot mellem T<sub>min</sub> og T<sub>max</sub></dt>
                  <dd>{fmt(res.totals.e_carnot)} ({fmt(res.totals.T_min)} K – {fmt(res.totals.T_max)} K)</dd></> : null}
              </dl>
            </Panel>
          ) : null}

          {computed ? (
            <Panel title="Diagram med tallene" actions={
              <div className="sim-tabs" role="group" aria-label="Diagram">
                {(["pV", "TV", "TS"] as const).map((v) => (
                  <button key={v} type="button" className={view === v ? "is-on" : ""} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>
                ))}
              </div>
            }>
              <ComputedDiagram res={computed} view={view} />
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const signClass = (v: number | null | undefined) => (v === null || v === undefined || Math.abs(v) < 1e-9 ? "" : v > 0 ? "sim-pos" : "sim-neg");
const e = (v: number | null | undefined, unit: string) => (v === null || v === undefined ? "?" : `${fmt(v)} ${unit}`);
function shown(v: "p" | "V" | "T", x: number): string {
  if (v === "p") return `${fmt(x / 1000)} kPa`;
  if (v === "V") return `${fmt(x * 1000)} L`;
  return `${fmt(x)} K`;
}

function CycleSummary({ s, signs }: { s: State; signs: ReturnType<typeof sketchSigns> }) {
  if (!s.procs.length) return null;
  const closed = s.procs.length > 1 && s.procs[0].a === s.procs[s.procs.length - 1].b;
  const W = signs.reduce((t, r) => t + r.W, 0);
  const heatIn = signs.filter((r) => r.Q > 1e-9).map((r) => `${r.a}→${r.b}`);
  const heatOut = signs.filter((r) => r.Q < -1e-9).map((r) => `${r.a}→${r.b}`);
  return (
    <ul className="sim-list">
      {closed ? <li>Kredsproces: ΔE<sub>int</sub> = 0 og Q<sub>net</sub> = W<sub>net</sub> for hele kredsen.</li> : null}
      {closed ? <li>{W > 1e-9 ? "Med uret i pV-diagrammet: W > 0 – kan bruges som varmemaskine (motor)." : W < -1e-9
        ? "Mod uret i pV-diagrammet: W < 0 – kan bruges som køleskab/varmepumpe." : "W = 0 for hele kredsen."}</li> : null}
      <li>Varme tilføres i: {heatIn.length ? heatIn.join(", ") : "ingen"}. Varme afgives i: {heatOut.length ? heatOut.join(", ") : "ingen"}.</li>
      <li className="muted">Fortegnene forudsætter, at skitsen er tegnet nogenlunde rigtigt (isotermer og adiabater snappes til kurven).</li>
    </ul>
  );
}

function ComputedDiagram({ res, view }: { res: Result; view: "pV" | "TV" | "TS" }) {
  const pts = res.curves.flatMap((c) => c.points);
  const X = (q: { V: number; T: number | null; S?: number }) => (view === "TS" ? q.S ?? null : q.V * 1000);
  const Y = (q: { p: number; T: number | null }) => (view === "pV" ? q.p / 1000 : q.T);
  const xs = pts.map(X).filter((v): v is number => v !== null), ys = pts.map(Y).filter((v): v is number => v !== null);
  if (!xs.length || !ys.length) return <p className="sim-hint">Diagrammet kræver temperaturerne (giv n eller en temperatur).</p>;
  const pad = (lo: number, hi: number) => { const d = (hi - lo) || Math.abs(hi) || 1; return [lo - d * 0.08, hi + d * 0.12]; };
  const [x0, x1] = pad(Math.min(...xs, view === "TS" ? Math.min(...xs) : 0), Math.max(...xs));
  const [y0, y1] = pad(Math.min(...ys, 0), Math.max(...ys));
  const f: Frame = { x0, x1, y0, y1, w: 520, h: 320, pad: 44 };
  const lab = view === "pV" ? ["V (L)", "p (kPa)"] : view === "TV" ? ["V (L)", "T (K)"] : ["S − S_A (J/K)", "T (K)"];
  return (
    <svg className="sim-svg" viewBox={`0 0 ${f.w} ${f.h}`} role="img" aria-label={`${view}-diagram`}>
      <ArrowDefs id="arrow2" color="#dfe1e5" />
      <Axes f={f} xlabel={lab[0]} ylabel={lab[1]} />
      {res.curves.map((c, i) => {
        const ok = c.points.filter((q) => X(q) !== null && Y(q) !== null);
        if (ok.length < 2) return null;
        const d = ok.map((q, j) => `${j ? "L" : "M"}${sx(f, X(q)!)},${sy(f, Y(q)!)}`).join(" ");
        const m1 = ok[Math.floor(ok.length / 2)], m2 = ok[Math.floor(ok.length / 2) + 1] ?? m1;
        const kind = res.processes[i]?.kind ?? "linear";
        return (
          <g key={i} className={`cyc-proc cyc-${kind}`}>
            <path d={d} fill="none" />
            <line x1={sx(f, X(m1)!)} y1={sy(f, Y(m1)!)} x2={sx(f, X(m2)!)} y2={sy(f, Y(m2)!)} markerEnd="url(#arrow2)" />
          </g>
        );
      })}
      {res.curves.map((c, i) => {
        const q = c.points[0];
        if (!q || X(q) === null || Y(q) === null) return null;
        return (
          <g key={`s${i}`} className="cyc-state">
            <circle cx={sx(f, X(q)!)} cy={sy(f, Y(q)!)} r={5} />
            <text x={sx(f, X(q)!) + 8} y={sy(f, Y(q)!) - 8}>{c.a}</text>
          </g>
        );
      })}
    </svg>
  );
}
