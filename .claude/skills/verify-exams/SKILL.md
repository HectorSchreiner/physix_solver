---
name: verify-exams
description: Run the exam verification (every linked question must reproduce its stored answer), investigate mismatches/errors and fix solvers, params or answers. Use after changing solvers or exam YAML, or when the user asks whether the tool solves the exams correctly.
---

# Verify exams

1. Run `uv run physix-verify --verbose` (optionally with exam ids). Statuses: `ok`, `mismatch`, `error`, `unlinked` (no solver) and `noanswer`.
2. For each **error**, run the solver directly to see the traceback:
   ```bash
   uv run python -c "from physix.exams import question; from physix.core.registry import load_all, run; load_all(); q=question('2020-05/q16'); r=run(q['solver'], q['params']); print([(v.name, v.display()) for v in r.values], r.warnings)"
   ```
3. For each **mismatch**, decide which part is wrong:
   - wrong `params` (units, an input that was left empty but has a default, a value misread from the figure): fix the YAML;
   - a solver bug: fix the solver and add a regression test;
   - matching (option text not parsable, tolerance, wrong `match` name): add `values:`, adjust `tol` with a reason, or use `statements:`;
   - the stored answer is wrong: re-derive it from the page image before changing it, and update `explanation`.
4. Try to reduce **unlinked** questions where a solver makes sense. Conceptual and graph questions may stay unlinked if they have an explanation.
5. Finish with `uv run pytest -q` passing, and report the counts to the user.
