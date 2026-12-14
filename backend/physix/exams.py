"""Exam question bank, loaded from data/exams/*.yaml (storage adapter)."""

from __future__ import annotations

from pathlib import Path

from .paths import DATA_DIR

EXAMS_DIR = DATA_DIR / "exams"


def load_exams() -> dict[str, dict]:
    """Return {exam_id: exam} for every data/exams/<id>.yaml (skipping *.draft.yaml)."""
    raise NotImplementedError


def all_questions() -> list[dict]:
    raise NotImplementedError


def question(ref: str) -> dict | None:
    """Look up a question by ref, e.g. "2026-06/q12"."""
    raise NotImplementedError


def figure_path(rel: str) -> Path:
    return DATA_DIR / rel
