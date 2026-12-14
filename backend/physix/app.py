"""FastAPI app: JSON API + the built React frontend, all served from localhost.

This is the HTTP adapter. Endpoints are declared with their request/response
shapes; the logic behind them is not implemented yet (501).
"""

from __future__ import annotations

import argparse
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .core.registry import load_all
from .core.units import dimension_of
from .paths import DATA_DIR, FRONTEND_DIST
from .calc import CalcError, convert_quantity, explore
from .calc import solve as solve_formula
from .topics import topic, topic_summaries

load_all()
app = FastAPI(title="Physix solver", docs_url="/api/docs", openapi_url="/api/openapi.json")


def _todo() -> HTTPException:
    return HTTPException(501, "not implemented")


@app.get("/api/topics")
def topics() -> list[dict]:
    return topic_summaries()


@app.get("/api/topics/{topic_id}")
def get_topic(topic_id: str) -> dict:
    t = topic(topic_id)
    if not t:
        raise HTTPException(404, "unknown topic")
    return t


class FormulaSolveRequest(BaseModel):
    unknown: str
    values: dict[str, str] = {}
    unit: str | None = None  # optional unit for the answer, e.g. "mm" or "°C"


@app.post("/api/topics/{topic_id}/formulas/{formula_id}/solve")
def topic_formula_solve(topic_id: str, formula_id: str, req: FormulaSolveRequest) -> dict:
    t = topic(topic_id)
    f = next((f for f in (t or {}).get("formulas", []) if f["id"] == formula_id), None)
    if not f:
        raise HTTPException(404, "unknown formula")
    try:
        return solve_formula(f, req.unknown, req.values, req.unit)
    except CalcError as exc:
        raise HTTPException(422, str(exc)) from exc


class ExploreRequest(BaseModel):
    known: dict[str, str] = {}   # quantity id -> value with optional unit
    target: str | None = None


@app.post("/api/topics/{topic_id}/explore")
def topic_explore(topic_id: str, req: ExploreRequest) -> dict:
    t = topic(topic_id)
    if not t:
        raise HTTPException(404, "unknown topic")
    try:
        return explore(t, req.known, req.target)
    except CalcError as exc:
        raise HTTPException(422, str(exc)) from exc


class ConvertRequest(BaseModel):
    value: str
    to: str
    delta: bool = False  # temperature difference: 35 °C = 35 K


class DimensionRequest(BaseModel):
    text: str


@app.post("/api/units/dimension")
def unit_dimension(req: DimensionRequest) -> dict:
    dim, has_number = dimension_of(req.text)
    return {"dim": dim, "has_number": has_number}


@app.post("/api/convert")
def convert_units(req: ConvertRequest) -> dict:
    try:
        return convert_quantity(req.value, req.to, req.delta)
    except CalcError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.get("/api/categories")
def categories() -> list[dict]:
    raise _todo()


@app.get("/api/categories/{cat}")
def category(cat: str) -> dict:
    raise _todo()


@app.get("/api/solvers")
def solvers() -> list[dict]:
    raise _todo()


@app.get("/api/solvers/{sid}")
def solver_schema(sid: str) -> dict:
    raise _todo()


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
    raise _todo()


@app.get("/api/sims")
def sims(category: str | None = None) -> list[dict]:
    raise _todo()


@app.get("/api/sims/{sid}")
def sim(sid: str) -> dict:
    raise _todo()


@app.get("/api/formulas")
def formulas(category: str | None = None) -> list[dict]:
    raise _todo()


@app.get("/api/constants")
def constants() -> dict:
    raise _todo()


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
    raise _todo()


@app.post("/api/equations/solve")
def equations_solve(req: EquationRequest) -> dict:
    raise _todo()


@app.get("/api/exams")
def exams() -> list[dict]:
    raise _todo()


@app.get("/api/exams/{exam_id}")
def exam(exam_id: str) -> dict:
    raise _todo()


@app.get("/api/questions/{exam_id}/{qn}")
def get_question(exam_id: str, qn: str) -> dict:
    raise _todo()


@app.get("/api/search")
def search(q: str) -> dict:
    raise _todo()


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
