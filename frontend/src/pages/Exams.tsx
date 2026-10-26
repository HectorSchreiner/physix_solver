import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { Loading } from "../components/Layout";
import { useApi } from "../useApi";

export function ExamsPage() {
  const [exams, error] = useApi(api.exams, []);
  if (!exams) return <Loading error={error} />;
  return (
    <>
      <h1>Exam sets</h1>
      <div className="grid small">
        {[...exams].reverse().map((e) => (
          <Link key={e.id} to={`/exams/${e.id}`} className="card list-item">
            <h3>{e.title}</h3>
            <div className="meta">Course {e.course} · {e.duration} · {e.n_questions} questions</div>
          </Link>
        ))}
      </div>
    </>
  );
}

export function ExamPage() {
  const { id = "" } = useParams();
  const [exam, error] = useApi(() => api.exam(id), [id]);
  if (!exam) return <Loading error={error} />;
  return (
    <>
      <p className="crumbs"><Link to="/exams">Exam sets</Link> / {exam.title}</p>
      <h1>{exam.title}</h1>
      {exam.notes && <p className="lead">{exam.notes}</p>}
      <div className="list">
        {exam.questions?.map((q) => (
          <Link key={q.n} to={`/exams/${exam.id}/${q.n}`} className="card list-item">
            <h3><span className="badge">Q{q.n}</span> {q.title}</h3>
            <div className="meta">
              {q.category} · {q.type === "multi" ? "multiple answer" : "single answer"}
              {q.solver ? " · auto-solvable" : ""}
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
