import { FormEvent, useEffect, useState } from "react";
import { ConvState, ConvertResult, calcApi } from "../api";
import { daNumber } from "../numfmt";

type Quantity = { id: string; name: string; units: string[]; example: string; delta?: boolean };

/** Units offered per quantity; any pint-readable unit can also be typed by hand. */
const QUANTITIES: Quantity[] = [
  { id: "temp", name: "Temperatur", units: ["K", "°C", "°F"], example: "20 °C" },
  { id: "dtemp", name: "Temperaturforskel", units: ["K", "°C"], example: "35 °C", delta: true },
  { id: "length", name: "Længde", units: ["m", "cm", "mm", "µm", "km"], example: "4 mm" },
  { id: "area", name: "Areal", units: ["m²", "cm²", "mm²"], example: "1.5 m²" },
  { id: "volume", name: "Volumen", units: ["m³", "L", "mL", "cm³", "dm³"], example: "0.5 L" },
  { id: "mass", name: "Masse", units: ["kg", "g", "mg", "t"], example: "250 g" },
  { id: "energy", name: "Energi og varme", units: ["J", "kJ", "MJ", "kWh", "cal", "eV"], example: "83.7 kJ" },
  { id: "power", name: "Effekt", units: ["W", "kW", "MW"], example: "698 W" },
  { id: "pressure", name: "Tryk", units: ["Pa", "kPa", "bar", "atm"], example: "1 atm" },
  { id: "time", name: "Tid", units: ["s", "min", "h", "day"], example: "2 min" },
  { id: "coef", name: "Udvidelseskoefficient", units: ["1/K", "1/°C"], example: "12e-6 1/K" },
];

/** The converter as a right tool window (used outside exam sets). */
export function Converter({ onClose }: { onClose: () => void }) {
  return (
    <aside className="toolwindow toolwindow--right" aria-label="Konverter">
      <div className="toolwindow-header">
        <ConvertIcon />
        <span className="toolwindow-title">Konverter</span>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Luk konverter">
          <svg viewBox="0 0 16 16" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" /></svg>
        </button>
      </div>
      <ConverterForm />
    </aside>
  );
}

export const DEFAULT_CONV: ConvState = { q: QUANTITIES[0].id, from: QUANTITIES[0].example, to: QUANTITIES[0].units[0] };

/**
 * Quantity, value and target unit; converts as you type. Uncontrolled by default; with `value` and
 * `onChange` the state belongs to the owner (a block on a page) and is saved there.
 */
export function ConverterForm({ value, onChange, idPrefix = "conv" }: {
  value?: ConvState; onChange?: (c: ConvState) => void; idPrefix?: string;
}) {
  const [own, setOwn] = useState<ConvState>(value ?? DEFAULT_CONV);
  const state = value ?? own;
  const set = (c: ConvState) => (onChange ? onChange(c) : setOwn(c));
  const q = QUANTITIES.find((x) => x.id === state.q) ?? QUANTITIES[0];
  const { from, to } = state;
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  function pick(next: Quantity) {
    set({ q: next.id, from: next.example, to: next.units[0] });
  }

  async function run(e?: FormEvent) {
    e?.preventDefault();
    if (!from.trim() || !to.trim()) return;
    try {
      setResult(await calcApi.convert({ value: from, to, delta: q.delta }));
      setError(null);
    } catch (err) {
      setResult(null);
      setError((err as Error).message);
    }
  }

  // convert as you type (short debounce)
  useEffect(() => {
    const t = setTimeout(run, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, q.id]);

  return (
    <form className="conv" onSubmit={run}>
      <label className="field">
        <span>Størrelse</span>
        <select value={q.id} onChange={(e) => pick(QUANTITIES.find((x) => x.id === e.target.value)!)}>
          {QUANTITIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>

      <label className="field">
        <span>Fra</span>
        <input value={from} onChange={(e) => set({ ...state, from: e.target.value })} placeholder={`fx ${q.example}`} />
      </label>

      <div className="field">
        <span id={`${idPrefix}-to`}>Til</span>
        <div className="chips" role="radiogroup" aria-labelledby={`${idPrefix}-to`}>
          {q.units.map((u) => (
            <button
              key={u}
              type="button"
              role="radio"
              aria-checked={to === u}
              className={`chip${to === u ? " chip--on" : ""}`}
              onClick={() => set({ ...state, to: u })}
            >
              {u}
            </button>
          ))}
        </div>
        <input value={to} onChange={(e) => set({ ...state, to: e.target.value })} aria-label="Anden enhed" placeholder="eller skriv en enhed" />
      </div>

      <output className="conv-result" aria-live="polite">
        {error ? <span className="conv-error">{error}</span> : result ? daNumber(result.display) : "–"}
      </output>
      {q.delta ? (
        <p className="conv-note">En temperaturforskel er den samme i °C og K – der lægges ikke 273,15 til.</p>
      ) : null}
    </form>
  );
}

export function ConvertIcon() {
  return (
    <svg className="tool-icon" viewBox="0 0 16 16" aria-hidden>
      <path d="M2.5 5.5h9M9 3l2.5 2.5L9 8M13.5 10.5h-9M7 8l-2.5 2.5L7 13" fill="none" stroke="currentColor"
        strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
