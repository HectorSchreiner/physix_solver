"""Run every exam question that has a linked solver and compare with the stored answer.

Usage: uv run physix-verify [--verbose] [exam-id ...]
"""

from __future__ import annotations

import sys

from .core.mc_match import match_options, match_statements
from .core.registry import load_all, run
from .exams import load_exams


def check_question(q: dict) -> tuple[str, list[str], str]:
    """Return (status, selected, detail). status: ok | mismatch | error | unlinked | noanswer."""
    if not q.get("solver"):
        return "unlinked", [], ""
    try:
        res = run(q["solver"], q.get("params", {}))
        if q.get("statements"):
            m = match_statements(res, q["statements"], q.get("tol", 0.03))
        else:
            m = match_options(res, q["match_options"], q.get("match"), rel_tol=q.get("tol", 0.03), multi=q["type"] == "multi")
    except Exception as exc:  # noqa: BLE001
        return "error", [], f"{type(exc).__name__}: {exc}"
    sel = m["selected"]
    ans = sorted(q.get("answer") or [])
    if not ans:
        return "noanswer", sel, ""
    return ("ok" if sel == ans else "mismatch"), sel, f"expected {ans}"


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    verbose = "--verbose" in argv
    only = [a for a in argv if not a.startswith("--")]
    load_all()
    counts = {"ok": 0, "mismatch": 0, "error": 0, "unlinked": 0, "noanswer": 0}
    for exam_id, exam in load_exams().items():
        if only and exam_id not in only:
            continue
        for q in exam["questions"]:
            status, sel, detail = check_question(q)
            counts[status] += 1
            if status in ("mismatch", "error") or (verbose and status != "unlinked"):
                print(f"{status.upper():9} {q['ref']:12} {q.get('solver', ''):40} got {sel} {detail}")
            elif verbose:
                print(f"{'UNLINKED':9} {q['ref']:12} answer={q.get('answer')}")
    total = sum(counts.values())
    print(f"\n{total} questions: " + ", ".join(f"{k} {v}" for k, v in counts.items()))
    return 1 if counts["mismatch"] or counts["error"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
