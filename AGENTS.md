# Physix Solver – agent guide

An **offline** exam helper for the DTU physics multiple-choice exams (10018 Physics 1 and 10060 Physics PF).
Students pick a category and get theory, deterministic step-by-step solvers, and every old exam question for that topic, with automatic matching of results to the options.

## Hard rules
- **Offline at runtime.** The app is used during exams without internet. Never add a CDN, web font URL, remote API, telemetry or a runtime LLM call. All frontend assets are bundled by Vite.
- **Deterministic solvers.** SymPy, NumPy or SciPy only. No randomness (symbolic comparison uses fixed probe values).
- **g = 9.82 m/s²** (the DTU convention) unless the question states otherwise. Constants live in `backend/physix/core/units.py`.
- Do not mark an exam answer as known unless you derived it (with a solver, or by reasoning you wrote in `explanation`). If unsure, set `answer: null` and explain in `answer_note`.

## Commands
```bash
nix develop                 # optional dev shell: python, uv, node, poppler-utils
uv sync                     # Python deps (backend/physix is installed editable)
uv run pytest -q            # all tests, incl. every linked exam question
uv run physix-verify        # report: ok / mismatch / error / unlinked per question (--verbose)
cd frontend && npm install && npm run build   # build the UI into frontend/dist
uv run physix               # serve UI + API on http://127.0.0.1:8000
cd frontend && npm run dev  # hot-reload UI on :5173 (proxies /api to :8000)
```

## Architecture
```
backend/physix/
  app.py              FastAPI: /api/categories, /api/solvers, /api/solve, /api/equations/*, /api/exams, /api/questions, /api/search
                      + serves frontend/dist (SPA fallback) and data/figures
  categories.py       category ids/titles shown on the home page
  core/registry.py    @solver(...) decorator, Input specs, run(); inputs are converted to the declared SI unit
  core/result.py      Result: .step(text, latex), .value(name, label, value, unit, uncertainty), .table(), .warn()
  core/units.py       pint parsing ("10 km", "120 °C", "2.5 L", "1 atm"), constants, number formatting
  core/mc_match.py    option matching: numeric (unit-aware, rel. tolerance, ± uncertainty), symbolic (probe values),
                      statements ("I_A > I_B", "x = 3 and y = 4")
  core/equation_solver.py  general SymPy system solver (symbolic or numeric)
  core/formulas.py    formula sheet (equation string + LaTeX + symbol descriptions) per category
  solvers/<category>.py    one module per category; tools.py exposes the equation solver as a linkable solver
  content/explanations/<category>.md   theory pages (Markdown + $KaTeX$)
  exams.py, verify.py question bank loader and verification CLI
data/exams/<id>.yaml  cleaned question bank (ids: 2017-05, 2017-08, 2019-05, 2020-05, 2024-05, 2025-06, 2026-06)
data/figures/<id>/pN.png   rendered exam pages (one per PDF page)
docs/exam_sets/       original exam PDFs (source of truth)
frontend/src/         React + TS; SolverPanel builds forms from the solver schema, ResultView renders steps/values/matches
scripts/ingest_exam.py     PDF -> page PNGs + draft YAML
tests/                pytest (test_core.py, test_exams.py)
```

## Conventions
- **Solver ids** are `<category>.<snake_name>`. The function name matches `<snake_name>`. Each solver lists the exam refs it reproduces in `refs=["2026-06/q12"]`.
- Inputs: `kind` is one of `number` (with `unit`), `list`, `text`, `expr`, `choice`, `bool` or `table` (with `columns`). Give every input a sensible default (ideally the exam's values), so the form works with one click.
- Write steps as a short sentence plus a LaTeX line, using the `L()` helper from `core/result.py` for numbers. Name values in snake case (`t_flight`, `a_cm`). Names are used by `match:` and `statements:` in the YAML.
- Symbolic results are SymPy expressions passed to `r.value(...)`, and they are matched symbolically against options such as `"L*sqrt(g/(2*h))"`.
- Category ids: kinematics, dynamics, circular, energy, momentum, rotation, oscillations, gravitation, fluids, data, thermo. `tools` is cross-cutting.

## Exam question schema (data/exams/<id>.yaml)
```yaml
- n: 12                 # question number in the exam
  page: 13              # PDF page -> figures/<id>/p13.png
  title: Ball dropped on a balanced rod
  category: rotation
  type: single          # or multi
  text: Short clean English statement with all numbers (figures are shown from the page image)
  options: {A: "0.215 rad/s", B: ...}     # display text; keep it SymPy/pint-parsable when possible
  values: {A: "0.20"}                     # optional: parsable stand-ins for options used for matching
  solver: rotation.angular_collision      # optional
  params: {I0: 16.0, m: 2.0, r: 2.0, drop_h: 1.80}
  match: [omega]                          # result value names compared to the options
  statements: {A: "I_A > I_B"}            # alternative to match: evaluate relations on result values
  tol: 0.03                               # relative tolerance (default 3 %)
  suggested: [kinematics.projectile_grid] # tools shown when no solver is linked
  answer: [F]                             # or null
  answer_note: optional caveat
  explanation: one or two sentences with the key physics
```
YAML gotcha: a plain scalar containing `": "` breaks parsing. Quote it or rephrase.

## Workflows (skills in .claude/skills)
- `ingest-exam` – add a new exam PDF to the question bank.
- `add-solver` – implement a solver for a question type, link it, and test it.
- `write-explanation` – write or extend a theory page.
- `verify-exams` – run the verification and fix mismatches.
- `add-category` – add a new topic category end-to-end.

Finish every change with `uv run pytest -q` (and `npm run build` if you touched `frontend/`).
