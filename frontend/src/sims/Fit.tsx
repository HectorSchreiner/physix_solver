import { Axes, Frame, Panel, fmt, sx, sy, usePersisted } from "./kit";
import { report } from "./Series";

/*
 * Lineær regression og linearisering: paste x and y data (and optional δy), choose a linearizing
 * transform (direct linear, y² vs x, y vs x², y vs 1/x, log-log power law y = c·xⁿ, or exponential),
 * and get slope, intercept, standard errors, R² (or χ²_red), and a plot.
 */

type Model = "lin" | "y2_x" | "y_x2" | "y_invx" | "pow" | "exp";
type State = { model: Model; x: string; y: string; dy: string; xPred: string };

const INITIAL: State = {
  model: "y2_x",
  x: "0,20 0,40 0,60 0,80 1,00",
  y: "0,90 1,27 1,55 1,79 2,01",
  dy: "",
  xPred: "",
};

/** Parse numbers from space/comma/semicolon/newline-separated text (also strips np.array([...]) wrappers). */
export function parseList(text: string): { xs: number[]; bad: string[] } {
  const cleaned = text.replace(/np\.array\s*\(/gi, " ").replace(/[\[\]()]/g, " ");
  // Decide whether commas are separators or decimal marks: if spaces/newlines/semicolons exist and commas are followed by digits without space, treat comma as decimal
  const tokens = cleaned
    .replace(/;/g, " ")
    .replace(/,\s+/g, " ")
    .split(/[\s]+/)
    .filter(Boolean);
  const xs: number[] = [], bad: string[] = [];
  for (const tok of tokens) {
    // Handle comma-separated lists with no spaces like "1.2,1.5,2.2"
    if (tok.includes(",") && tok.includes(".")) {
      for (const sub of tok.split(",").filter(Boolean)) {
        const v = Number(sub.replace(/−/g, "-"));
        if (Number.isFinite(v)) xs.push(v); else bad.push(sub);
      }
      continue;
    }
    const v = Number(tok.replace(",", ".").replace(/−/g, "-"));
    if (Number.isFinite(v)) xs.push(v); else bad.push(tok);
  }
  return { xs, bad };
}

export function linearFit(X: number[], Y: number[], dY?: number[]) {
  const n = X.length;
  if (n < 2) return null;
  const weighted = !!dY && dY.length === n && dY.every((u) => u > 0);
  const w = weighted ? dY!.map((u) => 1 / (u * u)) : X.map(() => 1);
  let S = 0, Sx = 0, Sy = 0, Sxx = 0, Sxy = 0;
  for (let i = 0; i < n; i++) {
    S += w[i];
    Sx += w[i] * X[i];
    Sy += w[i] * Y[i];
    Sxx += w[i] * X[i] * X[i];
    Sxy += w[i] * X[i] * Y[i];
  }
  const D = S * Sxx - Sx * Sx;
  if (Math.abs(D) < 1e-18) return null;
  const a = (S * Sxy - Sx * Sy) / D;
  const b = (Sxx * Sy - Sx * Sxy) / D;

  const yMean = Sy / S;
  let ssRes = 0, ssTot = 0, chi2 = 0;
  for (let i = 0; i < n; i++) {
    const res = Y[i] - (a * X[i] + b);
    ssRes += res * res;
    ssTot += (Y[i] - yMean) ** 2;
    chi2 += w[i] * res * res;
  }
  const r2 = ssTot > 1e-18 ? 1 - ssRes / ssTot : 1;
  const s2 = n > 2 ? (weighted ? 1 : ssRes / (n - 2)) : NaN;
  const da = n > 2 || weighted ? Math.sqrt((S / D) * s2) : NaN;
  const db = n > 2 || weighted ? Math.sqrt((Sxx / D) * s2) : NaN;
  const chi2Red = weighted && n > 2 ? chi2 / (n - 2) : null;
  const syRes = n > 2 ? Math.sqrt(ssRes / (n - 2)) : NaN;
  return { n, a, b, da, db, r2, syRes, chi2Red, weighted };
}

function transform(model: Model, xs: number[], ys: number[], dys: number[]): { X: number[]; Y: number[]; dY?: number[]; xlabel: string; ylabel: string; err?: string } {
  const hasDy = dys.length === xs.length && dys.every((u) => u > 0);
  const X: number[] = [], Y: number[] = [], dY: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i], y = ys[i], u = hasDy ? dys[i] : 0;
    if (model === "lin") { X.push(x); Y.push(y); if (hasDy) dY.push(u); }
    else if (model === "y2_x") { X.push(x); Y.push(y * y); if (hasDy) dY.push(2 * Math.abs(y) * u); }
    else if (model === "y_x2") { X.push(x * x); Y.push(y); if (hasDy) dY.push(u); }
    else if (model === "y_invx") {
      if (Math.abs(x) < 1e-15) return { X: [], Y: [], xlabel: "1/x", ylabel: "y", err: "x må ikke være 0 ved 1/x." };
      X.push(1 / x); Y.push(y); if (hasDy) dY.push(u);
    } else if (model === "pow") {
      if (x <= 0 || y <= 0) return { X: [], Y: [], xlabel: "ln(x)", ylabel: "ln(y)", err: "Alle x og y skal være > 0 for log-log fit." };
      X.push(Math.log(x)); Y.push(Math.log(y)); if (hasDy) dY.push(u / y);
    } else {
      if (y <= 0) return { X: [], Y: [], xlabel: "x", ylabel: "ln(y)", err: "Alle y skal være > 0 for eksponentielt fit." };
      X.push(x); Y.push(Math.log(y)); if (hasDy) dY.push(u / y);
    }
  }
  const labels: Record<Model, [string, string]> = {
    lin: ["x", "y"],
    y2_x: ["x", "y²"],
    y_x2: ["x²", "y"],
    y_invx: ["1/x", "y"],
    pow: ["ln(x)", "ln(y)"],
    exp: ["x", "ln(y)"],
  };
  return { X, Y, dY: hasDy ? dY : undefined, xlabel: labels[model][0], ylabel: labels[model][1] };
}

export function FitTool() {
  const [s, setS] = usePersisted<State>("fit", INITIAL);
  const px = parseList(s.x), py = parseList(s.y), pdy = parseList(s.dy);
  const mismatch = px.xs.length !== py.xs.length;
  const dyMismatch = s.dy.trim() !== "" && pdy.xs.length !== px.xs.length;
  const tr = !mismatch && px.xs.length >= 2 ? transform(s.model, px.xs, py.xs, pdy.xs) : null;
  const fit = tr && !tr.err ? linearFit(tr.X, tr.Y, tr.dY) : null;
  const xp = s.xPred.trim() ? Number(s.xPred.replace(",", ".").replace(/−/g, "-")) : NaN;

  const predY = (() => {
    if (!fit || !Number.isFinite(xp)) return null;
    if (s.model === "lin") return fit.a * xp + fit.b;
    if (s.model === "y2_x") { const v = fit.a * xp + fit.b; return v >= 0 ? Math.sqrt(v) : null; }
    if (s.model === "y_x2") return fit.a * xp * xp + fit.b;
    if (s.model === "y_invx") return Math.abs(xp) > 1e-15 ? fit.a / xp + fit.b : null;
    if (s.model === "pow") return xp > 0 ? Math.exp(fit.b) * xp ** fit.a : null;
    return Math.exp(fit.a * xp + fit.b);
  })();

  return (
    <div className="sim">
      <div className="sim-row">
        <label className="sim-field"><span className="sim-field-label">Model / linearisering</span>
          <select className="sim-select" aria-label="Model" value={s.model} onChange={(e) => setS((o) => ({ ...o, model: e.target.value as Model }))}>
            <option value="lin">Lineær: y = a·x + b</option>
            <option value="y2_x">Kvadrat på y: y² = a·x + b (fx pendul T² mod l)</option>
            <option value="y_x2">Kvadrat på x: y = a·x² + b (fx fald h mod t²)</option>
            <option value="y_invx">Omvendt proportional: y = a/x + b</option>
            <option value="pow">Potens (log-log): y = c·xⁿ</option>
            <option value="exp">Eksponentiel: y = c·e^(a·x)</option>
          </select></label>
        <button type="button" className="btn btn--small" onClick={() => setS(INITIAL)}>Pendul (T² mod l)</button>
        <button type="button" className="btn btn--small" onClick={() => setS({ model: "pow", x: "1.2, 1.5, 2.2, 2.4, 3.4", y: "1.82, 1.63, 1.35, 1.29, 1.08", dy: "", xPred: "" })}>Potenslov (log-log)</button>
        <button type="button" className="btn btn--small" onClick={() => setS({ model: "lin", x: "1 2 3 4 5", y: "2,1 3,9 6,2 8,0 9,9", dy: "0,2 0,2 0,2 0,2 0,2", xPred: "6" })}>Lineær med δy</button>
      </div>

      <div className="sim-cols">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Panel title="Data (mellemrum, linjeskift eller komma)">
            <label className="sim-field" style={{ width: "100%" }}><span className="sim-field-label">x-værdier ({px.xs.length})</span>
              <textarea className="series-in" aria-label="x-værdier" rows={2} value={s.x} spellCheck={false}
                onChange={(e) => setS((o) => ({ ...o, x: e.target.value }))} /></label>
            <label className="sim-field" style={{ width: "100%", marginTop: 8 }}><span className="sim-field-label">y-værdier ({py.xs.length})</span>
              <textarea className="series-in" aria-label="y-værdier" rows={2} value={s.y} spellCheck={false}
                onChange={(e) => setS((o) => ({ ...o, y: e.target.value }))} /></label>
            <label className="sim-field" style={{ width: "100%", marginTop: 8 }}><span className="sim-field-label">Usikkerheder δy (valgfri – giver vægtet fit)</span>
              <textarea className="series-in" aria-label="Usikkerheder på y" rows={2} value={s.dy} placeholder="tom = uvægtet" spellCheck={false}
                onChange={(e) => setS((o) => ({ ...o, dy: e.target.value }))} /></label>
            <label className="sim-field" style={{ marginTop: 8 }}><span className="sim-field-label">Forudsig y ved x = (valgfri)</span>
              <input className="cyc-in" aria-label="Forudsig ved x" value={s.xPred} placeholder="tom" onChange={(e) => setS((o) => ({ ...o, xPred: e.target.value }))} /></label>
            {px.bad.length ? <p className="sim-msg sim-msg--bad" style={{ marginTop: 8 }}>Kunne ikke læse i x: {px.bad.join(", ")}</p> : null}
            {py.bad.length ? <p className="sim-msg sim-msg--bad" style={{ marginTop: 8 }}>Kunne ikke læse i y: {py.bad.join(", ")}</p> : null}
            {mismatch ? <p className="sim-msg sim-msg--bad" style={{ marginTop: 8 }}>Der skal være lige mange x- og y-værdier ({px.xs.length} mod {py.xs.length}).</p> : null}
            {dyMismatch ? <p className="sim-msg sim-msg--bad" style={{ marginTop: 8 }}>δy skal have samme længde som y ({pdy.xs.length} mod {py.xs.length}).</p> : null}
            {tr?.err ? <p className="sim-msg sim-msg--bad" style={{ marginTop: 8 }}>{tr.err}</p> : null}
          </Panel>

          {fit && tr ? (
            <Panel title={`Fit: ${tr.ylabel} = a·${tr.xlabel} + b`}>
              <dl className="sim-kv">
                <dt>Antal punkter n</dt><dd>{fit.n} ({fit.weighted ? "vægtet" : "uvægtet"})</dd>
                <dt>Hældning a</dt><dd><strong>{Number.isFinite(fit.da) ? report(fit.a, fit.da) : fmt(fit.a, 5)}</strong></dd>
                <dt>Skæring b</dt><dd><strong>{Number.isFinite(fit.db) ? report(fit.b, fit.db) : fmt(fit.b, 5)}</strong></dd>
                {s.model === "pow" ? (() => {
                  const c = Math.exp(fit.b);
                  const dc = Number.isFinite(fit.db) ? c * fit.db : NaN;
                  return <>
                    <dt>Eksponent n (= a)</dt><dd><strong>{Number.isFinite(fit.da) ? report(fit.a, fit.da) : fmt(fit.a, 4)}</strong></dd>
                    <dt>Faktor c = e^b</dt><dd><strong>{Number.isFinite(dc) ? report(c, dc) : fmt(c, 4)}</strong></dd>
                  </>;
                })() : null}
                {s.model === "exp" ? (() => {
                  const c = Math.exp(fit.b);
                  const dc = Number.isFinite(fit.db) ? c * fit.db : NaN;
                  return <><dt>Startværdi c = e^b</dt><dd><strong>{Number.isFinite(dc) ? report(c, dc) : fmt(c, 4)}</strong></dd></>;
                })() : null}
                <dt>Forklaringsgrad R²</dt><dd>{fmt(fit.r2, 5)}</dd>
                {fit.chi2Red !== null ? <><dt>Reduceret χ² / (n − 2)</dt><dd>{fmt(fit.chi2Red, 3)}</dd></> : null}
                {Number.isFinite(fit.syRes) ? <><dt>Residualspredning s_y</dt><dd>{fmt(fit.syRes, 4)}</dd></> : null}
                {predY !== null ? <><dt>Forudsagt y ved x = {fmt(xp, 4)}</dt><dd><strong>{fmt(predY, 5)}</strong></dd></> : null}
              </dl>
            </Panel>
          ) : null}
        </div>

        <div>
          {fit && tr ? (() => {
            let x0 = Math.min(...tr.X), x1 = Math.max(...tr.X);
            let y0 = Math.min(...tr.Y), y1 = Math.max(...tr.Y);
            const xSpan = Math.max(x1 - x0, 1e-6), ySpan = Math.max(y1 - y0, 1e-6);
            x0 -= 0.1 * xSpan; x1 += 0.1 * xSpan;
            y0 -= 0.15 * ySpan; y1 += 0.15 * ySpan;
            const f: Frame = { x0, x1, y0, y1, w: 480, h: 320, pad: 44 };
            return (
              <Panel title={`Graf: ${tr.ylabel} mod ${tr.xlabel}`}>
                <svg className="sim-svg" viewBox={`0 0 ${f.w} ${f.h}`} role="img" aria-label="Regressionsgraf">
                  <Axes f={f} xlabel={tr.xlabel} ylabel={tr.ylabel} />
                  <line x1={sx(f, x0)} y1={sy(f, fit.a * x0 + fit.b)} x2={sx(f, x1)} y2={sy(f, fit.a * x1 + fit.b)} stroke="#e0bb65" strokeWidth={2.2} />
                  {tr.X.map((xv, i) => (
                    <g key={i}>
                      {tr.dY ? (
                        <line x1={sx(f, xv)} x2={sx(f, xv)} y1={sy(f, tr.Y[i] - tr.dY[i])} y2={sy(f, tr.Y[i] + tr.dY[i])} stroke="#61afef" strokeWidth={1.4} />
                      ) : null}
                      <circle cx={sx(f, xv)} cy={sy(f, tr.Y[i])} r={4} fill="#61afef" />
                    </g>
                  ))}
                </svg>
              </Panel>
            );
          })() : null}
        </div>
      </div>
    </div>
  );
}
