import { Link } from "react-router-dom";
import { api } from "../api";
import { Loading } from "../components/Layout";
import { useApi } from "../useApi";

const ICONS: Record<string, string> = {
  kinematics: "➶", dynamics: "⇄", circular: "◎", energy: "⚡", momentum: "⇶", rotation: "⟳",
  oscillations: "∿", gravitation: "◍", fluids: "≋", data: "📈", thermo: "🌡",
};

export function Home() {
  const [cats, error] = useApi(api.categories, []);
  if (!cats) return <Loading error={error} />;
  return (
    <>
      <section className="hero">
        <h1>Physics exam helper</h1>
        <p>
          Pick a topic for theory, step-by-step solvers and every old exam question on it. Or use the{" "}
          <Link to="/equations">equation solver</Link> for anything else.
        </p>
      </section>
      <div className="grid">
        {cats.map((c) => (
          <Link key={c.id} to={`/category/${c.id}`} className="card category-card">
            <div className="cat-icon">{ICONS[c.id] ?? "•"}</div>
            <h2>{c.title}</h2>
            <p>{c.summary}</p>
            <div className="meta">
              <span>{c.n_solvers} solvers</span>
              <span>{c.n_questions} exam questions</span>
              <span>{c.n_formulas} formulas</span>
            </div>
            <div className="badges">{c.courses.map((k) => <span key={k} className="badge">{k}</span>)}</div>
          </Link>
        ))}
      </div>
    </>
  );
}
