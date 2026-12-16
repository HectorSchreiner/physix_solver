import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { DataTable, Exercise, Topic, TopicFormula, topicsApi } from "../api";
import { InteractiveExample } from "../components/InteractiveExample";
import { Loading } from "../components/Layout";
import { InlineMd, Tex } from "../components/Math";
import { NewPaperButton, OpenExamButton, RecentSets } from "../components/ExamOpen";
import { TaskSolver } from "../components/TaskSolver";
import { useApi } from "../useApi";
import { initials } from "../components/TopicMenu";
import { rememberView } from "../components/ViewSwitch";

type Selection = { kind: "formula"; item: TopicFormula } | { kind: "exercise"; item: Exercise; n: number };

export function TopicPage() {
  const { id = "", formula: formulaId, exercise: exerciseId } = useParams();
  const [topic, error] = useApi(() => topicsApi.get(id), [id]);
  const { pathname } = useLocation();
  useEffect(() => rememberView("formula", pathname), [pathname]);

  if (!topic) return <Loading error={error} />;
  const exercises = topic.exercises ?? [];
  const exIndex = exercises.findIndex((e) => e.id === exerciseId);
  const sel: Selection =
    exIndex >= 0
      ? { kind: "exercise", item: exercises[exIndex], n: exIndex + 1 }
      : { kind: "formula", item: topic.formulas.find((f) => f.id === formulaId) ?? topic.formulas[0] };
  const title = sel.kind === "formula" ? sel.item.name : `Opgave ${sel.n}`;

  return (
    <div className="workspace">
      <TopicToolWindow topic={topic} sel={sel} />
      <main className="editor" aria-label={sel.kind === "formula" ? "Formel" : "Opgave"}>
        <div className="tabs" role="tablist">
          <div className="tab tab--active" role="tab" aria-selected>
            {sel.kind === "formula" ? <span className="node-icon" aria-hidden>f</span> : <ExerciseIcon />}
            {title}
          </div>
        </div>
        {sel.kind === "formula" ? (
          <div className="focus-wrap">
            <FormulaFocus key={sel.item.id} topicId={topic.id} formula={sel.item}
              crumb={`${topic.title} › ${topic.groups.find((g) => g.id === sel.item.group)?.title ?? ""}`}
              table={sel.item.table ? topic.tables?.[sel.item.table] : undefined} />
            <FormulaRail topic={topic} formula={sel.item} table={sel.item.table ? topic.tables?.[sel.item.table] : undefined} />
          </div>
        ) : (
          <ExerciseFocus key={sel.item.id} topicId={topic.id} exercise={sel.item} n={sel.n} />
        )}
      </main>
      <footer className="statusbar">
        <span className="crumbs">
          <Link to="/">Emner</Link>
          <span aria-hidden>›</span>
          <span>{topic.title}</span>
          <span aria-hidden>›</span>
          <span>{title}</span>
        </span>
      </footer>
    </div>
  );
}

/** Left tool window with two tabs: the formula/exercise tree and the task solver. */
function TopicToolWindow({ topic, sel }: { topic: Topic; sel: Selection }) {
  const [tab, setTab] = useState<"tree" | "solver" | "exams">("tree");
  return (
    <aside className="toolwindow" aria-label={topic.title}>
      <div className="toolwindow-header">
        <span className="project-icon project-icon--xs" aria-hidden>{initials(topic.title)}</span>
        <span className="toolwindow-title">{topic.title}</span>
      </div>
      <div className="tw-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "tree"} className={`tw-tab${tab === "tree" ? " tw-tab--on" : ""}`}
          onClick={() => setTab("tree")}>
          Formler
        </button>
        <button type="button" role="tab" aria-selected={tab === "solver"} className={`tw-tab${tab === "solver" ? " tw-tab--on" : ""}`}
          onClick={() => setTab("solver")}>
          Opgave-solver
        </button>
        <button type="button" role="tab" aria-selected={tab === "exams"} className={`tw-tab${tab === "exams" ? " tw-tab--on" : ""}`}
          onClick={() => setTab("exams")}>
          Eksamenssæt
        </button>
      </div>
      {/* both stay mounted so the solver keeps its numbers while you look at formulas */}
      <div className="tw-pane" hidden={tab !== "tree"}><TopicTree topic={topic} sel={sel} /></div>
      <div className="tw-pane" hidden={tab !== "solver"}><TaskSolver topic={topic} /></div>
      {tab === "exams" ? (
        <div className="tw-pane">
          <div className="tw-empty">
            <p>Lav en eksamen på papir (én side pr. spørgsmål), eller åbn et eksamenssæt i PDF.</p>
            <NewPaperButton />
            <OpenExamButton />
            <p className="muted small">Eller træk en PDF ind i vinduet. Filen gemmes kun på denne computer.</p>
          </div>
          <RecentSets compact />
        </div>
      ) : null}
    </aside>
  );
}

/** Formulas grouped like the Structure view, then the exam exercises. Arrow keys move the selection. */
function TopicTree({ topic, sel }: { topic: Topic; sel: Selection }) {
  const nav = useNavigate();
  const listRef = useRef<HTMLDivElement>(null);
  const exercises = topic.exercises ?? [];
  const hrefs = [
    ...topic.formulas.map((f) => ({ key: `f-${f.id}`, href: `/emne/${topic.id}/${f.id}` })),
    ...exercises.map((e) => ({ key: `e-${e.id}`, href: `/emne/${topic.id}/opgave/${e.id}` })),
  ];
  const currentKey = sel.kind === "formula" ? `f-${sel.item.id}` : `e-${sel.item.id}`;
  const grouped = useMemo(
    () => topic.groups.map((g) => ({ ...g, items: topic.formulas.filter((f) => f.group === g.id) })),
    [topic],
  );
  const go = (href: string) => nav(href, { replace: true });
  const [solved, setSolved] = useState(readSolved);
  useEffect(() => {
    const update = () => setSolved(readSolved());
    window.addEventListener("physix-solved", update);
    return () => window.removeEventListener("physix-solved", update);
  }, []);

  function onKey(e: KeyboardEvent) {
    const i = hrefs.findIndex((h) => h.key === currentKey);
    if (e.key === "ArrowDown" && i < hrefs.length - 1) go(hrefs[i + 1].href);
    else if (e.key === "ArrowUp" && i > 0) go(hrefs[i - 1].href);
    else return;
    e.preventDefault();
  }

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-key="${currentKey}"]`)?.scrollIntoView({ block: "nearest" });
  }, [currentKey]);

  const row = (key: string, href: string, icon: React.ReactNode, label: string, done = false) => (
    <div
      key={key}
      id={key}
      data-key={key}
      role="option"
      aria-selected={key === currentKey}
      className={`tree-row${key === currentKey ? " tree-row--selected" : ""}`}
      onClick={() => go(href)}
    >
      {icon}
      <span className="tree-row-name">{label}</span>
      {done ? <span className="tree-row-done" title="Løst">✓</span> : null}
    </div>
  );

  return (
    <div className="tree" role="listbox" aria-label="Formler og opgaver" tabIndex={0} ref={listRef} onKeyDown={onKey}
      aria-activedescendant={currentKey}>
      {grouped.map((g) => (
        <div key={g.id} className="tree-group" role="group" aria-label={g.title}>
          <div className="tree-group-label"><span className="chevron" aria-hidden>⌄</span>{g.title}</div>
          {g.items.map((f) => row(`f-${f.id}`, `/emne/${topic.id}/${f.id}`, <span className="node-icon" aria-hidden>f</span>, f.name))}
        </div>
      ))}
      {exercises.length ? (
        <div className="tree-group tree-group--exercises" role="group" aria-label="Eksamensopgaver">
          <div className="tree-group-label">
            <span className="chevron" aria-hidden>⌄</span>Eksamensopgaver
            <span className="tree-group-count">{exercises.length}</span>
          </div>
          {exercises.map((e, i) =>
            row(`e-${e.id}`, `/emne/${topic.id}/opgave/${e.id}`, <ExerciseIcon />, `${i + 1}. ${e.title}`, solved.has(`${topic.id}/${e.id}`)))}
        </div>
      ) : null}
    </div>
  );
}

export function ExerciseIcon() {
  return (
    <svg className="node-icon node-icon--exercise" viewBox="0 0 16 16" aria-hidden>
      <rect x="2.5" y="1.5" width="11" height="13" rx="2" fill="currentColor" />
      <path d="M5 5.5h6M5 8h6M5 10.5h4" stroke="#1e1f22" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

const SOLVED_KEY = "physix.solved";

/** Exercises solved in this browser (a per-viewer convenience; works without storage too). */
export function readSolved(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SOLVED_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

function markSolved(key: string) {
  try {
    const s = readSolved();
    s.add(key);
    localStorage.setItem(SOLVED_KEY, JSON.stringify([...s]));
  } catch {
    /* storage unavailable: the check still works, it just isn't remembered */
  }
  window.dispatchEvent(new Event("physix-solved"));
}

/** One exam exercise: pick an answer, check it, see the solution once you are right or give up. */
function ExerciseFocus({ topicId, exercise: e, n }: { topicId: string; exercise: Exercise; n: number }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const multi = e.type === "multi";
  const answer = [...(e.answer ?? [])].sort();
  const correct = checked && picked.length > 0 && [...picked].sort().join() === answer.join();

  const toggle = (k: string) => {
    setChecked(false);
    setPicked((p) => (multi ? (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]) : p[0] === k ? [] : [k]));
  };

  function check() {
    setChecked(true);
    if ([...picked].sort().join() === answer.join()) markSolved(`${topicId}/${e.id}`);
  }

  // keyboard: A–I picks an option, Enter checks (ignored while typing in a field)
  useEffect(() => {
    const onKey = (ev: globalThis.KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      if (ev.ctrlKey || ev.metaKey || ev.altKey || t.closest("input, textarea, select, [contenteditable]")) return;
      const k = ev.key.toUpperCase();
      if (k.length === 1 && k in e.options) {
        toggle(k);
        ev.preventDefault();
      } else if (ev.key === "Enter" && picked.length) {
        const btn = t.closest("button");
        if (btn && !btn.classList.contains("option") && btn !== checkRef.current) return; // e.g. "Vis svar"
        check();
        ev.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const checkRef = useRef<HTMLButtonElement>(null);

  function optionState(k: string): string {
    const isAnswer = answer.includes(k);
    if (revealed && isAnswer) return " option--right";
    if (checked && picked.includes(k)) return isAnswer ? " option--right" : " option--wrong";
    return picked.includes(k) ? " option--picked" : "";
  }

  return (
    <article className="focus">
      <header className="focus-head">
        <h1>Opgave {n}: {e.title}</h1>
        <p className="focus-summary">
          {multi ? "Flere svar kan være rigtige." : "Ét svar er rigtigt."} Tryk på et bogstav for at vælge og Enter for at tjekke.
        </p>
      </header>

      <div className="exercise-text"><InlineMd>{e.text}</InlineMd></div>
      {e.note ? <p className="exercise-note"><InlineMd>{e.note}</InlineMd></p> : null}

      <Section title={multi ? "Vælg de svar, du tror er rigtige" : "Vælg dit svar"}>
        <ul className="options" role={multi ? "group" : "radiogroup"}>
          {Object.entries(e.options).map(([k, v]) => (
            <li key={k}>
              <button type="button" role={multi ? "checkbox" : "radio"} aria-checked={picked.includes(k)}
                className={`option${optionState(k)}`} onClick={() => toggle(k)}>
                <span className="option-key">{k}</span>
                <span className="option-text"><InlineMd>{v}</InlineMd></span>
                {checked && picked.includes(k) ? (
                  <span className="option-mark" aria-hidden>{answer.includes(k) ? "✓" : "✕"}</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>

        {answer.length ? (
          <div className="check-row">
            <button type="button" ref={checkRef} className="btn btn--primary" onClick={check} disabled={!picked.length || (checked && correct)}>
              Tjek svar
            </button>
            {!revealed && !correct ? (
              <button type="button" className="btn" onClick={() => setRevealed(true)}>Vis svar</button>
            ) : null}
            <span className="check-msg" aria-live="polite">
              {!checked ? (picked.length ? "" : "Vælg et svar først.")
                : correct ? <span className="check-ok">Rigtigt!</span>
                : multi && picked.some((k) => answer.includes(k))
                  ? <span className="check-bad">Ikke helt – nogle af dine valg er rigtige. Prøv igen.</span>
                  : <span className="check-bad">Forkert – prøv igen.</span>}
            </span>
          </div>
        ) : null}
      </Section>

      {(correct || revealed) && e.explanation ? (
        <Section title={revealed && !correct ? `Svar: ${answer.join(", ")}` : "Løsning"}>
          <div className="exercise-solution"><InlineMd>{e.explanation}</InlineMd></div>
        </Section>
      ) : null}
    </article>
  );
}

/** Right side: one formula in focus, with how to use it. */
export function FormulaFocus({ topicId, formula: f, table, crumb }: {
  topicId: string; formula: TopicFormula; table?: DataTable; crumb?: string;
}) {
  const [examsOpen, setExamsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyLatex = () => {
    navigator.clipboard?.writeText(f.latex).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }).catch(() => setCopied(false));
  };
  const examples = f.exam_examples ?? [];
  return (
    <article className="focus">
      <header className="focus-head">
        {crumb ? <span className="focus-crumb">{crumb}</span> : null}
        <div className="focus-title-row">
          <h1>{f.name}</h1>
          <div className="focus-actions">
            <button type="button" className="btn" onClick={copyLatex}>{copied ? "Kopieret" : "Kopiér LaTeX"}</button>
            <button type="button" className="btn" aria-expanded={examsOpen} aria-controls={`exams-${f.id}`}
              onClick={() => setExamsOpen((v) => !v)}>
              Se eksamensudregninger
            </button>
          </div>
        </div>
        <p className="focus-summary"><InlineMd>{f.summary}</InlineMd></p>
        {examsOpen ? (
          <div className="exam-examples" id={`exams-${f.id}`} role="region" aria-label="Eksamensudregninger">
            {examples.length ? (
              <ul>
                {examples.map((e) => (
                  <li key={`${e.set}-${e.question}`}><Link to={`/saet/${e.set}`}>{e.title}</Link></li>
                ))}
              </ul>
            ) : (
              <p>Der er ingen eksamensudregninger med denne formel endnu.</p>
            )}
          </div>
        ) : null}
      </header>

      <div className="formula-stage" id={`${f.id}-formlen`}>
        <Tex tex={f.latex} block />
      </div>

      <div className="focus-grid">
        <div>
          <Section title="Symboler" id={`${f.id}-symboler`}>
            <table className="symbols">
              <tbody>
                {f.symbols.map((s) => (
                  <tr key={s.sym}>
                    <td className="sym"><Tex tex={s.sym} /></td>
                    <td>{s.name}</td>
                    <td className="unit">{s.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>
        <div>
          {f.use_when?.length ? (
            <Section title="Brug den når" id={`${f.id}-brug`}>
              <ul className="plain-list">
                {f.use_when.map((u) => <li key={u}><InlineMd>{u}</InlineMd></li>)}
              </ul>
            </Section>
          ) : null}
          {f.steps?.length ? (
            <Section title="Fremgangsmåde" id={`${f.id}-fremgang`}>
              <ol className="steps">
                {f.steps.map((s) => <li key={s}><InlineMd>{s}</InlineMd></li>)}
              </ol>
            </Section>
          ) : null}
        </div>
      </div>

      {f.example && f.calc ? (
        <Section title="Eksempel – ret tallene eller materialet direkte i teksten" id={`${f.id}-eksempel`}>
          <InteractiveExample topicId={topicId} formulaId={f.id} example={f.example} />
        </Section>
      ) : null}

      {table ? (
        <Section title={table.title} id={`${f.id}-tabel`}>
          <table className="data">
            <thead>
              <tr>{table.columns.map((c) => <th key={c}>{c}</th>)}</tr>
            </thead>
            <tbody>
              {table.rows.map((r) => (
                <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </Section>
      ) : null}
    </article>
  );
}

/** Right rail of a formula page: jump to a section, and the other formulas in the same group. */
function FormulaRail({ topic, formula: f, table }: { topic: Topic; formula: TopicFormula; table?: DataTable }) {
  const go = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const sections = [
    { id: `${f.id}-formlen`, label: "Formlen" },
    { id: `${f.id}-symboler`, label: "Symboler" },
    ...(f.use_when?.length ? [{ id: `${f.id}-brug`, label: "Brug den når" }] : []),
    ...(f.steps?.length ? [{ id: `${f.id}-fremgang`, label: "Fremgangsmåde" }] : []),
    ...(f.example && f.calc ? [{ id: `${f.id}-eksempel`, label: "Eksempel" }] : []),
    ...(table ? [{ id: `${f.id}-tabel`, label: table.title }] : []),
  ];
  const related = topic.formulas.filter((x) => x.group === f.group && x.id !== f.id);
  return (
    <aside className="focus-rail" aria-label="På denne side">
      <h2>På denne side</h2>
      {sections.map((s) => <a key={s.id} href={`#${s.id}`} onClick={go(s.id)}>{s.label}</a>)}
      {related.length ? (
        <>
          <h2>Relaterede</h2>
          {related.map((r) => <Link key={r.id} to={`/emne/${topic.id}/${r.id}`} replace>{r.name}</Link>)}
        </>
      ) : null}
    </aside>
  );
}

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section className="focus-section" id={id}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

