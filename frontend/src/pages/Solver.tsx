import { Link, useParams } from "react-router-dom";
import { api, questionLink } from "../api";
import { Loading } from "../components/Layout";
import { SolverPanel } from "../components/SolverPanel";
import { useApi } from "../useApi";

export function SolverPage() {
  const { id = "" } = useParams();
  const [schema, error] = useApi(() => api.solver(id), [id]);
  if (!schema) return <Loading error={error} />;
  return (
    <>
      <p className="crumbs">
        <Link to="/">Categories</Link> / <Link to={`/category/${schema.category}`}>{schema.category}</Link> / {schema.title}
      </p>
      <h1>{schema.title}</h1>
      {schema.description && <p className="lead pre">{schema.description}</p>}
      <p className="hint">Values accept units (<code>10 km</code>, <code>120 °C</code>, <code>2.5 L</code>, <code>1 atm</code>). A bare number is taken in the unit shown.</p>
      <SolverPanel schema={schema} />
      {schema.questions && schema.questions.length > 0 && (
        <section className="card">
          <h3>Exam questions solved with this tool</h3>
          <ul>
            {schema.questions.map((q) => (
              <li key={q.ref}>
                <Link to={questionLink(q.ref)}>{q.ref}: {q.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export function SolversPage() {
  const [solvers, error] = useApi(api.solvers, []);
  if (!solvers) return <Loading error={error} />;
  const byCat = new Map<string, typeof solvers>();
  for (const s of solvers) byCat.set(s.category, [...(byCat.get(s.category) ?? []), s]);
  return (
    <>
      <h1>All solvers</h1>
      {[...byCat.entries()].map(([cat, list]) => (
        <section key={cat}>
          <h2 className="section-title">{cat}</h2>
          <div className="grid small">
            {list.map((s) => (
              <Link key={s.id} to={`/solver/${s.id}`} className="card list-item">
                <h3>{s.title}</h3>
                <div className="meta mono">{s.id}</div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
