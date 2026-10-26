---
name: add-solver
description: Implement a new deterministic solver (step-by-step, unit-aware, option-matchable) for a type of physics exam exercise, register it, link exam questions to it and add tests. Use when a question type has no solver or the user asks for a new calculator/solver.
---

# Add a solver

1. **Choose the category module** `backend/physix/solvers/<category>.py` and an id `<category>.<snake_name>`. Check `SOLVERS` first so you don't duplicate an existing solver; extending an existing solver with an optional input is often better.
2. **Implement** following the existing pattern:
   ```python
   @solver(
       "rotation.example", "rotation", "Human readable title",
       [
           Input("m", "Mass", "kg", 2.0),
           Input("v", "Speed (leave empty to solve)", "m/s", optional=True),
           Input("kind", "Type", "", "elastic", kind="choice", choices=["elastic", "inelastic"]),
       ],
       description="One-line method summary; the physics in words.",
       refs=["2026-06/q12"],
   )
   def example(m, v, kind):
       r = Result()
       r.step("What we do", rf"x = {L(value)}\,\mathrm{{m}}")
       r.value("x", "label shown in UI", value, "m")
       return r
   ```
   - Inputs arrive as SI floats (users may type units). Defaults should reproduce an exam question.
   - Show every physical step (principle → equation → numbers). Raise `ValueError("readable message")` for bad input.
   - Return symbolic answers as SymPy expressions (positive symbols) so the symbolic option matching works.
   - Pure and deterministic: no I/O, no randomness, no network.
3. **Link exam questions**: set `solver/params/match` in `data/exams/*.yaml` and add the refs.
4. **Theory**: if the method isn't covered on the category page, extend `content/explanations/<category>.md`, and add formulas to `core/formulas.py` if useful.
5. **Test**: `uv run pytest -q`. The exam tests cover linked questions automatically, and `test_every_solver_runs_with_defaults` covers the defaults. Add a focused unit test in `tests/` for tricky branches.
6. Rebuilding the UI is not needed; forms are generated from the schema.
