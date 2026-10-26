---
name: write-explanation
description: Write or improve a category theory page (backend/physix/content/explanations/<category>.md) with key formulas, typical exam traps and a worked example linked to a real exam question. Use when the user wants explanations/theory for a topic.
---

# Write an explanation page

File: `backend/physix/content/explanations/<category>.md`, rendered with react-markdown, remark-math (`$…$`, `$$…$$`) and GFM tables.

Structure (keep it scannable; students read it under exam pressure):
1. `## Key ideas`: the governing equations with one line each on when they apply. State sign conventions.
2. `## Typical traps`: mistakes that old exam options are designed to catch. Read the wrong options in `data/exams/*.yaml` for that category to find them.
3. `## Worked example (YYYY Qn)`: a real question solved in 3–5 lines, naming the solver to use.

Rules:
- Use DTU notation and g = 9.82 m/s².
- Every formula must be correct and consistent with the solvers (check against `core/formulas.py` and the solver code).
- No external links or images (offline). Use a GFM table for process summaries.
- Afterwards, check that it renders: `cd frontend && npm run build`, then open `/category/<id>` → Theory.
