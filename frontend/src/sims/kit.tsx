import { ReactNode, createContext, useContext, useEffect, useRef, useState } from "react";
import { calcApi } from "../api";
import { daNumber } from "../numfmt";
import { Tex } from "../components/Math";

/*
 * Building blocks shared by the visual tools (Værktøjer › Simuleringer): remembered state, value fields
 * that understand units ("2,0 atm", "55,1 L"), Danish number formatting and SVG axes.
 */

/**
 * Where a simulator keeps its settings. On the tools page that is localStorage; a simulator placed on a page
 * (a draft) gets its own store, saved with the page, so it keeps its numbers apart from the tools page.
 */
export type SimStore = { get(key: string): unknown; set(key: string, value: unknown): void };
export const SimStoreContext = createContext<SimStore | null>(null);

const merge = <T,>(initial: T, saved: unknown): T =>
  initial && typeof initial === "object" && !Array.isArray(initial) && saved && typeof saved === "object"
    ? ({ ...initial, ...saved } as T) : (saved as T);

/** useState that is remembered, so a tool looks the same after switching view or restarting. */
export function usePersisted<T>(key: string, initial: T): [T, (v: T | ((old: T) => T)) => void] {
  const full = `physix.sim.${key}`;
  const store = useContext(SimStoreContext);
  const storeRef = useRef(store);
  storeRef.current = store;
  const [v, setV] = useState<T>(() => {
    try {
      const own = store?.get(key);
      if (own !== undefined) return merge(initial, own);
      // a new simulator on a page starts from how it looks on the tools page
      const raw = localStorage.getItem(full);
      return raw ? merge(initial, JSON.parse(raw)) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    if (storeRef.current) { storeRef.current.set(key, v); return; }
    try { localStorage.setItem(full, JSON.stringify(v)); } catch { /* kept for this visit */ }
  }, [full, key, v]);
  return [v, setV];
}

/** 4 significant digits, Danish: 1,234·10⁵. */
export function fmt(x: number | null | undefined, sig = 4): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "–";
  if (x === 0) return "0";
  const e = Math.floor(Math.log10(Math.abs(x)));
  const s = e >= -3 && e < 5 ? x.toFixed(Math.max(sig - 1 - e, 0)) : x.toExponential(sig - 1);
  return daNumber(s);
}

/** A number with a unit, e.g. fmtU(1.5e5, "Pa") → "1,500·10⁵ Pa". */
export const fmtU = (x: number | null | undefined, unit: string, sig = 4) => (x === null || x === undefined ? "–" : `${fmt(x, sig)} ${unit}`.trim());

/** A number with sign shown, for "+", "−", "0" columns. */
export const signOf = (x: number | null | undefined, eps = 1e-9) =>
  x === null || x === undefined ? "?" : Math.abs(x) <= eps ? "0" : x > 0 ? "+" : "−";

const cache = new Map<string, { value?: number; error?: string }>();

/** Parse "2,0 atm" into SI (the unit given) with the app's own unit parser. Blank → undefined. */
export function useSI(raw: string, unit: string, delta = false): { value?: number; error?: string } {
  const key = `${raw}|${unit}|${delta}`;
  const [res, setRes] = useState(() => cache.get(key) ?? {});
  useEffect(() => {
    const text = raw.trim();
    if (!text) { setRes({}); return; }
    const hit = cache.get(key);
    if (hit) { setRes(hit); return; }
    const bare = text.replace(",", ".").replace(/−/g, "-");
    if (/^[+-]?\d*\.?\d+(e[+-]?\d+)?$/i.test(bare)) {  // a bare number means the field's own unit
      setRes({ value: Number(bare) });
      return;
    }
    if (!unit) {  // a plain number (γ, K, e, N): no unit to convert, read it here
      const n = Number(text.replace(",", ".").replace(/−/g, "-"));
      setRes(Number.isFinite(n) ? { value: n } : { error: `Kunne ikke læse '${text}' – skriv et tal, fx 2,5.` });
      return;
    }
    let alive = true;
    const t = window.setTimeout(() => {
      calcApi.convert({ value: text, to: unit, delta })
        .then((r) => { const v = { value: r.value }; cache.set(key, v); if (alive) setRes(v); })
        .catch(() => {
          const v = { error: `Kunne ikke læse '${text}'${unit ? ` som ${unit}` : ""}.` };
          if (alive) setRes(v);
        });
    }, 200);
    return () => { alive = false; window.clearTimeout(t); };
  }, [key, raw, unit, delta]);
  return res;
}

/** A labelled value field with its unit; wrong input gets a Danish message under it. */
export function QField({ label, sym, unit, value, onChange, placeholder, delta, width }: {
  label: string; sym?: string; unit: string; value: string; onChange: (v: string) => void;
  placeholder?: string; delta?: boolean; width?: number;
}) {
  const { error } = useSI(value, unit === "°" ? "rad" : unit, delta);
  return (
    <label className={`sim-field${error ? " sim-field--bad" : ""}`} title={label}>
      <span className="sim-field-label">{sym ? <Tex tex={sym} /> : null}<span>{label}</span></span>
      <span className="sim-field-row">
        <input value={value} placeholder={placeholder ?? "?"} spellCheck={false} aria-label={`${label}${unit ? ` (${unit})` : ""}`}
          style={width ? { width: `${width}ch` } : undefined}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLInputElement).blur(); }} />
        {unit ? <span className="sim-unit">{unit}</span> : null}
      </span>
      {error ? <span className="sim-error" role="alert">{error}</span> : null}
    </label>
  );
}

/** Round axis ticks for a range. */
export function niceTicks(lo: number, hi: number, n = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let x = Math.ceil(lo / step) * step; x <= hi + step * 1e-9; x += step) out.push(Math.abs(x) < step * 1e-9 ? 0 : x);
  return out;
}

export type Frame = { x0: number; x1: number; y0: number; y1: number; w: number; h: number; pad: number };
export const sx = (f: Frame, x: number) => f.pad + ((x - f.x0) / (f.x1 - f.x0)) * (f.w - 2 * f.pad);
export const sy = (f: Frame, y: number) => f.h - f.pad - ((y - f.y0) / (f.y1 - f.y0)) * (f.h - 2 * f.pad);
export const ux = (f: Frame, px: number) => f.x0 + ((px - f.pad) / (f.w - 2 * f.pad)) * (f.x1 - f.x0);
export const uy = (f: Frame, py: number) => f.y0 + ((f.h - f.pad - py) / (f.h - 2 * f.pad)) * (f.y1 - f.y0);

/** Axes with ticks and labels inside an <svg>. */
export function Axes({ f, xlabel, ylabel, xscale = 1, yscale = 1, grid = true }: {
  f: Frame; xlabel: string; ylabel: string; xscale?: number; yscale?: number; grid?: boolean;
}) {
  const xt = niceTicks(f.x0, f.x1), yt = niceTicks(f.y0, f.y1);
  return (
    <g className="sim-axes">
      {grid ? xt.map((x) => <line key={`gx${x}`} className="sim-grid" x1={sx(f, x)} x2={sx(f, x)} y1={f.pad} y2={f.h - f.pad} />) : null}
      {grid ? yt.map((y) => <line key={`gy${y}`} className="sim-grid" y1={sy(f, y)} y2={sy(f, y)} x1={f.pad} x2={f.w - f.pad} />) : null}
      <line className="sim-axis" x1={f.pad} x2={f.w - f.pad} y1={sy(f, Math.max(f.y0, Math.min(0, f.y1)))} y2={sy(f, Math.max(f.y0, Math.min(0, f.y1)))} />
      <line className="sim-axis" y1={f.pad} y2={f.h - f.pad} x1={sx(f, Math.max(f.x0, Math.min(0, f.x1)))} x2={sx(f, Math.max(f.x0, Math.min(0, f.x1)))} />
      {xt.map((x) => <text key={`tx${x}`} className="sim-tick" x={sx(f, x)} y={f.h - f.pad + 14} textAnchor="middle">{fmt(x * xscale, 3)}</text>)}
      {yt.map((y) => <text key={`ty${y}`} className="sim-tick" x={f.pad - 6} y={sy(f, y) + 4} textAnchor="end">{fmt(y * yscale, 3)}</text>)}
      <text className="sim-axis-label" x={f.w - f.pad} y={f.h - 6} textAnchor="end">{xlabel}</text>
      <text className="sim-axis-label" x={8} y={f.pad - 10}>{ylabel}</text>
    </g>
  );
}

/** Arrow marker definitions; use markerEnd="url(#arrow)". */
export function ArrowDefs({ id = "arrow", color = "currentColor" }: { id?: string; color?: string }) {
  return (
    <defs>
      <marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill={color} />
      </marker>
    </defs>
  );
}

/** Mouse position in the SVG's own coordinates. */
export function svgPoint(svg: SVGSVGElement | null, e: { clientX: number; clientY: number }): { x: number; y: number } {
  if (!svg) return { x: 0, y: 0 };
  const r = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  return { x: ((e.clientX - r.left) / r.width) * vb.width, y: ((e.clientY - r.top) / r.height) * vb.height };
}

/** A panel with a heading. */
export function Panel({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="sim-panel" aria-label={title}>
      <div className="sim-panel-head"><h3>{title}</h3>{actions}</div>
      {children}
    </section>
  );
}

/** Calls `fn` after the inputs settle (debounced), keeping the last good result and an error message. */
export function useSolve<T>(fn: () => Promise<T>, deps: unknown[], wait = 300): { data: T | null; error: string | null; busy: boolean } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const my = ++seq.current;
    setBusy(true);
    const t = window.setTimeout(() => {
      fn().then((d) => { if (seq.current === my) { setData(d); setError(null); } })
        .catch((e: Error) => { if (seq.current === my) setError(e.message); })
        .finally(() => { if (seq.current === my) setBusy(false); });
    }, wait);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error, busy };
}

/** A plain number field for tables (decimal comma), red when it cannot be read. */
export function NumIn({ value, onChange, label, width }: { value: number; onChange: (v: number) => void; label: string; width?: number }) {
  const [text, setText] = useState(String(value).replace(".", ","));
  const [prev, setPrev] = useState(value);
  if (prev !== value) { setPrev(value); setText(String(value).replace(".", ",")); }
  const bad = text.trim() !== "" && !Number.isFinite(Number(text.replace(",", ".").replace(/−/g, "-")));
  return (
    <input className={`cyc-in${bad ? " is-bad" : ""}`} value={text} aria-label={label} spellCheck={false}
      style={width ? { width: `${width}ch` } : undefined}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value.replace(",", ".").replace(/−/g, "-"));
        if (e.target.value.trim() && Number.isFinite(n)) onChange(n);
      }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLInputElement).blur(); }} />
  );
}
