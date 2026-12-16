import { useState } from "react";
import { Axes, Frame, Panel, QField, fmt, svgPoint, sx, sy, usePersisted, useSI, ux } from "./kit";

/*
 * Varmekurve: a substance heated (or cooled) at a constant rate through its phase changes. The path is cut
 * into stages – warm the solid, melt, warm the liquid, boil, warm the gas – each with its heat Q = mcΔT or
 * mL and its time Q/P, and drawn as T(t). Cooling in a freezer uses the cooling power K_R·P_el.
 */

type Sub = { name: string; cs: string; cl: string; cg: string; Lf: string; Lv: string; Tm: string; Tb: string };
const WATER: Sub = { name: "Vand", cs: "2090", cl: "4186", cg: "2010", Lf: "334 kJ/kg", Lv: "2260 kJ/kg", Tm: "0 °C", Tb: "100 °C" };
type State = { sub: Sub; preset: string; m: string; mode: "power" | "freezer"; P: string; KR: string; Pel: string; T0: string; T1: string };
const INITIAL: State = { sub: WATER, preset: "vand", m: "1,00 kg", mode: "freezer", P: "1,5 kW", KR: "2,50", Pel: "150 W", T0: "20 °C", T1: "0 °C" };

type Stage = { label: string; phase: string; Ta: number; Tb: number; Q: number; t0: number; t1: number };

export function HeatCurveTool() {
  const [s, setS] = usePersisted<State>("heatcurve", INITIAL);
  const [cursor, setCursor] = useState<number | null>(null);
  const v = {
    m: useSI(s.m, "kg").value, P: useSI(s.P, "W").value, KR: useSI(s.KR, "").value, Pel: useSI(s.Pel, "W").value,
    T0: useSI(s.T0, "K").value, T1: useSI(s.T1, "K").value,
    cs: useSI(s.sub.cs, "J/(kg*K)").value, cl: useSI(s.sub.cl, "J/(kg*K)").value, cg: useSI(s.sub.cg, "J/(kg*K)").value,
    Lf: useSI(s.sub.Lf, "J/kg").value, Lv: useSI(s.sub.Lv, "J/kg").value, Tm: useSI(s.sub.Tm, "K").value, Tb: useSI(s.sub.Tb, "K").value,
  };
  const power = s.mode === "power" ? v.P : v.KR !== undefined && v.Pel !== undefined ? v.KR * v.Pel : undefined;
  const setSub = (patch: Partial<Sub>) => setS((o) => ({ ...o, preset: "eget", sub: { ...o.sub, ...patch } }));

  const stages: Stage[] = [];
  let missing = "";
  if (v.m && power && v.T0 !== undefined && v.T1 !== undefined && v.Tm !== undefined && v.Tb !== undefined) {
    const up = v.T1 > v.T0;
    const phaseAt = (T: number) => (T < v.Tm! ? "fast" : T < v.Tb! ? "væske" : "gas");
    const cOf = (ph: string) => (ph === "fast" ? v.cs : ph === "væske" ? v.cl : v.cg);
    const marks = [v.Tm, v.Tb].filter((T) => (up ? T > v.T0! && T <= v.T1! : T < v.T0! && T >= v.T1!));
    if (!up) marks.reverse();
    let T = v.T0, t = 0;
    const push = (label: string, phase: string, Ta: number, Tb: number, Q: number) => {
      const dt = Q / power;
      stages.push({ label, phase, Ta, Tb, Q, t0: t, t1: t + dt });
      t += dt;
    };
    const warm = (to: number) => {
      if (to === T) return;
      const ph = phaseAt((T + to) / 2); // the phase in the middle of the stage
      const c = cOf(ph);
      if (c === undefined) { missing = `c for ${ph}`; return; }
      push(`${up ? "Opvarm" : "Afkøl"} ${ph === "fast" ? "fast stof" : ph}`, ph, T, to, v.m! * c * Math.abs(to - T));
      T = to;
    };
    for (const M of marks) {
      warm(M);
      const isMelt = M === v.Tm;
      const L = isMelt ? v.Lf : v.Lv;
      if (L === undefined) { missing = isMelt ? "smeltevarmen" : "fordampningsvarmen"; break; }
      push(isMelt ? (up ? "Smelt" : "Frys") : (up ? "Kog (fordamp)" : "Fortæt"), "overgang", M, M, v.m! * L);
    }
    if (!missing) {
      if (marks.length && marks[marks.length - 1] === v.T1) {
        // ends exactly at a phase change: "frys vandet" means freeze it completely; "kog" only to the boiling point
      } else warm(v.T1);
    }
    // "koge vandet" in exams means heat to 100 °C, not evaporate all of it: drop a final boil stage if T1 = Tb
    if (up && v.T1 === v.Tb && stages.length && stages[stages.length - 1].label.startsWith("Kog")) stages.pop();
  } else missing = "masse, effekt og temperaturer";

  const total = stages.reduce((a, x) => ({ Q: a.Q + x.Q, t: x.t1 }), { Q: 0, t: 0 });
  const C = (K: number) => K - 273.15;
  const temps = stages.flatMap((x) => [C(x.Ta), C(x.Tb)]);
  const tMax = total.t || 1;
  const yMin = Math.min(...temps, 0), yMax = Math.max(...temps, 1), ys = yMax - yMin || 1;
  const F: Frame = { x0: 0, x1: tMax * 1.05, y0: yMin - ys * 0.1, y1: yMax + ys * 0.15, w: 560, h: 300, pad: 56 };
  const at = cursor === null ? null : stages.find((x) => cursor >= x.t0 && cursor <= x.t1) ?? null;

  return (
    <div className="sim">
      <div className="sim-cols">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Stof og forløb">
            <div className="sim-row">
              <label className="sim-field"><span className="sim-field-label">Stof</span>
                <select className="sim-select" value={s.preset} onChange={(e) => setS((o) => ({ ...o, preset: e.target.value, ...(e.target.value === "vand" ? { sub: WATER } : {}) }))}>
                  <option value="vand">Vand / is / damp</option><option value="eget">Eget stof</option>
                </select></label>
              <QField label="Masse" sym="m" unit="kg" value={s.m} onChange={(x) => setS((o) => ({ ...o, m: x }))} />
              <QField label="Start" sym="T_0" unit="K" value={s.T0} onChange={(x) => setS((o) => ({ ...o, T0: x }))} />
              <QField label="Slut" sym="T_1" unit="K" value={s.T1} onChange={(x) => setS((o) => ({ ...o, T1: x }))} />
            </div>
            <div className="sim-row" style={{ marginTop: 8 }}>
              <div className="sim-tabs" role="group" aria-label="Varmekilde">
                <button type="button" className={s.mode === "power" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "power" }))}>Effekt</button>
                <button type="button" className={s.mode === "freezer" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "freezer" }))}>Fryser (K_R · P_el)</button>
              </div>
              {s.mode === "power"
                ? <QField label="Effekt (til eller fra stoffet)" sym="P" unit="W" value={s.P} onChange={(x) => setS((o) => ({ ...o, P: x }))} />
                : <><QField label="Ydelsesfaktor" sym="K_R" unit="" value={s.KR} onChange={(x) => setS((o) => ({ ...o, KR: x }))} width={6} />
                  <QField label="Elektrisk effekt" sym="P_\text{el}" unit="W" value={s.Pel} onChange={(x) => setS((o) => ({ ...o, Pel: x }))} /></>}
            </div>
            <h4 className="sim-sub">Stoffets data</h4>
            <div className="sim-row">
              <QField label="c fast" unit="J/(kg·K)" value={s.sub.cs} onChange={(x) => setSub({ cs: x })} width={7} />
              <QField label="c væske" unit="J/(kg·K)" value={s.sub.cl} onChange={(x) => setSub({ cl: x })} width={7} />
              <QField label="c gas" unit="J/(kg·K)" value={s.sub.cg} onChange={(x) => setSub({ cg: x })} width={7} />
              <QField label="Smeltevarme" sym="L_f" unit="J/kg" value={s.sub.Lf} onChange={(x) => setSub({ Lf: x })} />
              <QField label="Fordampningsvarme" sym="L_v" unit="J/kg" value={s.sub.Lv} onChange={(x) => setSub({ Lv: x })} />
              <QField label="Smeltepunkt" unit="K" value={s.sub.Tm} onChange={(x) => setSub({ Tm: x })} />
              <QField label="Kogepunkt" unit="K" value={s.sub.Tb} onChange={(x) => setSub({ Tb: x })} />
            </div>
            <p className="sim-hint">"Koge vandet" betyder at varme det op til kogepunktet; "fryse vandet" betyder at fryse det helt.</p>
          </Panel>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Temperatur som funktion af tiden">
            {stages.length ? (
              <svg className="sim-svg" viewBox={`0 0 ${F.w} ${F.h}`} role="img" aria-label="Varmekurve"
                onMouseDown={(e) => setCursor(Math.max(0, ux(F, svgPoint(e.currentTarget, e).x)))}>
                <Axes f={F} xlabel="t (s)" ylabel="T (°C)" />
                {stages.map((x, i) => <line key={i} className={`heat-${x.phase === "overgang" ? "pc" : "warm"}`}
                  x1={sx(F, x.t0)} x2={sx(F, x.t1)} y1={sy(F, C(x.Ta))} y2={sy(F, C(x.Tb))} />)}
                {cursor !== null ? <line className="ind-cursor" x1={sx(F, cursor)} x2={sx(F, cursor)} y1={F.pad} y2={F.h - F.pad} /> : null}
              </svg>
            ) : <p className="sim-hint">Udfyld {missing}.</p>}
            {at ? <p className="sim-msg" style={{ marginTop: 8 }}>t = {fmt(cursor!, 3)} s: {at.label.toLowerCase()} ({at.phase === "overgang" ? "faseovergang – temperaturen står stille" : at.phase}).</p> : null}
          </Panel>
          {stages.length ? (
            <Panel title="Trin">
              <table className="sim-table">
                <thead><tr><th>Trin</th><th>Fra – til</th><th>Q</th><th>Tid</th></tr></thead>
                <tbody>
                  {stages.map((x, i) => (
                    <tr key={i} className={at === x ? "is-sel" : ""}>
                      <td>{x.label}</td><td>{fmt(C(x.Ta), 3)} → {fmt(C(x.Tb), 3)} °C</td><td>{fmt(x.Q)} J</td><td>{fmt(x.t1 - x.t0)} s</td>
                    </tr>
                  ))}
                  <tr><td><strong>I alt</strong></td><td /><td>{fmt(total.Q)} J</td><td>{fmt(total.t)} s = {fmt(total.t / 60, 3)} min</td></tr>
                </tbody>
              </table>
              {power ? <p className="sim-hint">Effekt brugt: {fmt(power)} W{s.mode === "freezer" ? " (K_R · P_el)" : ""}.</p> : null}
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
