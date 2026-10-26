---
name: ingest-exam
description: Add a new DTU physics exam PDF to the question bank (render pages, write data/exams/<id>.yaml with cleaned questions, options, categories, linked solvers and answers). Use when a new exam set appears in docs/exam_sets or the user asks to import/ingest an exam.
---

# Ingest an exam

1. **Pick an id** `YYYY-MM` (exam month), e.g. `2027-06`.
2. **Render and draft** (needs poppler; use `nix develop` or `nix shell nixpkgs#poppler-utils -c ...`):
   ```bash
   uv run python scripts/ingest_exam.py "docs/exam_sets/<file>.pdf" <id>
   ```
   This writes `data/figures/<id>/pN.png` (every page) and `data/exams/<id>.draft.yaml` (raw text per question with its page). Drafts are ignored by the app.
3. **Read every question page image** (`data/figures/<id>/pN.png`) with the Read tool. pdftotext garbles math (`𝑣𝑣`, broken fractions), so the image is the source of truth for formulas, figures and values given only in figures.
4. **Write `data/exams/<id>.yaml`** following the schema in AGENTS.md:
   - header: `id`, `title`, `course`, `date`, `duration`, `source`, `notes` (scoring rules).
   - Skip pure admin questions (e.g. "Danish or English?").
   - `text`: a short English statement that includes every number needed (including values read from figures).
   - `options`: make them parsable. Numbers with units (`"7.6 cm"`, `"9.58 ± 0.31 m/s^2"`), and SymPy syntax for symbolic options (`"sqrt(g*L^2/(2*h))"`, `"2*I1/3"`). If the display text can't be parsed, add `values:` with parsable stand-ins.
   - `category`: one of the ids in `backend/physix/categories.py`.
5. **Link solvers**: search `uv run python -c "from physix.core.registry import load_all,SOLVERS; load_all(); print(*SOLVERS, sep='\n')"`. Set `solver`, `params` and `match` (or `statements`). Use `tools.equation_system` for one-off derivations. If no solver fits and the type will recur, use the `add-solver` skill.
6. **Answers**: derive each one. For conceptual or graph questions, reason from the figure and write the argument in `explanation`. If you are not sure, use `answer: null` plus `answer_note`.
7. **Verify**: `uv run physix-verify <id> --verbose` must show no mismatch or error. Then run `uv run pytest -q`.
8. Delete the draft file when done.
