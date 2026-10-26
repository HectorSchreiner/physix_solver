import { FormEvent, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

export function Layout() {
  const nav = useNavigate();
  const loc = useLocation();
  const [q, setQ] = useState("");
  useEffect(() => window.scrollTo(0, 0), [loc.pathname]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">⚛ Physix</Link>
        <nav>
          <NavLink to="/" end>Categories</NavLink>
          <NavLink to="/equations">Equation solver</NavLink>
          <NavLink to="/solvers">All solvers</NavLink>
          <NavLink to="/exams">Exam sets</NavLink>
        </nav>
        <form onSubmit={submit} className="search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search solvers, formulas, questions…" />
        </form>
      </header>
      <main>
        <Outlet />
      </main>
      <footer>Offline · deterministic solvers (SymPy/NumPy) · g = 9.82 m/s² unless stated</footer>
    </div>
  );
}

export function Loading({ error }: { error?: string | null }) {
  return error ? <div className="error">⚠ {error}</div> : <div className="loading">Loading…</div>;
}
