import { FormEvent, useEffect, useState } from "react";
import { ConvertResult, calcApi } from "../api";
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

export function Converter({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState(QUANTITIES[0]);
  const [from, setFrom] = useState(QUANTITIES[0].example);
  const [to, setTo] = useState(QUANTITIES[0].units[0]);
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  function pick(next: Quantity) {
    setQ(next);
    setFrom(next.example);
    setTo(next.units[0]);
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
  }, [from, to, q]);

  return (
    <aside className="toolwindow toolwindow--right" aria-label="Konverter">
      <div className="toolwindow-header">
        <ConvertIcon />
        <span className="toolwindow-title">Konverter</span>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Luk konverter">
          <svg viewBox="0 0 16 16" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" /></svg>
        </button>
      </div>

      <form className="conv" onSubmit={run}>
        <label className="field">
          <span>Størrelse</span>
          <select value={q.id} onChange={(e) => pick(QUANTITIES.find((x) => x.id === e.target.value)!)}>
            {QUANTITIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>

        <label className="field">
          <span>Fra</span>
          <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder={`fx ${q.example}`} />
        </label>

        <div className="field">
          <span id="conv-to">Til</span>
          <div className="chips" role="radiogroup" aria-labelledby="conv-to">
            {q.units.map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={to === u}
                className={`chip${to === u ? " chip--on" : ""}`}
                onClick={() => setTo(u)}
              >
                {u}
              </button>
            ))}
          </div>
          <input value={to} onChange={(e) => setTo(e.target.value)} aria-label="Anden enhed" placeholder="eller skriv en enhed" />
        </div>

        <output className="conv-result" aria-live="polite">
          {error ? <span className="conv-error">{error}</span> : result ? daNumber(result.display) : "–"}
        </output>
        {q.delta ? (
          <p className="conv-note">En temperaturforskel er den samme i °C og K – der lægges ikke 273,15 til.</p>
        ) : null}
      </form>
    </aside>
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
