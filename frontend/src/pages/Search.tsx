import { Link, useSearchParams } from "react-router-dom";
import { api, questionLink } from "../api";
import { Loading } from "../components/Layout";
import { Tex } from "../components/Math";
import { useApi } from "../useApi";

export function SearchPage() {
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  const [res, error] = useApi(() => api.search(q), [q]);
  if (!res) return <Loading error={error} />;
  const empty = !res.solvers.length && !res.questions.length && !res.formulas.length;
  return (
    <>
      <h1>Search: “{q}”</h1>
      {empty && <p>Nothing found.</p>}
      {res.solvers.length > 0 && <h2 className="section-title">Solvers</h2>}
      <div className="list">
        {res.solvers.map((s) => (
          <Link key={s.id} to={`/solver/${s.id}`} className="card list-item"><h3>{s.title}</h3><div className="meta">{s.category}</div></Link>
        ))}
      </div>
      {res.formulas.length > 0 && <h2 className="section-title">Formulas</h2>}
      <div className="list">
        {res.formulas.map((f) => (
          <Link key={f.id} to={`/equations?f=${f.id}`} className="card list-item"><h3>{f.name}</h3><Tex tex={f.latex} /></Link>
        ))}
      </div>
      {res.questions.length > 0 && <h2 className="section-title">Exam questions</h2>}
      <div className="list">
        {res.questions.map((x) => (
          <Link key={x.ref} to={questionLink(x.ref)} className="card list-item"><h3><span className="badge">{x.ref}</span> {x.title}</h3></Link>
        ))}
      </div>
    </>
  );
}
