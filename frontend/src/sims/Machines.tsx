import { toolsApi } from "../api";
import { ArrowDefs, Panel, QField, fmt, usePersisted, useSolve } from "./kit";

/*
 * Maskinediagram: heat engines, refrigerators and heat pumps between reservoirs, alone or coupled (the heat a
 * motor gives off is taken in by the next one). Fill in what you know on the arrows; the backend finds the
 * rest (W = Q_h − Q_c, e or K) and judges each machine against the 1st and 2nd law (Carnot limit, ΔS ≥ 0).
 */

type Kind = "motor" | "koeleskab" | "varmepumpe";
type M = { kind: Kind; Qh: string; Qc: string; W: string; Th: string; Tc: string; perf: string };
type State = { items: M[]; coupled: boolean };
type RM = { kind: Kind; Qh: number | null; Qc: number | null; W: number | null; Th: number | null; Tc: number | null; perf: number | null;
  carnot?: number; dS?: number; verdict: string | null };
type Res = { machines: RM[]; total: { W?: number; e?: number } };

const blank = (kind: Kind): M => ({ kind, Qh: "", Qc: "", W: "", Th: "", Tc: "", perf: "" });
const INITIAL: State = { items: [{ ...blank("motor"), Qh: "1000 J", Qc: "500 J" }, { ...blank("motor"), Qc: "300 J" }], coupled: true };
const PERF: Record<Kind, string> = { motor: "e", koeleskab: "K_R", varmepumpe: "K_P" };
const NAME: Record<Kind, string> = { motor: "Motor", koeleskab: "Køleskab", varmepumpe: "Varmepumpe" };

export function MachinesTool() {
  const [s, setS] = usePersisted<State>("machines", INITIAL);
  const { data, error } = useSolve<Res>(() => toolsApi.machines<Res>({ items: s.items, coupled: s.coupled }), [JSON.stringify(s)]);
  const res = error ? null : data;
  const set = (i: number, patch: Partial<M>) => setS((o) => ({ ...o, items: o.items.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));

  return (
    <div className="sim">
      <p className="sim-lead">
        Alle varmer og arbejder er størrelser (positive tal). Skriv det, du kender – resten regnes ud. "Koblet" betyder, at
        den varme, maskine 1 afgiver, er den varme, maskine 2 optager (en kombineret motor).
      </p>
      <div className="sim-row">
        <button type="button" className="btn btn--small" onClick={() => setS({ items: [{ ...blank("motor"), Qh: "1000 J", W: "400 J", Th: "500 K", Tc: "300 K" }], coupled: false })}>Én motor</button>
        <button type="button" className="btn btn--small" onClick={() => setS({ items: [{ ...blank("koeleskab"), W: "150 J", perf: "2,5", Th: "22 °C", Tc: "-18 °C" }], coupled: false })}>Køleskab</button>
        <button type="button" className="btn btn--small" onClick={() => setS({ items: [{ ...blank("varmepumpe"), perf: "4,3", Th: "35 °C", Tc: "-10 °C" }], coupled: false })}>Varmepumpe</button>
        <button type="button" className="btn btn--small" onClick={() => setS(INITIAL)}>Kombineret motor</button>
        <label className="sim-check"><input type="checkbox" checked={s.coupled} onChange={(e) => setS((o) => ({ ...o, coupled: e.target.checked }))} />Koblet</label>
        {s.items.length < 3 ? <button type="button" className="btn btn--small" onClick={() => setS((o) => ({ ...o, items: [...o.items, blank("motor")] }))}>Tilføj maskine</button> : null}
      </div>
      <div className="sim-cols">
        <Panel title="Diagram">
          <Diagram s={s} res={res} />
        </Panel>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {s.items.map((m, i) => {
            const r = res?.machines[i];
            const ph = (k: keyof RM, unit: string, scale = 1) => (r && r[k] !== null && r[k] !== undefined ? `${fmt((r[k] as number) * scale)} ${unit}`.trim() : "?");
            return (
              <Panel key={i} title={`Maskine ${i + 1}`} actions={
                s.items.length > 1 ? <button type="button" className="link-btn" onClick={() => setS((o) => ({ ...o, items: o.items.filter((_, j) => j !== i) }))}>Fjern</button> : null
              }>
                <div className="sim-row">
                  <label className="sim-field"><span className="sim-field-label">Type</span>
                    <select className="sim-select" value={m.kind} onChange={(e) => set(i, { kind: e.target.value as Kind, perf: "" })}>
                      <option value="motor">Motor (varmemaskine)</option><option value="koeleskab">Køleskab</option><option value="varmepumpe">Varmepumpe</option>
                    </select></label>
                  <QField label="Varm side" sym="Q_h" unit="J" value={m.Qh} onChange={(v) => set(i, { Qh: v })} placeholder={ph("Qh", "J")} />
                  <QField label="Kold side" sym="Q_c" unit="J" value={m.Qc} onChange={(v) => set(i, { Qc: v })} placeholder={ph("Qc", "J")} />
                  <QField label="Arbejde" sym="W" unit="J" value={m.W} onChange={(v) => set(i, { W: v })} placeholder={ph("W", "J")} />
                  <QField label={m.kind === "motor" ? "Effektivitet" : "Ydelsesfaktor"} sym={PERF[m.kind]} unit="" value={m.perf} onChange={(v) => set(i, { perf: v })} placeholder={ph("perf", "")} width={7} />
                  <QField label="T varm" sym="T_h" unit="K" value={m.Th} onChange={(v) => set(i, { Th: v })} placeholder={ph("Th", "K")} />
                  <QField label="T kold" sym="T_c" unit="K" value={m.Tc} onChange={(v) => set(i, { Tc: v })} placeholder={ph("Tc", "K")} />
                </div>
                {r ? (
                  <dl className="sim-kv" style={{ marginTop: 8 }}>
                    {r.carnot !== undefined ? <><dt>Carnot-grænse</dt><dd>{PERF[m.kind]} ≤ {fmt(r.carnot)}{r.perf !== null ? ` (denne: ${fmt(r.perf)} = ${fmt((r.perf / r.carnot) * 100, 3)} % af Carnot)` : ""}</dd></> : null}
                    {r.dS !== undefined ? <><dt>ΔS for omgivelserne pr. cyklus</dt><dd>{fmt(r.dS)} J/K</dd></> : null}
                    {r.verdict ? <><dt>Vurdering</dt><dd className={r.verdict.startsWith("umulig") ? "sim-neg" : ""}>{r.verdict}</dd></> : null}
                  </dl>
                ) : null}
              </Panel>
            );
          })}
          {res?.total.e !== undefined ? (
            <Panel title="Samlet">
              <dl className="sim-kv"><dt>Samlet arbejde</dt><dd>{fmt(res.total.W)} J</dd><dt>Samlet effektivitet W/Q<sub>h,1</sub></dt><dd>{fmt(res.total.e)}</dd></dl>
            </Panel>
          ) : null}
          {error ? <p className="sim-msg sim-msg--bad" role="alert">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}

function Diagram({ s, res }: { s: State; res: Res | null }) {
  const n = s.items.length;
  const coupled = s.coupled && n > 1;
  const W = 480, rowH = 150, H = coupled ? 60 + n * rowH + 30 : 230;
  const val = (i: number, k: "Qh" | "Qc" | "W" | "Th" | "Tc") => {
    const r = res?.machines[i]?.[k];
    if (r === null || r === undefined) return "?";
    return k === "Th" || k === "Tc" ? `${fmt(r)} K` : `${fmt(r)} J`;
  };
  if (!coupled) {
    const cw = W / n;
    return (
      <svg className="sim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Maskinediagram">
        <ArrowDefs id="mharrow" color="#e06c75" /><ArrowDefs id="mcarrow" color="#56a8f5" /><ArrowDefs id="mwarrow" color="#e0bb65" />
        {s.items.map((m, i) => {
          const cx = cw * i + cw / 2, rev = m.kind !== "motor";
          return (
            <g key={i}>
              <rect x={cx - 70} y={10} width={140} height={34} rx={4} className="mach-hot" /><text x={cx} y={32} className="mach-t" textAnchor="middle">T_h = {val(i, "Th")}</text>
              <rect x={cx - 70} y={H - 44} width={140} height={34} rx={4} className="mach-cold" /><text x={cx} y={H - 22} className="mach-t" textAnchor="middle">T_c = {val(i, "Tc")}</text>
              <circle cx={cx} cy={H / 2} r={30} className="mach-m" /><text x={cx} y={H / 2 + 4} className="mach-t" textAnchor="middle">{NAME[m.kind]}</text>
              <line x1={cx} y1={rev ? H / 2 - 30 : 44} x2={cx} y2={rev ? 44 : H / 2 - 30} className="mach-qh" markerEnd="url(#mharrow)" />
              <text x={cx + 8} y={(44 + H / 2 - 30) / 2 + 4} className="mach-v">Q_h = {val(i, "Qh")}</text>
              <line x1={cx} y1={rev ? H - 44 : H / 2 + 30} x2={cx} y2={rev ? H / 2 + 30 : H - 44} className="mach-qc" markerEnd="url(#mcarrow)" />
              <text x={cx + 8} y={(H / 2 + 30 + H - 44) / 2 + 4} className="mach-v">Q_c = {val(i, "Qc")}</text>
              <line x1={rev ? cx + 72 : cx + 30} y1={H / 2} x2={rev ? cx + 30 : cx + 72} y2={H / 2} className="mach-w" markerEnd="url(#mwarrow)" />
              <text x={cx + 34} y={H / 2 - 8} className="mach-v">W = {val(i, "W")}</text>
            </g>
          );
        })}
      </svg>
    );
  }
  const cx = W / 2 - 40;
  return (
    <svg className="sim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Koblede maskiner">
      <ArrowDefs id="mharrow" color="#e06c75" /><ArrowDefs id="mcarrow" color="#56a8f5" /><ArrowDefs id="mwarrow" color="#e0bb65" />
      <rect x={cx - 90} y={10} width={180} height={34} rx={4} className="mach-hot" /><text x={cx} y={32} className="mach-t" textAnchor="middle">T_h = {val(0, "Th")}</text>
      {s.items.map((_, i) => {
        const top = 44 + i * rowH, cy = top + rowH / 2;
        const last = i === n - 1;
        return (
          <g key={i}>
            <line x1={cx} y1={top} x2={cx} y2={cy - 28} className="mach-qh" markerEnd="url(#mharrow)" />
            <text x={cx + 8} y={top + 22} className="mach-v">Q_h{i + 1} = {val(i, "Qh")}</text>
            <circle cx={cx} cy={cy} r={28} className="mach-m" /><text x={cx} y={cy + 4} className="mach-t" textAnchor="middle">M{i + 1}</text>
            <line x1={cx + 28} y1={cy} x2={cx + 80} y2={cy} className="mach-w" markerEnd="url(#mwarrow)" />
            <text x={cx + 86} y={cy + 4} className="mach-v">W{i + 1} = {val(i, "W")}</text>
            <line x1={cx} y1={cy + 28} x2={cx} y2={top + rowH - (last ? 4 : 0)} className="mach-qc" markerEnd="url(#mcarrow)" />
            <text x={cx + 8} y={cy + 52} className="mach-v">Q_c{i + 1} = {val(i, "Qc")}</text>
            {!last ? <><rect x={cx - 90} y={top + rowH - 4} width={180} height={8} rx={3} className="mach-mid" />
              <text x={cx - 96} y={top + rowH + 4} className="mach-v" textAnchor="end">{val(i, "Tc")}</text></> : null}
          </g>
        );
      })}
      <rect x={cx - 90} y={44 + n * rowH} width={180} height={34} rx={4} className="mach-cold" />
      <text x={cx} y={44 + n * rowH + 22} className="mach-t" textAnchor="middle">T_c = {val(n - 1, "Tc")}</text>
    </svg>
  );
}
