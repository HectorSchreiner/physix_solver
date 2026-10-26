"""FastAPI app: JSON API + the built React frontend, all served from localhost."""

from __future__ import annotations

import argparse
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .categories import BY_ID as CATEGORY_BY_ID
from .categories import CATEGORIES
from .core.equation_solver import solve_system, symbols_of
from .core.formulas import FORMULAS, formulas_for
from .core.mc_match import match_options, match_statements
from .core.registry import SOLVERS, load_all, run
from .core.units import CONSTANTS
from .exams import all_questions, load_exams, question
from .paths import CONTENT_DIR, DATA_DIR, FRONTEND_DIST

load_all()
app = FastAPI(title="Physix solver", docs_url="/api/docs", openapi_url="/api/openapi.json")


def _explanation(cat: str) -> str:
    f = CONTENT_DIR / "explanations" / f"{cat}.md"
    return f.read_text(encoding="utf-8") if f.exists() else ""


def _q_summary(q: dict) -> dict:
    return {k: q.get(k) for k in ("ref", "exam", "n", "title", "category", "type", "solver", "answer")}


@app.get("/api/categories")
def categories() -> list[dict]:
    qs = all_questions()
    return [
        {**c,
         "n_solvers": sum(1 for s in SOLVERS.values() if s.category == c["id"]),
         "n_questions": sum(1 for q in qs if q.get("category") == c["id"]),
         "n_formulas": sum(1 for f in FORMULAS if f.category == c["id"])}
        for c in CATEGORIES
    ]


@app.get("/api/categories/{cat}")
def category(cat: str) -> dict:
    if cat not in CATEGORY_BY_ID:
        raise HTTPException(404, "unknown category")
    return {
        **CATEGORY_BY_ID[cat],
        "explanation": _explanation(cat),
        "solvers": [s.schema() for s in SOLVERS.values() if s.category == cat],
        "formulas": formulas_for(cat),
        "questions": [_q_summary(q) for q in all_questions() if q.get("category") == cat],
    }


@app.get("/api/solvers")
def solvers() -> list[dict]:
    return [s.schema() for s in SOLVERS.values()]


@app.get("/api/solvers/{sid}")
def solver_schema(sid: str) -> dict:
    if sid not in SOLVERS:
        raise HTTPException(404, "unknown solver")
    spec = SOLVERS[sid]
    return {**spec.schema(), "questions": [_q_summary(q) for q in all_questions() if q.get("solver") == sid]}


class SolveRequest(BaseModel):
    solver: str
    params: dict[str, Any] = {}
    options: dict[str, str] | None = None
    statements: dict[str, str] | None = None  # letter -> "I_A > I_B" evaluated on result values
    targets: list[str] | None = None
    multi: bool = False
    tol: float = 0.03


@app.post("/api/solve")
def solve(req: SolveRequest) -> dict:
    if req.solver not in SOLVERS:
        raise HTTPException(404, "unknown solver")
    try:
        res = run(req.solver, req.params)
    except Exception as exc:  # noqa: BLE001 - shown to the user
        raise HTTPException(422, f"{type(exc).__name__}: {exc}") from exc
    out = res.to_dict()
    if req.statements:
        out["match"] = match_statements(res, req.statements, req.tol)
    elif req.options:
        out["match"] = match_options(res, req.options, req.targets or None, req.tol, req.multi)
    return out


@app.get("/api/formulas")
def formulas(category: str | None = None) -> list[dict]:
    return formulas_for(category)


@app.get("/api/constants")
def constants() -> dict:
    return {k: {"value": v, "unit": u, "description": d} for k, (v, u, d) in CONSTANTS.items()}


class EquationRequest(BaseModel):
    equations: list[str]
    knowns: dict[str, str] = {}
    unknowns: list[str]
    use_constants: bool = True
    positive_only: bool = False
    options: dict[str, str] | None = None
    multi: bool = False


@app.post("/api/equations/symbols")
def equation_symbols(equations: list[str]) -> list[str]:
    try:
        return symbols_of([e for e in equations if e.strip()])
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(422, str(exc)) from exc


@app.post("/api/equations/solve")
def equations_solve(req: EquationRequest) -> dict:
    try:
        res = solve_system([e for e in req.equations if e.strip()], req.knowns, req.unknowns,
                           req.use_constants, positive_only=req.positive_only)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(422, f"{type(exc).__name__}: {exc}") from exc
    out = res.to_dict()
    if req.options:
        out["match"] = match_options(res, req.options, None, multi=req.multi)
    return out


@app.get("/api/exams")
def exams() -> list[dict]:
    return [{k: e.get(k) for k in ("id", "title", "course", "date", "duration", "source")} | {"n_questions": len(e["questions"])}
            for e in load_exams().values()]


@app.get("/api/exams/{exam_id}")
def exam(exam_id: str) -> dict:
    e = load_exams().get(exam_id)
    if not e:
        raise HTTPException(404, "unknown exam")
    return e


@app.get("/api/questions/{exam_id}/{qn}")
def get_question(exam_id: str, qn: str) -> dict:
    q = question(f"{exam_id}/{qn}")
    if not q:
        raise HTTPException(404, "unknown question")
    return q


@app.get("/api/search")
def search(q: str) -> dict:
    needle = q.lower().strip()
    if not needle:
        return {"solvers": [], "questions": [], "formulas": []}
    hit = lambda *texts: any(needle in (t or "").lower() for t in texts)  # noqa: E731
    return {
        "solvers": [s.schema() for s in SOLVERS.values() if hit(s.title, s.description, s.id)][:20],
        "questions": [_q_summary(x) for x in all_questions() if hit(x.get("title"), x.get("text"))][:20],
        "formulas": [f for f in formulas_for() if hit(f["name"], f["equation"])][:20],
    }


app.mount("/figures", StaticFiles(directory=DATA_DIR / "figures", check_dir=False), name="figures")

if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = FRONTEND_DIST / path
        if path and f.is_file():
            return FileResponse(f)
        return FileResponse(FRONTEND_DIST / "index.html")


def main() -> None:
    import uvicorn

    ap = argparse.ArgumentParser(description="Physix exam solver (offline)")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--reload", action="store_true")
    a = ap.parse_args()
    if not FRONTEND_DIST.exists():
        print("frontend/dist not found – run `npm run build` in frontend/ (API still available at /api)")
    print(f"Physix running at http://{a.host}:{a.port}")
    uvicorn.run("physix.app:app", host=a.host, port=a.port, reload=a.reload)
