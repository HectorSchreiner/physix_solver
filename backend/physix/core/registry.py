"""Solver registry.

A solver is a plain function decorated with :func:`solver`. It receives its
inputs already converted to the declared SI units and returns a
:class:`~physix.core.result.Result`.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable

from .result import Result


@dataclass
class Input:
    name: str
    label: str
    unit: str = ""
    default: Any = None
    # number | text | expr | choice | list | table | bool
    kind: str = "number"
    choices: list[str] | None = None
    columns: list[dict] | None = None  # for kind="table": [{name, label, kind, choices?, unit?}]
    help: str = ""
    optional: bool = False


@dataclass
class SolverSpec:
    id: str
    category: str
    title: str
    description: str
    inputs: list[Input]
    func: Callable[..., Result]
    refs: list[str] = field(default_factory=list)  # exam question refs like "2026-06/q2"

    def schema(self) -> dict:
        raise NotImplementedError


SOLVERS: dict[str, SolverSpec] = {}


def solver(id: str, category: str, title: str, inputs: list[Input],
           description: str = "", refs: list[str] | None = None):
    """Decorator that registers a solver function in :data:`SOLVERS`."""
    raise NotImplementedError


def run(solver_id: str, params: dict[str, Any]) -> Result:
    """Convert raw form params to SI per the solver's inputs and call it."""
    raise NotImplementedError


def load_all() -> None:
    """Import every solver module so their decorators register."""
    import importlib
    import pkgutil

    from .. import solvers

    for mod in pkgutil.walk_packages(solvers.__path__, solvers.__name__ + "."):
        importlib.import_module(mod.name)
