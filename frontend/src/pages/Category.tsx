import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, questionLink } from "../api";
import { Loading } from "../components/Layout";
import { Markdown, Tex } from "../components/Math";
import { useApi } from "../useApi";

const TABS = ["Theory", "Solvers", "Formulas", "Exam questions"] as const;
type Tab = (typeof TABS)[number];

export function CategoryPage() {
  const { id = "" } = useParams();
  const [cat, error] = useApi(() => api.category(id), [id]);
  const [tab, setTab] = useState<Tab>("Solvers");
  if (!cat) return <Loading error={error} />;

  return (
    <>
      <p className="crumbs"><Link to="/">Categories</Link> / {cat.title}</p>
      <h1>{cat.title}</h1>
      <p className="lead">{cat.summary}</p>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t} className={t === tab ? "active" : ""} onClick={() => setTab(t)}>
            {t}
            {t === "Solvers" && ` (${cat.solvers.length})`}
            {t === "Formulas" && ` (${cat.formulas.length})`}
            {t === "Exam questions" && ` (${cat.questions.length})`}
          </button>
        ))}
      </div>

      {tab === "Theory" && <div className="card">{cat.explanation ? <Markdown>{cat.explanation}</Markdown> : <p>No theory page yet.</p>}</div>}

      {tab === "Solvers" && (
        <div className="list">
          {cat.solvers.map((s) => (
            <Link key={s.id} to={`/solver/${s.id}`} className="card list-item">
              <h3>{s.title}</h3>
              <p>{s.description.split("\n")[0]}</p>
              {s.refs.length > 0 && <div className="meta">Used in: {s.refs.join(", ")}</div>}
            </Link>
          ))}
          <Link to="/equations" className="card list-item muted">
            <h3>Equation solver →</h3>
            <p>Combine any formulas from the sheet and solve them symbolically or numerically.</p>
          </Link>
        </div>
      )}

      {tab === "Formulas" && (
        <div className="card">
          <table className="formulas">
            <tbody>
              {cat.formulas.map((f) => (
                <tr key={f.id}>
                  <td>{f.name}</td>
                  <td><Tex tex={f.latex} /></td>
                  <td><Link to={`/equations?f=${f.id}`}>solve →</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "Exam questions" && (
        <div className="list">
          {cat.questions.length === 0 && <p>No exam questions in this category.</p>}
          {cat.questions.map((q) => (
            <Link key={q.ref} to={questionLink(q.ref)} className="card list-item">
              <h3>
                <span className="badge">{q.ref}</span> {q.title}
              </h3>
              <div className="meta">
                {q.type === "multi" ? "multiple answer" : "single answer"}
                {q.solver ? ` · solver: ${q.solver}` : " · conceptual"}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
