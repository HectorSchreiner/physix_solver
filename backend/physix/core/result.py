"""Solver result: step-by-step derivation plus named output values."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import sympy as sp

from .units import fmt, fmt_latex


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
        if self.kind == "number":
            s = fmt(self.value)
            if self.uncertainty is not None:
                s += f" ± {fmt(self.uncertainty, 2)}"
            return f"{s} {self.unit}".strip()
        if self.kind == "list":
            return ", ".join(fmt(v) for v in self.value) + (f" {self.unit}" if self.unit else "")
        return str(self.value)


@dataclass
class Result:
    steps: list[Step] = field(default_factory=list)
    values: list[Value] = field(default_factory=list)
    tables: list[dict] = field(default_factory=list)  # {title, columns:[...], rows:[[...]]}
    warnings: list[str] = field(default_factory=list)
    # Option letters the solver selects directly (statement / comparison questions).
    selected: list[str] | None = None

    def step(self, text: str, latex: str = "") -> "Result":
        self.steps.append(Step(text, latex))
        return self

    def value(self, name: str, label: str, value: Any, unit: str = "",
              uncertainty: float | None = None, latex: str = "") -> "Result":
        if isinstance(value, sp.Basic):
            v = Value(name, label, str(value), unit, None, latex or sp.latex(value), "expr")
        elif isinstance(value, (list, tuple)):
            v = Value(name, label, [float(x) for x in value], unit, None, latex, "list")
        elif isinstance(value, str):
            v = Value(name, label, value, unit, None, latex, "text")
        else:
            v = Value(name, label, float(value), unit, uncertainty, latex, "number")
        self.values.append(v)
        return self

    def table(self, title: str, columns: list[str], rows: list[list[Any]]) -> "Result":
        self.tables.append({"title": title, "columns": columns, "rows": [[_cell(c) for c in r] for r in rows]})
        return self

    def warn(self, msg: str) -> "Result":
        self.warnings.append(msg)
        return self

    def get(self, name: str) -> Value:
        for v in self.values:
            if v.name == name:
                return v
        raise KeyError(name)

    def to_dict(self) -> dict:
        return {
            "steps": [s.__dict__ for s in self.steps],
            "values": [{**v.__dict__, "display": v.display()} for v in self.values],
            "tables": self.tables,
            "warnings": self.warnings,
            "selected": self.selected,
        }


def _cell(c: Any) -> str:
    if isinstance(c, float):
        return fmt(c)
    return str(c)


def L(x: float, sig: int = 4) -> str:
    """Short alias used in solvers for LaTeX-formatted numbers."""
    return fmt_latex(x, sig)
