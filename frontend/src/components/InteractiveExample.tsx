import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { CalcResult, ExampleChoice, FormulaExample, calcApi } from "../api";
import { Tex } from "./Math";
import { daNumber } from "../numfmt";

/**
 * A worked example whose numbers live in the sentence itself: click a value to edit it,
 * click a material to pick another from a dropdown. The answer is recomputed as you type.
 */
export function InteractiveExample({ topicId, formulaId, example }: { topicId: string; formulaId: string; example: FormulaExample }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(example.inputs).map(([name, inp]) => [
        name,
        inp.choices ? (inp.choices.find((c) => c.label === inp.default) ?? inp.choices[0]).label : inp.value ?? "",
      ]),
    ),
  );
  const [result, setResult] = useState<CalcResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // the values sent to the calculator: a material label becomes its number
  function payload(): Record<string, string> {
    return Object.fromEntries(
      Object.entries(values).map(([name, v]) => {
        const choices = example.inputs[name].choices;
        return [name, choices ? choices.find((c) => c.label === v)!.value : v];
      }),
    );
  }

  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const r = await calcApi.solve(topicId, formulaId, { unknown: example.find, values: payload(), unit: example.unit });
        if (alive) {
          setResult(r);
          setError(null);
        }
      } catch (err) {
        if (alive) setError((err as Error).message);
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  const set = (name: string, v: string) => setValues((s) => ({ ...s, [name]: v }));
  const parts = example.text.split(/\{(\w+)\}/);

  return (
    <div className="example">
      <p className="example-problem">
        {parts.map((part, i) => {
          if (i % 2 === 0) {
            // plain text between the inputs may hold $…$ math (e.g. "$C_V$ = {C_V}")
            return <span key={i}>{part.split(/\$([^$]+)\$/).map((t, j) => (j % 2 ? <Tex key={j} tex={t} /> : t))}</span>;
          }
          const inp = example.inputs[part];
          return inp.choices ? (
            <ChoicePicker key={i} value={values[part]} choices={inp.choices} onChange={(v) => set(part, v)} />
          ) : (
            <InlineValue key={i} value={values[part]} onChange={(v) => set(part, v)} />
          );
        })}
      </p>
      <div className={`example-work${error ? " example-work--stale" : ""}`}>
        {result
          ? result.steps.filter((s) => s.text !== "Formlen").map((s) => <Tex key={s.text} tex={s.latex} block />)
          : <span className="example-wait">Regner …</span>}
      </div>
      {error ? <p className="example-error" role="alert">{error}</p> : null}
      <p className="example-answer">Svar: {result ? daNumber(result.display) : "–"}</p>
    </div>
  );
}

/** A number in the sentence that you can edit in place. Width follows the text. */
function InlineValue({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      className="inline-value"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLInputElement).blur(); // done editing
      }}
      style={{ width: `${Math.max(value.length, 2) + 1}ch` }}
      spellCheck={false}
      aria-label="Værdi i eksemplet"
    />
  );
}

/** A material in the sentence: click to choose another one. */
function ChoicePicker({ value, choices, onChange }: { value: string; choices: ExampleChoice[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    setActive(Math.max(choices.findIndex((c) => c.label === value), 0));
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open, choices, value]);

  function pick(label: string) {
    onChange(label);
    setOpen(false);
  }

  function onKey(e: KeyboardEvent) {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) setOpen(true);
    else if (open && e.key === "ArrowDown") setActive((i) => Math.min(i + 1, choices.length - 1));
    else if (open && e.key === "ArrowUp") setActive((i) => Math.max(i - 1, 0));
    else if (open && e.key === "Enter") pick(choices[active].label);
    else if (e.key === "Escape") setOpen(false);
    else return;
    e.preventDefault();
  }

  return (
    <span className="choice" ref={ref}>
      <button
        type="button"
        className="choice-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKey}
      >
        {value}
        <svg viewBox="0 0 10 10" aria-hidden><path d="M2 4l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
      </button>
      {open ? (
        <ul className="choice-menu" role="listbox">
          {choices.map((c, i) => (
            <li
              key={c.label}
              role="option"
              aria-selected={c.label === value}
              className={`choice-item${i === active ? " choice-item--active" : ""}`}
              onMouseMove={(e) => { if (e.movementX || e.movementY) setActive(i); }}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(c.label);
              }}
            >
              <span>{c.label}</span>
              {c.hint ? <span className="choice-hint">{c.hint}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </span>
  );
}
