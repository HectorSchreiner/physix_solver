---
name: add-category
description: Add a new topic category (e.g. waves, electromagnetism) end-to-end – category entry, solver module, formulas, theory page, exam links and UI icon. Use when exams cover a topic that has no category yet.
---

# Add a category

1. Add `{"id", "title", "courses", "summary"}` to `backend/physix/categories.py` (id: lowercase, one word).
2. Create `backend/physix/solvers/<id>.py` with at least one solver (see the add-solver skill). Modules are auto-discovered by `load_all()`.
3. Add formulas with `category="<id>"` to `backend/physix/core/formulas.py`.
4. Write `backend/physix/content/explanations/<id>.md` (see the write-explanation skill).
5. Add an icon to `ICONS` in `frontend/src/pages/Home.tsx` and rebuild (`npm run build`).
6. Re-categorise the relevant exam questions in `data/exams/*.yaml` and run `uv run pytest -q`.
