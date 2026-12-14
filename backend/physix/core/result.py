"""Solver result: step-by-step derivation plus named output values."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class Step:
    text: str
    latex: str = ""


@dataclass
class Value:
    name: str
    label: str
    value: Any  # float | list[float] | sympy expr (as str) | str
    unit: str = ""
    uncertainty: float | None = None
    latex: str = ""
    kind: str = "number"  # number | list | expr | text

    def display(self) -> str:
        raise NotImplementedError


@dataclass
class Result:
    steps: list[Step] = field(default_factory=list)
    values: list[Value] = field(default_factory=list)
    tables: list[dict] = field(default_factory=list)  # {title, columns:[...], rows:[[...]]}
    warnings: list[str] = field(default_factory=list)
    # Option letters the solver selects directly (statement / comparison questions).
    selected: list[str] | None = None

    def step(self, text: str, latex: str = "") -> "Result":
        raise NotImplementedError

    def value(self, name: str, label: str, value: Any, unit: str = "",
              uncertainty: float | None = None, latex: str = "") -> "Result":
        raise NotImplementedError

    def table(self, title: str, columns: list[str], rows: list[list[Any]]) -> "Result":
        raise NotImplementedError

    def warn(self, msg: str) -> "Result":
        raise NotImplementedError

    def get(self, name: str) -> Value:
        raise NotImplementedError

    def to_dict(self) -> dict:
        raise NotImplementedError


def L(x: float, sig: int = 4) -> str:
    """Short alias used in solvers for LaTeX-formatted numbers."""
    raise NotImplementedError
