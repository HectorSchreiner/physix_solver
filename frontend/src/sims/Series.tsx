import { Panel, fmt, usePersisted } from "./kit";
import { daNumber } from "../numfmt";

/*
 * Måleserie: paste repeated measurements and get mean, spread (n − 1), the uncertainty of the mean, the
 * result rounded by the reporting rule, and a standard score against a known value or a second series.
 */

type State = { a: string; b: string; x0: string; dep: boolean };
const INITIAL: State = { a: "9,79 9,85 9,83 9,90 9,81 9,86 9,84 9,88 9,80", b: "", x0: "9,82", dep: false };

/** "9,79 9,85; 9.83\n…" → numbers; anything unreadable is reported. */
function parse(text: string): { xs: number[]; bad: string[] } {
  const parts = text.replace(/;/g, " ").replace(/\t/g, " ").split(/[\s]+/).filter(Boolean);
  const xs: number[] = [], bad: string[] = [];
  for (const p of parts) {
    const v = Number(p.replace(",", ".").replace(/−/g, "-"));
    if (Number.isFinite(v)) xs.push(v); else bad.push(p);
  }
  return { xs, bad };
}

function stats(xs: number[]) {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const s = n > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : NaN;
  return { n, mean, s, sm: s / Math.sqrt(n) };
}

/** The reporting rule: 2 significant digits if the uncertainty starts with 1–3, otherwise 1; the value to the same place. */
export function report(value: number, unc: number): string {
  if (!Number.isFinite(unc) || unc <= 0) return daNumber(String(value));
  const decimalsFor = (u: number) => {
    const e = Math.floor(Math.log10(u));
    const first = Math.floor(u / 10 ** e + 1e-9);
    return -(e - (first < 4 ? 1 : 0));
  };
  let dec = decimalsFor(unc);
  const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
  const u = round(unc, dec);
  const again = decimalsFor(u); // rounding can carry over: 0,0396 → 0,040 starts with 4 → 0,04
  if (again < dec) dec = again;
  const show = (x: number) => (dec > 0 ? round(x, dec).toFixed(dec) : String(round(x, dec)));
  return `${daNumber(show(value))} ± ${daNumber(show(round(unc, dec)))}`;
}

const verdict = (z: number) => (z <= 1 ? "fint" : z <= 2 ? "ok" : z <= 3 ? "gråzone" : "forkast – systematisk fejl");

export function SeriesTool() {
  const [s, setS] = usePersisted<State>("series", INITIAL);
  const A = parse(s.a), B = parse(s.b);
  const a = A.xs.length ? stats(A.xs) : null, b = B.xs.length ? stats(B.xs) : null;
  const x0 = s.x0.trim() ? Number(s.x0.replace(",", ".").replace(/−/g, "-")) : NaN;
  const row = (label: string, st: ReturnType<typeof stats>) => (
    <dl className="sim-kv">
      <dt>Antal målinger n</dt><dd>{st.n}</dd>
      <dt>Middelværdi x̄</dt><dd>{fmt(st.mean, 6)}</dd>
      <dt>Spredning δx (n − 1)</dt><dd>{st.n > 1 ? fmt(st.s) : "– (kræver mindst 2 målinger)"}</dd>
      <dt>Usikkerhed på middelværdien δx̄ = δx/√n</dt><dd>{st.n > 1 ? fmt(st.sm) : "–"}</dd>
      <dt>Relativ usikkerhed δx̄/|x̄|</dt><dd>{st.n > 1 && st.mean ? `${fmt((st.sm / Math.abs(st.mean)) * 100, 3)} %` : "–"}</dd>
      <dt>{label} afrapporteret</dt><dd><strong>{st.n > 1 ? report(st.mean, st.sm) : "–"}</strong></dd>
    </dl>
  );
  return (
    <div className="sim">
      <p className="sim-lead">Indsæt målingerne adskilt af mellemrum, linjeskift eller semikolon. Decimalkomma og -punktum virker begge.</p>
      <div className="sim-cols">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Måleserie A">
            <textarea className="series-in" aria-label="Målinger i serie A" value={s.a} rows={4} spellCheck={false}
              onChange={(e) => setS((o) => ({ ...o, a: e.target.value }))} />
            {A.bad.length ? <p className="sim-msg sim-msg--bad">Kunne ikke læse {A.bad.map((x) => `'${x}'`).join(", ")}.</p> : null}
          </Panel>
          <Panel title="Sammenlign med">
            <label className="sim-field"><span className="sim-field-label">Kendt (forventet) værdi x₀</span>
              <input className="cyc-in" aria-label="Kendt værdi" value={s.x0} placeholder="tom = ingen" onChange={(e) => setS((o) => ({ ...o, x0: e.target.value }))} /></label>
            <label className="sim-field" style={{ marginTop: 8 }}><span className="sim-field-label">Måleserie B (fx et andet instrument)</span>
              <textarea className="series-in" aria-label="Målinger i serie B" value={s.b} rows={3} spellCheck={false} placeholder="tom = ingen"
                onChange={(e) => setS((o) => ({ ...o, b: e.target.value }))} /></label>
            {B.bad.length ? <p className="sim-msg sim-msg--bad">Kunne ikke læse {B.bad.map((x) => `'${x}'`).join(", ")}.</p> : null}
            <label className="sim-check"><input type="checkbox" checked={s.dep} onChange={(e) => setS((o) => ({ ...o, dep: e.target.checked }))} />A og B er afhængige</label>
          </Panel>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {a ? <Panel title="Serie A">{row("Resultat", a)}</Panel> : <p className="sim-msg">Skriv mindst én måling i serie A.</p>}
          {b ? <Panel title="Serie B">{row("Resultat", b)}</Panel> : null}
          {a && a.n > 1 && (Number.isFinite(x0) || (b && b.n > 1)) ? (
            <Panel title="Standardscore">
              <dl className="sim-kv">
                {Number.isFinite(x0) ? (() => {
                  const z = Math.abs(a.mean - x0) / a.sm;
                  return <><dt>A mod x₀: z = |x̄ − x₀| / δx̄</dt><dd>{fmt(z, 3)} – {verdict(z)}</dd></>;
                })() : null}
                {Number.isFinite(x0) && b && b.n > 1 ? (() => {
                  const z = Math.abs(b.mean - x0) / b.sm;
                  return <><dt>B mod x₀</dt><dd>{fmt(z, 3)} – {verdict(z)}</dd></>;
                })() : null}
                {b && b.n > 1 ? (() => {
                  const d = s.dep ? a.sm + b.sm : Math.sqrt(a.sm ** 2 + b.sm ** 2);
                  const z = Math.abs(a.mean - b.mean) / d;
                  return <><dt>A mod B: z = |x̄_A − x̄_B| / {s.dep ? "(δx̄_A + δx̄_B)" : "√(δx̄_A² + δx̄_B²)"}</dt><dd>{fmt(z, 3)} – {verdict(z)}</dd></>;
                })() : null}
              </dl>
              <p className="sim-hint">z ≤ 1 fint · 1–2 ok · 2–3 gråzone · over 3 forkast.</p>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
