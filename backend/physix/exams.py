"""Exam question bank loaded from data/exams/*.yaml."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import yaml

from .paths import DATA_DIR


@lru_cache(maxsize=1)
def load_exams() -> dict[str, dict]:
    exams = {}
    for f in sorted((DATA_DIR / "exams").glob("*.yaml")):
        if f.name.endswith(".draft.yaml"):
            continue
        exam = yaml.safe_load(f.read_text(encoding="utf-8"))
        for q in exam.get("questions", []):
            q.setdefault("type", "single")
            q.setdefault("options", {})
            q["options"] = {str(k): str(v) for k, v in q["options"].items()}
            # `values` overrides option texts that cannot be parsed ("1 box", "Helium gets 20 % ...")
            q["match_options"] = {**q["options"], **{str(k): str(v) for k, v in (q.get("values") or {}).items()}}
            if q.get("page") and not q.get("figure"):
                q["figure"] = f"figures/{exam['id']}/p{q['page']}.png"
            q["ref"] = f"{exam['id']}/q{q['n']}"
            q["exam"] = exam["id"]
        exams[exam["id"]] = exam
    return exams


def all_questions() -> list[dict]:
    return [q for e in load_exams().values() for q in e.get("questions", [])]


def question(ref: str) -> dict | None:
    exam_id, _, qn = ref.partition("/")
    exam = load_exams().get(exam_id)
    if not exam:
        return None
    return next((q for q in exam["questions"] if f"q{q['n']}" == qn), None)


def figure_path(rel: str) -> Path:
    return DATA_DIR / rel
