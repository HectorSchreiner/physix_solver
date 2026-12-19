---
name: add-simulator
description: >-
  Use this skill when adding or modifying an interactive physics simulator under
  Værktøjer › Simuleringer in Physix. Covers backend solvers in simtools.py,
  frontend components in frontend/src/sims/, state persistence, and UI checks.
---

# Add or Update a Physix Simulator

Simulators live under **Værktøjer › Simuleringer** and can also be embedded in
exam drafts. All math must be deterministic (closed formulas, NumPy/SciPy, or
SymPy), offline, and use DTU's convention `g = 9.82 m/s²`.

## Architecture

- **Backend solver (when finding unknowns from unit-bearing inputs):**
  `backend/physix/simtools.py` + route in `backend/physix/app.py` + client helper
  in `frontend/src/api.ts`.
  - Parse optional raw user text with `_num()` / `parse_quantity()` so inputs
    like `"2,0 atm"` or `"55,1 L"` work with decimal commas and units.
  - Raise `CalcError` with a short, plain **Danish** message on invalid input.
- **Frontend simulator component:**
  `frontend/src/sims/<Name>.tsx`
  - Reuse shared UI/state helpers from `frontend/src/sims/kit.tsx` (including
    `usePersisted` so state survives reload in `localStorage`).
  - Keep all UI text in concise **Danish** with units shown on every value
    field.
  - No references to lecture numbers, exam sets, or book chapters.
- **Registration:**
  Add a `SimDef` entry to `SIMS` in `frontend/src/sims/index.tsx` with:
  - `id` (Danish slug), `title`, `summary`, `topics` (topic IDs or `"all"`),
    and `Component`.
- **Styles:**
  Follow existing simulator styles in `frontend/src/styles.css`.

## Verification

1. Verify numerical outputs independently with SymPy or hand calculation.
2. Build frontend: `cd frontend && npm run build`.
3. Run tests: `uv run pytest -q`.
4. Add or update a check in `scripts/ui_check.py` exercising the simulator and
   run `uv run python scripts/ui_check.py` (must end with `N/N OK`).
