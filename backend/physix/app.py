"""FastAPI app: JSON API + the built React frontend, all served from localhost.

This is the HTTP adapter. Endpoints are declared with their request/response
shapes; the logic behind them is not implemented yet (501).
"""

from __future__ import annotations

import argparse
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .core.registry import load_all
from .core.units import dimension_of
from .paths import DATA_DIR, FRONTEND_DIST
from .calc import CalcError, convert_quantity, explore
from .calc import explore_many
from .calc import solve as solve_formula
from .topics import topic, topic_summaries
from . import analyze, bruteforce, examsets, simtools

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
    process: str | None = None   # isobar, isokor, isoterm, adiabat (topics with processes)


@app.post("/api/topics/{topic_id}/explore")
def topic_explore(topic_id: str, req: ExploreRequest) -> dict:
    t = topic(topic_id)
    if not t:
        raise HTTPException(404, "unknown topic")
    try:
        return explore(t, req.known, req.target, process=req.process)
    except CalcError as exc:
        raise HTTPException(422, str(exc)) from exc


class ExploreManyRequest(BaseModel):
    topics: list[str] = []        # topic ids to solve over at once
    known: dict[str, str] = {}    # quantity id -> value with optional unit
    target: str | None = None
    process: str | None = None


@app.post("/api/explore")
def explore_multi(req: ExploreManyRequest) -> dict:
    """The task solver over several topics at once (e.g. one exam question that uses heat and gas)."""
    if not req.topics:
        raise HTTPException(400, "Vælg mindst ét emne.")
    ts = []
    for tid in req.topics:
        t = topic(tid)
        if not t:
            raise HTTPException(404, f"Ukendt emne: {tid}")
        ts.append(t)
    try:
        return explore_many(ts, req.known, req.target, process=req.process)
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


# ------------------------------------------------------------------ visual tools (Værktøjer › Simuleringer)

def _tool(fn, *args):
    try:
        return fn(*args)
    except CalcError as exc:
        raise HTTPException(422, str(exc)) from exc


def _formula(topic_id: str, formula_id: str) -> dict:
    t = topic(topic_id)
    if not t:
        raise HTTPException(404, "Ukendt emne.")
    f = next((x for x in t["formulas"] if x["id"] == formula_id), None)
    if not f:
        raise HTTPException(404, "Ukendt formel.")
    return f


@app.post("/api/tools/cycle")
def tool_cycle(body: dict) -> dict:
    return _tool(simtools.cycle, body.get("gas") or {}, body.get("n") or "", body.get("states") or [],
                 body.get("processes") or [])


@app.post("/api/tools/projectile")
def tool_projectile(body: dict) -> dict:
    return _tool(simtools.projectile, body)


@app.post("/api/tools/machines")
def tool_machines(body: dict) -> dict:
    return _tool(simtools.machines, body.get("items") or [], bool(body.get("coupled")))


@app.post("/api/tools/ratio")
def tool_ratio(body: dict) -> dict:
    f = _formula(body.get("topic", ""), body.get("formula", ""))
    return _tool(simtools.ratio, f, body.get("unknown", ""), body.get("factors") or {}, body.get("values") or {})


@app.post("/api/tools/scales")
def tool_scales(body: dict) -> dict:
    return _tool(simtools.scales, body.get("variables") or [], str(body.get("target", "laengde")), str(body.get("candidate", "")))


@app.post("/api/tools/uncertainty")
def tool_uncertainty(body: dict) -> dict:
    f = _formula(body.get("topic", ""), body.get("formula", ""))
    return _tool(simtools.uncertainty, f, body.get("unknown", ""), body.get("rel") or {}, body.get("values") or {})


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


# ---------------------------------------------------------------- exam sets (stored only on this computer)
# No analysis of the PDF: the student cuts questions out and links their work to them.

class WorkRequest(BaseModel):
    answers: dict[str, str] = {}
    keys: dict[str, str] = {}
    notes: dict[str, str] = {}
    texts: dict[str, str] = {}
    topics: dict[str, list[str]] = {}  # question number -> its topics (overemner)
    solver: dict[str, dict[str, Any]] = {}
    pages: dict[str, list[dict[str, Any]]] = {}  # "q:7" / "d:<id>" -> the page's blocks
    drafts: list[dict[str, Any]] = []
    tabs: list[str] | None = None
    active: str | None = None
    opened: list[int] | None = None


class QuestionRequest(BaseModel):
    n: int | None = None
    title: str = ""
    page: int | None = None
    box: list[float] | None = None  # left, top, right, bottom as fractions of the page


class QuestionUpdate(BaseModel):
    n: int | None = None
    title: str | None = None
    page: int | None = None
    box: list[float] | None = None
    clear_box: bool = False


class RenameRequest(BaseModel):
    title: str


def _examset(fn, *args, **kw):
    try:
        return fn(*args, **kw)
    except KeyError:
        raise HTTPException(404, "Eksamenssættet eller opgaven findes ikke på denne computer.") from None
    except examsets.ExamSetError as exc:
        raise HTTPException(400, str(exc)) from None


@app.get("/api/examsets")
def examsets_list() -> list[dict]:
    return examsets.list_sets()


@app.post("/api/examsets")
async def examsets_open(request: Request) -> dict:
    """Body: the PDF itself (application/pdf). Header X-Filename: its name (URL-encoded)."""
    from urllib.parse import unquote

    data = await request.body()
    set_id = _examset(examsets.open_pdf, data, unquote(request.headers.get("x-filename", "eksamenssæt.pdf")))
    return {"id": set_id}


class BlankRequest(BaseModel):
    title: str = ""


@app.post("/api/examsets/blank")
def examsets_blank(req: BlankRequest) -> dict:
    """An exam on paper: no PDF, the student writes each question on its own page."""
    return {"id": _examset(examsets.create_blank, req.title)}


@app.get("/api/examsets/{set_id}")
def examsets_get(set_id: str) -> dict:
    return _examset(examsets.get_set, set_id)


@app.put("/api/examsets/{set_id}/work")
def examsets_save(set_id: str, req: WorkRequest) -> dict:
    return _examset(examsets.save_work, set_id, req.model_dump())


@app.post("/api/examsets/{set_id}/reset")
def examsets_reset(set_id: str) -> dict:
    return _examset(examsets.reset_work, set_id)


@app.patch("/api/examsets/{set_id}")
def examsets_rename(set_id: str, req: RenameRequest) -> dict:
    return _examset(examsets.rename_set, set_id, req.title)


@app.post("/api/examsets/{set_id}/questions")
def examsets_add_question(set_id: str, req: QuestionRequest) -> dict:
    return _examset(examsets.add_question, set_id, req.n, req.title, req.page, req.box)


@app.patch("/api/examsets/{set_id}/questions/{n}")
def examsets_update_question(set_id: str, n: int, req: QuestionUpdate) -> dict:
    return _examset(examsets.update_question, set_id, n, new_n=req.n, title=req.title,
                    page=req.page, box=req.box, clear_box=req.clear_box)


@app.post("/api/examsets/{set_id}/questions/{n}/images")
async def examsets_add_image(set_id: str, n: int, request: Request) -> dict:
    """Body: the image itself (a pasted screenshot or a dropped/picked file)."""
    return _examset(examsets.add_image, set_id, n, await request.body())


@app.delete("/api/examsets/{set_id}/questions/{n}/images/{name}")
def examsets_delete_image(set_id: str, n: int, name: str) -> dict:
    return _examset(examsets.delete_image, set_id, n, name)


class AnalyzeRequest(BaseModel):
    question_box: list[float] | None = None
    answer_box: list[float] | None = None
    topic_ids: list[str] | None = None


@app.post("/api/examsets/{set_id}/questions/{n}/analyze")
def examsets_analyze_question(set_id: str, n: int, req: AnalyzeRequest) -> dict:
    return _examset(
        analyze.analyze_question,
        set_id,
        n,
        question_box=req.question_box,
        answer_box=req.answer_box,
        topic_ids=req.topic_ids,
    )


class MatchOptionsRequest(BaseModel):
    options: list[dict[str, Any]] = []
    results: list[dict[str, Any]] = []


@app.post("/api/analyze/match")
def analyze_match_options(req: MatchOptionsRequest) -> dict:
    return {"options": analyze.match_options_with_derived(req.options, req.results)}


class BruteforceRequest(BaseModel):
    rows: list[dict[str, Any]] = []
    options: list[dict[str, Any]] = []
    topics: list[str] = []
    search_all_topics: bool = False


@app.post("/api/analyze/bruteforce")
def analyze_bruteforce(req: BruteforceRequest) -> dict:
    return bruteforce.bruteforce_matches(
        rows=req.rows,
        options=req.options,
        topic_ids=req.topics,
        search_all_topics=req.search_all_topics,
    )


@app.delete("/api/examsets/{set_id}/questions/{n}")
def examsets_delete_question(set_id: str, n: int) -> dict:
    _examset(examsets.delete_question, set_id, n)
    return {"ok": True}


@app.delete("/api/examsets/{set_id}")
def examsets_delete(set_id: str) -> dict:
    _examset(examsets.delete_set, set_id)
    return {"ok": True}


@app.get("/api/examsets/{set_id}/img/{name}", include_in_schema=False)
def examsets_image(set_id: str, name: str):
    return FileResponse(_examset(examsets.image_path, set_id, name), media_type="image/png",
                        headers={"Cache-Control": "private, max-age=86400"})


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
