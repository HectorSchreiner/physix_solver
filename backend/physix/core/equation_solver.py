"""General SymPy equation-system solver (symbolic or numeric)."""

from __future__ import annotations

from .result import Result


def symbols_of(equations: list[str]) -> list[str]:
    """All symbol names used in the equations."""
    raise NotImplementedError


def solve_system(equations: list[str], knowns: dict[str, str], unknowns: list[str],
                 use_constants: bool = True, real_only: bool = True, positive_only: bool = False) -> Result:
    raise NotImplementedError
