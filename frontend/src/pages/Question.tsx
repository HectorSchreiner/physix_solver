import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { Loading } from "../components/Layout";
import { SolverPanel } from "../components/SolverPanel";
import { useApi } from "../useApi";

export function QuestionPage() {
  const { id = "", n = "" } = useParams();
  const [q, error] = useApi(() => api.question(id, n), [id, n]);
  const [exam] = useApi(() => api.exam(id), [id]);
  const [schema] = useApi(() => (q?.solver ? api.solver(q.solver) : Promise.resolve(null)), [q?.solver]);
  const [showAnswer, setShowAnswer] = useState(false);
  const [showPage, setShowPage] = useState(true);
  useEffect(() => setShowAnswer(false), [id, n]);
  if (!q) return <Loading error={error} />;
  const nums = exam?.questions?.map((x) => x.n) ?? [];
  const i = nums.indexOf(q.n);
  const prev = i > 0 ? nums[i - 1] : null;
  const next = i >= 0 && i < nums.length - 1 ? nums[i + 1] : null;

  return (
    <>
      <p className="crumbs">
        <Link to="/exams">Exam sets</Link> / <Link to={`/exams/${id}`}>{id}</Link> / Q{q.n} ·{" "}
        <Link to={`/category/${q.category}`}>{q.category}</Link>
      </p>
      <div className="q-nav">
        {prev !== null && <Link to={`/exams/${id}/${prev}`}>← Q{prev}</Link>}
        {next !== null && <Link to={`/exams/${id}/${next}`}>Q{next} →</Link>}
      </div>
      <h1>Q{q.n}. {q.title}</h1>

      <div className="two-col question-layout">
        <div>
          <section className="card">
            <p>{q.text}</p>
            <ul className="option-list">
              {Object.entries(q.options).map(([k, v]) => (
                <li key={k} className={showAnswer && q.answer?.includes(k) ? "selected" : ""}>
                  <b>{k}</b> {v}
                </li>
              ))}
            </ul>
            <p className="meta">{q.type === "multi" ? "Multiple answers possible" : "Single answer"}</p>
            <button onClick={() => setShowAnswer((s) => !s)}>{showAnswer ? "Hide answer" : "Show answer & explanation"}</button>
            {showAnswer && (
              <div className="answer">
                <p><b>Answer:</b> {q.answer?.length ? q.answer.join(", ") : "not determined"}</p>
                {q.answer_note && <p className="hint">{q.answer_note}</p>}
                {q.explanation && <p>{q.explanation}</p>}
              </div>
            )}
          </section>

          {schema && (
            <section className="card">
              <h3>Solve it: <Link to={`/solver/${schema.id}`}>{schema.title}</Link></h3>
              <p className="hint">Prefilled with the values from the exam. Change them to practise variants.</p>
              <SolverPanel
                schema={schema}
                preset={q.params}
                displayOptions={q.options}
                match={{ options: q.match_options, statements: q.statements, targets: q.match, multi: q.type === "multi", tol: q.tol, answer: showAnswer ? q.answer : null }}
              />
            </section>
          )}
          {!schema && q.suggested && (
            <section className="card">
              <h3>Useful tools</h3>
              <ul>{q.suggested.map((s) => <li key={s}><Link to={`/solver/${s}`}>{s}</Link></li>)}</ul>
            </section>
          )}
        </div>

        {q.figure && (
          <aside className="card page-image">
            <button className="link" onClick={() => setShowPage((s) => !s)}>{showPage ? "Hide" : "Show"} original exam page</button>
            {showPage && <img src={`/${q.figure}`} alt={`Exam page ${q.page}`} />}
          </aside>
        )}
      </div>
    </>
  );
}
