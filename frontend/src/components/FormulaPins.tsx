import { useEffect, useState } from "react";
import { Block, CalcResult, SolverRow, Topic, calcApi } from "../api";
import { daNumber } from "../numfmt";
import { Tex } from "./Math";

/**
 * Formulas pinned at the top of an exam page, under the title and above the question. Each has a field
 * per symbol; with all but one filled in, the last one is worked out. The values also start the page's
 * task solver ("Opgave-solver"), linked by the formula's quantity ids.
 */
export type FormulaBlock = Extract<Block, { kind: "formula" }>;

export const isPin = (b: Block): b is FormulaBlock => b.kind === "formula";

const findFormula = (topics: Topic[], pin: FormulaBlock) => {
  const topic = topics.find((t) => t.id === pin.topic);
  return { topic, formula: topic?.formulas.find((f) => f.id === pin.formula) };
};
const isConst = (topic: Topic | undefined, q?: string) => !!q && !!topic?.quantities?.find((x) => x.id === q)?.const;

/** The values typed in a page's pinned formulas, as task-solver rows (quantity id → value). Later pins win. */
export function pinnedRows(blocks: Block[] | undefined, topics: Topic[]): SolverRow[] {
  const rows = new Map<string, string>();
  for (const pin of (blocks ?? []).filter(isPin)) {
    const { topic, formula } = findFormula(topics, pin);
    for (const v of formula?.calc?.vars ?? []) {
      const value = (pin.values[v.name] ?? "").trim();
      if (value && v.q && !isConst(topic, v.q)) rows.set(v.q, value);
    }
  }
  return [...rows].map(([q, value]) => ({ q, value }));
}

export function FormulaPins({ pins, topics, onChange, onOpen }: {
  pins: FormulaBlock[]; topics: Topic[];
  onChange: (pins: FormulaBlock[]) => void;
  onOpen: (key: string) => void; // open the formula in a tab
}) {
  if (!pins.length) return null;
  return (
    <section className="pins" aria-label="Formler på siden">
      {pins.map((pin) => (
        <PinCard key={pin.id} pin={pin} topics={topics} onOpen={onOpen}
          onValues={(values) => onChange(pins.map((p) => (p.id === pin.id ? { ...p, values } : p)))}
          onRemove={() => onChange(pins.filter((p) => p.id !== pin.id))} />
      ))}
    </section>
  );
}

function PinCard({ pin, topics, onOpen, onValues, onRemove }: {
  pin: FormulaBlock; topics: Topic[]; onOpen: (key: string) => void;
  onValues: (values: Record<string, string>) => void; onRemove: () => void;
}) {
  const { topic, formula } = findFormula(topics, pin);
  const vars = (formula?.calc?.vars ?? []).filter((v) => !isConst(topic, v.q));
  const empty = vars.filter((v) => !(pin.values[v.name] ?? "").trim());
  const unknown = vars.length > 1 && empty.length === 1 ? empty[0] : null;
  const [result, setResult] = useState<CalcResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // all but one filled in: work out the last one (a short pause, so it does not run on every key)
  const filled = JSON.stringify(pin.values);
  useEffect(() => {
    setResult(null);
    setError(null);
    if (!unknown || !formula) return;
    const t = window.setTimeout(() => {
      const values = Object.fromEntries(vars.filter((v) => v !== unknown).map((v) => [v.name, pin.values[v.name] ?? ""]));
      // the answer in the example's unit when it asks for this symbol (bar, kJ, km/s …)
      const unit = formula.example?.find === unknown.name ? formula.example.unit : undefined;
      calcApi.solve(pin.topic, pin.formula, { unknown: unknown.name, values, ...(unit ? { unit } : {}) })
        .then(setResult).catch((e: Error) => setError(e.message));
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filled, unknown?.name, formula]);

  if (!topic || !formula) {
    return (
      <div className="pin">
        <p className="muted small">Formlen findes ikke længere.</p>
        <button type="button" className="link-btn" onClick={onRemove}>Fjern</button>
      </div>
    );
  }
  return (
    <div className="pin">
      <div className="pin-head">
        <button type="button" className="pin-name" onClick={() => onOpen(`f:${pin.topic}/${pin.formula}`)}
          title="Åbn formlen i en fane">{formula.name}</button>
        <span className="muted small">{topic.title}</span>
        <button type="button" className="icon-btn pin-x" aria-label={`Fjern formlen ${formula.name}`} title="Fjern formlen"
          onClick={onRemove}>×</button>
      </div>
      <div className="pin-tex"><Tex tex={formula.latex} block /></div>
      {vars.length ? (
        <div className="pin-vars">
          {vars.map((v) => (
            <label key={v.name} className={`pin-var${v === unknown ? " pin-var--unknown" : ""}`} title={v.label}>
              <span className="pin-sym"><Tex tex={v.sym} /></span>
              <input value={v === unknown && result ? "" : pin.values[v.name] ?? ""} spellCheck={false}
                style={{ width: `${Math.max(7, (v === unknown && result ? daNumber(result.display) : pin.values[v.name] ?? "").length + 2)}ch` }}
                placeholder={v === unknown && result ? daNumber(result.display) : "?"}
                aria-label={`${v.label}${v.unit ? ` (${v.unit})` : ""}`}
                onChange={(e) => onValues({ ...pin.values, [v.name]: e.target.value })}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLInputElement).blur(); }} />
              {v.unit && !(v === unknown && result) ? <span className="pin-unit">{v.unit}</span> : null}
            </label>
          ))}
        </div>
      ) : null}
      {error ? <p className="pin-error" role="alert">{error}</p>
        : result && unknown ? (
          <p className="pin-result"><Tex tex={unknown.sym} /> = {daNumber(result.display)}</p>
        ) : vars.length > 1 && empty.length > 1 ? (
          <p className="muted small pin-hint">Udfyld alle på nær én, så regnes den sidste ud. Værdierne bruges også i opgave-solveren.</p>
        ) : null}
    </div>
  );
}

/**
 * "Tilføj som kladde" takes the whole formula page along: the formula pinned and filled with the example's
 * numbers (so the answer is worked out at once), and the explanation as text under it.
 */
export function formulaDraftBlocks(topic: Topic, formula: Topic["formulas"][number], newId: () => string): {
  pin: FormulaBlock; text: string;
} {
  const ex = formula.example;
  const exampleValue = (name: string): string | undefined => {
    const inp = ex?.inputs[name];
    if (!inp) return undefined;
    if (inp.value) return inp.value;
    const pick = inp.choices?.find((c) => c.label === inp.default) ?? inp.choices?.[0];
    return pick?.value;
  };
  const values: Record<string, string> = {};
  for (const v of formula.calc?.vars ?? []) {
    if (ex && v.name === ex.find) continue; // the unknown: the pin works it out
    const val = exampleValue(v.name);
    if (val) values[v.name] = val;
  }
  const pin: FormulaBlock = { id: newId(), kind: "formula", topic: topic.id, formula: formula.id, values };

  const parts: string[] = [formula.summary.trim()];
  if (formula.symbols.length) {
    parts.push("**Symboler**\n\n" + formula.symbols.map((s) => `- $${s.sym}$ – ${s.name}${s.unit ? ` (${s.unit})` : ""}`).join("\n"));
  }
  if (formula.use_when?.length) parts.push("**Brug den når**\n\n" + formula.use_when.map((u) => `- ${u}`).join("\n"));
  if (formula.steps?.length) parts.push("**Fremgangsmåde**\n\n" + formula.steps.map((s, i) => `${i + 1}. ${s}`).join("\n"));
  if (ex) {
    // the example's sentence with its numbers (a material choice shows its name)
    const sentence = ex.text.replace(/\{(\w+)\}/g, (_, name: string) => {
      const inp = ex.inputs[name];
      if (inp?.choices) return (inp.choices.find((c) => c.label === inp.default) ?? inp.choices[0])?.label ?? name;
      return inp?.value ?? name;
    });
    parts.push(`**Eksempel**\n\n${sentence.trim()}\n\nTallene står i formlen øverst – svaret regnes ud dér.`);
  }
  const table = formula.table ? topic.tables?.[formula.table] : undefined;
  if (table) {
    const row = (cells: string[]) => `| ${cells.map((c) => c.replace(/\|/g, "\\|")).join(" | ")} |`;
    parts.push(`**${table.title}**\n\n${row(table.columns)}\n${row(table.columns.map(() => "---"))}\n${table.rows.map(row).join("\n")}`);
  }
  return { pin, text: parts.join("\n\n") };
}
