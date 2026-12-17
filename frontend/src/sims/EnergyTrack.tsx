import { NumIn, Panel, QField, fmt, usePersisted, useSI } from "./kit";

/*
 * Energiregnskab: a body moves along a track of points (heights) joined by straight stretches. Each
 * stretch can have friction (μ_k over its length, N = mg·cos θ) and extra work (a motor, air drag). A spring
 * can launch it at the start and stop it at the end. The speed at every point follows from
 * K₂ = K₁ + mg(h₁ − h₂) + W_nc; where K would go negative the body stops (or turns back).
 */

const G = 9.82;
type Seg = { l: number; mu: number; w: number };
type State = {
  m: string; v0: string; hs: number[]; segs: Seg[];
  k0: string; x0: string; k1: string;
};
const INITIAL: State = {
  m: "60 kg", v0: "0 m/s", hs: [20, 0, 12, 12], segs: [{ l: 30, mu: 0, w: 0 }, { l: 20, mu: 0, w: 0 }, { l: 15, mu: 0.2, w: 0 }],
  k0: "", x0: "", k1: "",
};

type Station = { K: number; v: number; U: number; heat: number; reached: boolean; stopAt?: number };

export function EnergyTrackTool() {
  const [s, setS] = usePersisted<State>("energytrack", INITIAL);
  const m = useSI(s.m, "kg").value, v0 = useSI(s.v0, "m/s").value;
  const k0 = useSI(s.k0, "N/m").value, x0 = useSI(s.x0, "m").value, k1 = useSI(s.k1, "N/m").value;
  const n = s.hs.length;
  const setH = (i: number, v: number) => setS((o) => ({ ...o, hs: o.hs.map((h, j) => (j === i ? v : h)) }));
  const setSeg = (i: number, patch: Partial<Seg>) => setS((o) => ({ ...o, segs: o.segs.map((g, j) => (j === i ? { ...g, ...patch } : g)) }));
  const badSeg = s.segs.findIndex((g, i) => g.l < Math.abs(s.hs[i + 1] - s.hs[i]) - 1e-9);

  const stations: Station[] = [];
  if (m && v0 !== undefined && badSeg < 0) {
    const launch = k0 && x0 ? 0.5 * k0 * x0 * x0 : 0;
    let K = 0.5 * m * v0 * v0 + launch, heat = 0, alive = true;
    stations.push({ K, v: Math.sqrt((2 * K) / m), U: m * G * s.hs[0], heat: 0, reached: true });
    for (let i = 0; i + 1 < n; i++) {
      const g = s.segs[i], dh = s.hs[i + 1] - s.hs[i];
      if (!alive) { stations.push({ K: 0, v: 0, U: m * G * s.hs[i + 1], heat, reached: false }); continue; }
      const cos = g.l > 0 ? Math.sqrt(Math.max(0, 1 - (dh / g.l) ** 2)) : 1;
      const fric = g.mu * m * G * cos * g.l;
      const K2 = K - m * G * dh - fric + g.w;
      if (K2 < -1e-9) {
        // where along the stretch K reaches zero (K falls linearly with the distance)
        const rate = (m * G * dh + fric - g.w) / g.l;
        const sStop = rate > 0 ? K / rate : g.l;
        stations[i].stopAt = sStop;
        heat += g.l > 0 ? (fric * sStop) / g.l : 0;
        alive = false;
        stations.push({ K: 0, v: 0, U: m * G * s.hs[i + 1], heat, reached: false });
        continue;
      }
      heat += fric;
      K = Math.max(0, K2);
      stations.push({ K, v: Math.sqrt((2 * K) / m), U: m * G * s.hs[i + 1], heat, reached: true });
    }
  }
  const last = stations[stations.length - 1];
  const E0 = stations.length ? stations[0].K + stations[0].U : 0;
  const name = (i: number) => String.fromCharCode(65 + i);

  // drawing: horizontal run of each stretch = √(l² − Δh²)
  const runs = s.segs.map((g, i) => Math.sqrt(Math.max(0, g.l ** 2 - (s.hs[i + 1] - s.hs[i]) ** 2)));
  const xsAt = s.hs.map((_, i) => runs.slice(0, i).reduce((a, b) => a + b, 0));
  const W = 560, H = 230, pad = 34;
  const xMax = Math.max(xsAt[n - 1], 1), hMin = Math.min(0, ...s.hs), hMax = Math.max(...s.hs, 1);
  const sc = Math.min((W - 2 * pad) / xMax, (H - 2 * pad) / (hMax - hMin || 1));
  const X = (x: number) => pad + x * sc, Y = (h: number) => H - pad - (h - hMin) * sc;

  return (
    <div className="sim">
      <p className="sim-lead">
        Banen går fra punkt til punkt i rette stykker. Skriv højden i hvert punkt og længden af hvert stykke langs banen.
        Friktion regnes med N = mg·cos θ for stykkets hældning.
      </p>
      <div className="sim-row">
        <button type="button" className="btn btn--small" onClick={() => setS(INITIAL)}>Rutsjebane med bremsestykke</button>
        <button type="button" className="btn btn--small" onClick={() => setS({ ...INITIAL, m: "0,20 kg", v0: "0 m/s", hs: [0, 0, 1.5], segs: [{ l: 0.5, mu: 0, w: 0 }, { l: 3, mu: 0.1, w: 0 }], k0: "400 N/m", x0: "10 cm", k1: "" })}>Fjeder skyder op ad en skråning</button>
        <button type="button" className="btn btn--small" onClick={() => setS({ ...INITIAL, m: "2,0 kg", v0: "0 m/s", hs: [3, 0, 0], segs: [{ l: 5, mu: 0, w: 0 }, { l: 2, mu: 0, w: 0 }], k0: "", x0: "", k1: "500 N/m" })}>Glider ned i en fjeder</button>
      </div>
      <div className="sim-cols">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Banen">
            <svg className="sim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Banen">
              <line x1={pad} x2={W - pad} y1={Y(0)} y2={Y(0)} className="et-ground" />
              {s.segs.map((g, i) => (
                <line key={i} x1={X(xsAt[i])} y1={Y(s.hs[i])} x2={X(xsAt[i + 1])} y2={Y(s.hs[i + 1])} className={g.mu > 0 ? "et-track et-track--rough" : "et-track"} />
              ))}
              {s.hs.map((h, i) => (
                <g key={i}>
                  <circle cx={X(xsAt[i])} cy={Y(h)} r={5} className={stations[i] && !stations[i].reached ? "et-pt et-pt--no" : "et-pt"} />
                  <text x={X(xsAt[i])} y={Y(h) - 10} className="et-label" textAnchor="middle">{name(i)}</text>
                </g>
              ))}
              {stations.map((st, i) => st.stopAt !== undefined ? (() => {
                const f = s.segs[i].l ? st.stopAt! / s.segs[i].l : 0;
                const x = xsAt[i] + f * runs[i], h = s.hs[i] + f * (s.hs[i + 1] - s.hs[i]);
                return <g key={`stop${i}`}><circle cx={X(x)} cy={Y(h)} r={7} className="et-stop" /><text x={X(x)} y={Y(h) + 20} className="et-label" textAnchor="middle">stop</text></g>;
              })() : null)}
            </svg>
            <table className="sim-table" style={{ marginTop: 8 }}>
              <thead><tr><th>Punkt</th><th>Højde h (m)</th><th>Stykket til næste</th><th>Længde l (m)</th><th>μ_k</th><th>Ekstra arbejde (J)</th></tr></thead>
              <tbody>
                {s.hs.map((h, i) => (
                  <tr key={i}>
                    <td>{name(i)}</td>
                    <td><NumIn value={h} label={`Højde i ${name(i)}`} onChange={(v) => setH(i, v)} width={7} /></td>
                    {i + 1 < n ? <>
                      <td>{name(i)} → {name(i + 1)}</td>
                      <td><NumIn value={s.segs[i].l} label={`Længde ${name(i)}${name(i + 1)}`} onChange={(v) => setSeg(i, { l: v })} width={7} /></td>
                      <td><NumIn value={s.segs[i].mu} label={`Friktion ${name(i)}${name(i + 1)}`} onChange={(v) => setSeg(i, { mu: v })} width={6} /></td>
                      <td><NumIn value={s.segs[i].w} label={`Ekstra arbejde ${name(i)}${name(i + 1)}`} onChange={(v) => setSeg(i, { w: v })} width={7} /></td>
                    </> : <td colSpan={4} />}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="sim-row" style={{ marginTop: 8 }}>
              {n < 8 ? <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, hs: [...o.hs, o.hs[o.hs.length - 1]], segs: [...o.segs, { l: 10, mu: 0, w: 0 }] }))}>Tilføj punkt</button> : null}
              {n > 2 ? <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, hs: o.hs.slice(0, -1), segs: o.segs.slice(0, -1) }))}>Fjern sidste punkt</button> : null}
            </div>
            {badSeg >= 0 ? <p className="sim-msg sim-msg--bad">Stykket {name(badSeg)} → {name(badSeg + 1)} er kortere end højdeforskellen – længden måles langs banen.</p> : null}
            <p className="sim-hint">Ekstra arbejde: positivt fra en motor eller et skub, negativt fra fx luftmodstand.</p>
          </Panel>
          <Panel title="Legemet og fjedre">
            <div className="sim-row">
              <QField label="Masse" sym="m" unit="kg" value={s.m} onChange={(x) => setS((o) => ({ ...o, m: x }))} />
              <QField label="Fart i A" sym="v_A" unit="m/s" value={s.v0} onChange={(x) => setS((o) => ({ ...o, v0: x }))} />
            </div>
            <div className="sim-row" style={{ marginTop: 8 }}>
              <QField label="Fjeder i A: konstant" sym="k" unit="N/m" value={s.k0} onChange={(x) => setS((o) => ({ ...o, k0: x }))} placeholder="ingen" />
              <QField label="Sammentrykning" sym="x" unit="m" value={s.x0} onChange={(x) => setS((o) => ({ ...o, x0: x }))} placeholder="ingen" />
              <QField label={`Fjeder i ${name(n - 1)}: konstant`} sym="k" unit="N/m" value={s.k1} onChange={(x) => setS((o) => ({ ...o, k1: x }))} placeholder="ingen" />
            </div>
          </Panel>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {stations.length ? (
            <Panel title="Energien i hvert punkt">
              <Bars stations={stations} E0={E0} name={name} />
              <table className="sim-table" style={{ marginTop: 8 }}>
                <thead><tr><th>Punkt</th><th>Fart</th><th>K</th><th>U_g</th><th>Varme indtil nu</th></tr></thead>
                <tbody>
                  {stations.map((st, i) => (
                    <tr key={i}>
                      <td>{name(i)}</td>
                      <td>{st.reached ? `${fmt(st.v)} m/s` : "når ikke hertil"}</td>
                      <td>{st.reached ? `${fmt(st.K)} J` : "–"}</td>
                      <td>{st.reached ? `${fmt(st.U)} J` : "–"}</td>
                      <td>{st.reached ? `${fmt(st.heat)} J` : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {stations.map((st, i) => st.stopAt !== undefined ? (
                <p key={i} className="sim-msg">Stopper {fmt(st.stopAt, 3)} m inde på stykket {name(i)} → {name(i + 1)}
                  {s.hs[i + 1] > s.hs[i] ? " (og glider tilbage, hvis friktionen ikke kan holde det)" : ""}.</p>
              ) : null)}
              {k1 && last?.reached && last.K > 0 ? (
                <p className="sim-msg">Fjederen i {name(n - 1)} trykkes {fmt(Math.sqrt((2 * last.K) / k1))} m sammen (½kx² = K, på vandret underlag).</p>
              ) : null}
            </Panel>
          ) : <p className="sim-msg">Udfyld masse og fart i A.</p>}
        </div>
      </div>
    </div>
  );
}

function Bars({ stations, E0, name }: { stations: Station[]; E0: number; name: (i: number) => string }) {
  const W = 520, H = 200, pad = 30, n = stations.length;
  const minU = Math.min(0, ...stations.map((s) => s.U));
  const top = Math.max(E0, ...stations.map((s) => s.K + s.U + s.heat), 1) - minU;
  const bw = Math.min(56, (W - 2 * pad) / n - 14);
  const Y = (e: number) => H - pad - ((e - minU) / top) * (H - 2 * pad);
  return (
    <svg className="sim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Energisøjler">
      <line x1={pad} x2={W - pad} y1={Y(0)} y2={Y(0)} className="et-ground" />
      {stations.map((st, i) => {
        const x = pad + (i + 0.5) * ((W - 2 * pad) / n) - bw / 2;
        const parts: [number, string][] = st.reached ? [[st.U, "et-U"], [st.K, "et-K"], [st.heat, "et-Q"]] : [];
        let base = 0;
        return (
          <g key={i}>
            {parts.map(([v, cls], j) => {
              const y0 = Y(base), y1 = Y(base + v); base += v;
              return <rect key={j} x={x} width={bw} y={Math.min(y0, y1)} height={Math.abs(y1 - y0)} className={cls} />;
            })}
            <text x={x + bw / 2} y={H - 10} className="et-label" textAnchor="middle">{name(i)}</text>
            {!st.reached ? <text x={x + bw / 2} y={Y(0) - 8} className="et-label" textAnchor="middle">–</text> : null}
          </g>
        );
      })}
      <g transform={`translate(${pad},12)`} className="et-legend">
        <rect width={10} height={10} className="et-U" /><text x={14} y={9}>U_g</text>
        <rect x={56} width={10} height={10} className="et-K" /><text x={70} y={9}>K</text>
        <rect x={100} width={10} height={10} className="et-Q" /><text x={114} y={9}>varme (friktion)</text>
      </g>
    </svg>
  );
}
