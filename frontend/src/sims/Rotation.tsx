import { NumIn, Panel, QField, fmt, usePersisted, useSI } from "./kit";

const G = 9.82;

/* ------------------------------------------------------------------ Inertimomentbygger
 * A body built from parts around one axis (perpendicular to the drawing). Each part has its own moment about
 * its centre of mass and is moved out to the distance d with Steiner: I = I_cm + Md². A hole is a part with
 * negative mass, taken from the surface density of the first disc or plate.
 */

type Kind = "punkt" | "skive" | "ring" | "kugle" | "skal" | "stang" | "plade" | "hul";
type Part = { kind: Kind; M: number; R: number; b: number; d: number };
const KINDS: Record<Kind, { label: string; size: string; c?: number }> = {
  punkt: { label: "Punktmasse", size: "" },
  skive: { label: "Massiv skive / cylinder", size: "R", c: 1 / 2 },
  ring: { label: "Tynd ring", size: "R", c: 1 },
  kugle: { label: "Massiv kugle", size: "R", c: 2 / 5 },
  skal: { label: "Kugleskal", size: "R", c: 2 / 3 },
  stang: { label: "Tynd stang (akse ⊥ stangen)", size: "L", c: 1 / 12 },
  plade: { label: "Rektangulær plade a × b", size: "a, b" },
  hul: { label: "Hul i den første skive/plade", size: "r" },
};
type InertiaState = { parts: Part[]; omega: string };
const INERTIA_INITIAL: InertiaState = {
  parts: [{ kind: "skive", M: 2, R: 0.2, b: 0, d: 0 }, { kind: "hul", M: 0, R: 0.05, b: 0, d: 0.1 }], omega: "",
};

function partI(p: Part, parts: Part[]): { M: number; Icm: number } {
  if (p.kind === "hul") {
    const host = parts.find((q) => q.kind === "skive" || q.kind === "plade");
    if (!host) return { M: NaN, Icm: NaN };
    const area = host.kind === "skive" ? Math.PI * host.R ** 2 : host.R * host.b;
    const M = -(host.M / area) * Math.PI * p.R ** 2;
    return { M, Icm: 0.5 * M * p.R ** 2 };
  }
  if (p.kind === "punkt") return { M: p.M, Icm: 0 };
  if (p.kind === "plade") return { M: p.M, Icm: (p.M * (p.R ** 2 + p.b ** 2)) / 12 };
  return { M: p.M, Icm: KINDS[p.kind].c! * p.M * p.R ** 2 };
}

export function InertiaTool() {
  const [s, setS] = usePersisted<InertiaState>("inertia", INERTIA_INITIAL);
  const omega = useSI(s.omega, "rad/s").value;
  const set = (i: number, patch: Partial<Part>) => setS((o) => ({ ...o, parts: o.parts.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const rows = s.parts.map((p) => { const { M, Icm } = partI(p, s.parts); return { M, Icm, st: M * p.d ** 2, I: Icm + M * p.d ** 2 }; });
  const total = rows.reduce((a, r) => a + r.I, 0), mass = rows.reduce((a, r) => a + r.M, 0);
  const noHost = s.parts.some((p) => p.kind === "hul") && !s.parts.some((p) => p.kind === "skive" || p.kind === "plade");

  // drawing: the axis at the origin, every part centred at distance d along +x
  const W = 420, H = 260, ext = Math.max(...s.parts.map((p) => p.d + Math.max(p.R, p.b / 2, 0.01)), 0.05);
  const sc = (Math.min(W, H) / 2 - 20) / ext, cx = W / 2, cy = H / 2;
  return (
    <div className="sim">
      <p className="sim-lead">Aksen står vinkelret på tegningen i ×. Hver del flyttes ud til afstanden d fra aksen med Steiners sætning: I = I_cm + Md².</p>
      <div className="sim-row">
        <button type="button" className="btn btn--small" onClick={() => setS(INERTIA_INITIAL)}>Skive med hul</button>
        <button type="button" className="btn btn--small" onClick={() => setS({ omega: "", parts: [{ kind: "stang", M: 1, R: 1, b: 0, d: 0.5 }] })}>Stang om enden</button>
        <button type="button" className="btn btn--small" onClick={() => setS({ omega: "", parts: [{ kind: "stang", M: 0.5, R: 1, b: 0, d: 0 }, { kind: "punkt", M: 1, R: 0, b: 0, d: 0.5 }, { kind: "punkt", M: 1, R: 0, b: 0, d: 0.5 }] })}>Hantel</button>
      </div>
      <div className="sim-cols">
        <Panel title="Delene">
          <table className="sim-table">
            <thead><tr><th>Del</th><th>M (kg)</th><th>Størrelse (m)</th><th>d (m)</th><th>I (kg·m²)</th><th /></tr></thead>
            <tbody>
              {s.parts.map((p, i) => (
                <tr key={i}>
                  <td><select className="sim-select" aria-label={`Type af del ${i + 1}`} value={p.kind} onChange={(e) => set(i, { kind: e.target.value as Kind })}>
                    {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select></td>
                  <td>{p.kind === "hul" ? <span className="sim-hint">{fmt(rows[i].M, 3)}</span> : <NumIn value={p.M} label={`Masse af del ${i + 1}`} onChange={(v) => set(i, { M: v })} width={6} />}</td>
                  <td>
                    {KINDS[p.kind].size ? <span className="sim-field-row">{KINDS[p.kind].size === "a, b" ? "a" : KINDS[p.kind].size}
                      <NumIn value={p.R} label={`Størrelse af del ${i + 1}`} onChange={(v) => set(i, { R: v })} width={6} />
                      {p.kind === "plade" ? <>b<NumIn value={p.b} label={`Bredde b af del ${i + 1}`} onChange={(v) => set(i, { b: v })} width={6} /></> : null}</span> : "–"}
                  </td>
                  <td><NumIn value={p.d} label={`Afstand d for del ${i + 1}`} onChange={(v) => set(i, { d: v })} width={6} /></td>
                  <td>{fmt(rows[i].I)}</td>
                  <td>{s.parts.length > 1 ? <button type="button" className="link-btn" aria-label={`Slet del ${i + 1}`} onClick={() => setS((o) => ({ ...o, parts: o.parts.filter((_, j) => j !== i) }))}>×</button> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" className="btn btn--small" style={{ marginTop: 8 }} onClick={() => setS((o) => ({ ...o, parts: [...o.parts, { kind: "punkt", M: 1, R: 0.1, b: 0.1, d: 0.2 }] }))}>Tilføj del</button>
          {noHost ? <p className="sim-msg sim-msg--bad">Et hul skal sidde i en skive eller plade – tilføj den først.</p> : null}
          <svg className="sim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Legemet set langs aksen" style={{ marginTop: 10 }}>
            {s.parts.map((p, i) => {
              const x = cx + p.d * sc;
              if (p.kind === "punkt") return <circle key={i} cx={x} cy={cy} r={6} className="in-pt" />;
              if (p.kind === "stang") return <line key={i} x1={x - (p.R / 2) * sc} x2={x + (p.R / 2) * sc} y1={cy} y2={cy} className="in-rod" />;
              if (p.kind === "plade") return <rect key={i} x={x - (p.R / 2) * sc} y={cy - (p.b / 2) * sc} width={p.R * sc} height={p.b * sc} className="in-body" />;
              if (p.kind === "hul") return <circle key={i} cx={x} cy={cy} r={p.R * sc} className="in-hole" />;
              return <circle key={i} cx={x} cy={cy} r={p.R * sc} className={p.kind === "ring" || p.kind === "skal" ? "in-ring" : "in-body"} />;
            })}
            <text x={cx} y={cy + 5} className="in-axis" textAnchor="middle">×</text>
          </svg>
        </Panel>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Resultat">
            <table className="sim-table">
              <thead><tr><th>Del</th><th>I_cm</th><th>Md²</th><th>I</th></tr></thead>
              <tbody>
                {rows.map((r, i) => <tr key={i}><td>{i + 1}. {KINDS[s.parts[i].kind].label.toLowerCase()}</td><td>{fmt(r.Icm)}</td><td>{fmt(r.st)}</td><td>{fmt(r.I)}</td></tr>)}
              </tbody>
            </table>
            <dl className="sim-kv" style={{ marginTop: 8 }}>
              <dt>Samlet inertimoment om aksen</dt><dd><strong>{fmt(total)} kg·m²</strong></dd>
              <dt>Samlet masse</dt><dd>{fmt(mass)} kg</dd>
            </dl>
          </Panel>
          <Panel title="Hvis det roterer">
            <QField label="Vinkelhastighed" sym="\omega" unit="rad/s" value={s.omega} onChange={(x) => setS((o) => ({ ...o, omega: x }))} placeholder="fx 120 rpm" />
            {omega !== undefined && Number.isFinite(total) ? (
              <dl className="sim-kv" style={{ marginTop: 8 }}>
                <dt>Rotationsenergi ½Iω²</dt><dd>{fmt(0.5 * total * omega ** 2)} J</dd>
                <dt>Impulsmoment Iω</dt><dd>{fmt(total * omega)} kg·m²/s</dd>
              </dl>
            ) : null}
          </Panel>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Trisse og lod
 * A string over a pulley with mass (I = cMR², or I given). One hanging mass alone, two hanging masses
 * (Atwood with a heavy pulley), or one mass on a table (with friction) pulled by a hanging one. Newton 2 for
 * each mass, τ = Iα for the pulley and a = αR give a, both string forces and, after a drop h, v, ω and t.
 */

type PulleyState = { mode: "alene" | "atwood" | "bord"; m1: string; m2: string; mu: string; Mp: string; R: string; c: string; h: string };
const PULLEY_INITIAL: PulleyState = { mode: "alene", m1: "2,0 kg", m2: "1,0 kg", mu: "0,20", Mp: "4,0 kg", R: "0,20 m", c: "0,5", h: "1,0 m" };

export function PulleyTool() {
  const [s, setS] = usePersisted<PulleyState>("pulley", PULLEY_INITIAL);
  const set = (k: keyof PulleyState) => (x: string) => setS((o) => ({ ...o, [k]: x }));
  const m1 = useSI(s.m1, "kg").value, m2 = useSI(s.m2, "kg").value, Mp = useSI(s.Mp, "kg").value;
  const R = useSI(s.R, "m").value, h = useSI(s.h, "m").value;
  const c = Number(s.c.replace(",", ".")), mu = Number(s.mu.replace(",", "."));
  const I = Mp !== undefined && R ? c * Mp * R * R : undefined;
  const ok = m1 && R && I !== undefined && Number.isFinite(I) && (s.mode === "alene" || m2) && (s.mode !== "bord" || Number.isFinite(mu));

  let a = 0, T1 = 0, T2 = 0, still = false;
  if (ok) {
    const Ieff = I! / (R! * R!);
    if (s.mode === "alene") { a = (m1! * G) / (m1! + Ieff); T1 = m1! * (G - a); }
    else if (s.mode === "atwood") { a = ((m1! - m2!) * G) / (m1! + m2! + Ieff); T1 = m1! * (G - a); T2 = m2! * (G + a); }
    else {
      const drive = m1! * G - mu * m2! * G;
      if (drive <= 0) { still = true; a = 0; T1 = m1! * G; T2 = T1; }
      else { a = drive / (m1! + m2! + Ieff); T1 = m1! * (G - a); T2 = m2! * a + mu * m2! * G; }
    }
  }
  const v = h && a > 0 ? Math.sqrt(2 * a * h) : undefined;

  return (
    <div className="sim">
      <div className="sim-row">
        <div className="sim-tabs" role="group" aria-label="Opstilling">
          <button type="button" className={s.mode === "alene" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "alene" }))}>Ét lod</button>
          <button type="button" className={s.mode === "atwood" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "atwood" }))}>To lodder (Atwood)</button>
          <button type="button" className={s.mode === "bord" ? "is-on" : ""} onClick={() => setS((o) => ({ ...o, mode: "bord" }))}>Klods på bord + lod</button>
        </div>
      </div>
      <div className="sim-cols">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Opstilling">
            <div className="sim-row">
              <QField label={s.mode === "bord" ? "Hængende lod" : s.mode === "atwood" ? "Tungeste lod" : "Lod"} sym="m_1" unit="kg" value={s.m1} onChange={set("m1")} />
              {s.mode !== "alene" ? <QField label={s.mode === "bord" ? "Klods på bordet" : "Letteste lod"} sym="m_2" unit="kg" value={s.m2} onChange={set("m2")} /> : null}
              {s.mode === "bord" ? <label className="sim-field"><span className="sim-field-label">μ_k på bordet</span>
                <input className="cyc-in" aria-label="Friktionskoefficient" value={s.mu} onChange={(e) => set("mu")(e.target.value)} /></label> : null}
            </div>
            <div className="sim-row" style={{ marginTop: 8 }}>
              <QField label="Trissens masse" sym="M" unit="kg" value={s.Mp} onChange={set("Mp")} />
              <QField label="Trissens radius" sym="R" unit="m" value={s.R} onChange={set("R")} />
              <label className="sim-field"><span className="sim-field-label">Trissens form</span>
                <select className="sim-select" value={s.c} onChange={(e) => set("c")(e.target.value)}>
                  <option value="0,5">massiv skive (½MR²)</option><option value="1">ring (MR²)</option><option value="0">masseløs</option>
                </select></label>
              <QField label="Faldhøjde" sym="h" unit="m" value={s.h} onChange={set("h")} />
            </div>
          </Panel>
          {ok ? (
            <Panel title="Resultat">
              {still ? <p className="sim-msg">Loddet kan ikke trække klodsen (m₁g ≤ μm₂g) – intet bevæger sig, hvis det starter i hvile.</p> : null}
              <dl className="sim-kv">
                <dt>Trissens inertimoment I</dt><dd>{fmt(I)} kg·m²</dd>
                <dt>Acceleration a</dt><dd><strong>{fmt(a)} m/s²</strong>{s.mode === "atwood" && a < 0 ? " (m₂ er tungest – det går den anden vej)" : ""}</dd>
                <dt>Trissens vinkelacceleration α = a/R</dt><dd>{fmt(a / R!)} rad/s²</dd>
                <dt>Snorkraft ved {s.mode === "bord" ? "loddet" : s.mode === "atwood" ? "m₁" : "loddet"}</dt><dd>{fmt(T1)} N</dd>
                {s.mode !== "alene" ? <><dt>Snorkraft ved {s.mode === "bord" ? "klodsen" : "m₂"}</dt><dd>{fmt(T2)} N</dd></> : null}
                {v !== undefined ? <>
                  <dt>Efter {fmt(h, 3)} m fra hvile: fart</dt><dd>{fmt(v)} m/s</dd>
                  <dt>Trissens vinkelhastighed</dt><dd>{fmt(v / R!)} rad/s</dd>
                  <dt>Tid</dt><dd>{fmt(Math.sqrt((2 * h!) / a))} s</dd>
                </> : null}
              </dl>
              <p className="sim-hint">
                {s.mode === "alene" ? "m₁g − T = m₁a, TR = Iα, a = αR ⇒ a = m₁g / (m₁ + I/R²)."
                  : s.mode === "atwood" ? "a = (m₁ − m₂)g / (m₁ + m₂ + I/R²). Med tung trisse er de to snorkræfter forskellige."
                  : "a = (m₁g − μm₂g) / (m₁ + m₂ + I/R²)."}
              </p>
            </Panel>
          ) : <p className="sim-msg">Udfyld masserne og trissen.</p>}
        </div>
        <Panel title="Tegning">
          <PulleyPicture mode={s.mode} />
        </Panel>
      </div>
    </div>
  );
}

function PulleyPicture({ mode }: { mode: PulleyState["mode"] }) {
  const W = 360, H = 280;
  const px = mode === "bord" ? 250 : 180, py = 60, r = 30;
  return (
    <svg className="sim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Trisse og lod">
      <line x1={px} y1={py} x2={px} y2={20} className="pl-string" />
      <line x1={px - 40} x2={px + 40} y1={18} y2={18} className="pl-ceil" />
      <circle cx={px} cy={py} r={r} className="pl-wheel" /><circle cx={px} cy={py} r={3} className="pl-hub" />
      {mode === "bord" ? <>
        <rect x={20} y={py + r} width={px - 20} height={10} className="pl-table" />
        <line x1={110} y1={py - r} x2={px} y2={py - r} className="pl-string" />
        <rect x={60} y={py - r - 22} width={50} height={44} className="pl-m2" /><text x={85} y={py - r + 5} textAnchor="middle" className="pl-t">m₂</text>
        <line x1={px + r} y1={py} x2={px + r} y2={190} className="pl-string" />
        <rect x={px + r - 22} y={190} width={44} height={44} className="pl-m1" /><text x={px + r} y={217} textAnchor="middle" className="pl-t">m₁</text>
      </> : <>
        <line x1={px + r} y1={py} x2={px + r} y2={180} className="pl-string" />
        <rect x={px + r - 22} y={180} width={44} height={50} className="pl-m1" /><text x={px + r} y={210} textAnchor="middle" className="pl-t">m₁</text>
        {mode === "atwood" ? <>
          <line x1={px - r} y1={py} x2={px - r} y2={140} className="pl-string" />
          <rect x={px - r - 20} y={140} width={40} height={40} className="pl-m2" /><text x={px - r} y={165} textAnchor="middle" className="pl-t">m₂</text>
        </> : null}
      </>}
      <text x={px} y={py + 5} textAnchor="middle" className="pl-t" dy={-r - 8}>M, R</text>
    </svg>
  );
}
