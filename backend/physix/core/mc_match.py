"""Multiple-choice option matching.

numeric (unit-aware, relative tolerance, ± uncertainty), symbolic (fixed probe
values, deterministic) and statements ("I_A > I_B", "x = 3 and y = 4").
"""

from __future__ import annotations

from dataclasses import dataclass

from .result import Result


@dataclass
class OptionScore:
    letter: str
    text: str
    error: float | None  # relative error (numeric) or 0/1 (symbolic); None = not comparable
    target: str = ""


def parse_numeric_option(text: str) -> tuple[float, float | None, str] | None:
    """"g = 9.58 ± 0.31 m/s^2" -> (value, uncertainty, unit) or None."""
    raise NotImplementedError


def parse_symbolic(text: str, extra: dict | None = None):
    raise NotImplementedError


def symbolic_equal(a, b) -> bool:
    raise NotImplementedError


def evaluate_statement(expr: str, values: dict[str, float], rel_tol: float = 0.01) -> bool | None:
    raise NotImplementedError


def match_statements(result: Result, statements: dict[str, str], rel_tol: float = 0.01) -> dict:
    """Return ``{"selected": [...], "scores": [...], "method": "statements"}``."""
    raise NotImplementedError


def match_options(result: Result, options: dict[str, str], targets: list[str] | None = None,
                  rel_tol: float = 0.03, multi: bool = False) -> dict:
    """Score every option against the result.

    Returns ``{"selected": [...], "scores": [...], "method": ...}``.
    """
    raise NotImplementedError
