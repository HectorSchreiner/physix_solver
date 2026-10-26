"""Solver registry.

A solver is a plain function decorated with :func:`solver`. It receives its
inputs already converted to the declared SI units and returns a
:class:`~physix.core.result.Result`.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Callable

from .result import Result
from .units import parse_quantity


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
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "description": self.description,
            "inputs": [asdict(i) for i in self.inputs],
            "refs": self.refs,
        }


SOLVERS: dict[str, SolverSpec] = {}


def solver(id: str, category: str, title: str, inputs: list[Input],
           description: str = "", refs: list[str] | None = None):
    def deco(func: Callable[..., Result]):
        if id in SOLVERS:
            raise ValueError(f"duplicate solver id {id}")
        SOLVERS[id] = SolverSpec(id, category, title, description.strip(), inputs, func, refs or [])
        return func
    return deco


_MISSING = object()


def _convert(inp: Input, raw: Any) -> Any:
    """Convert a raw form value. A missing key uses the default; an explicitly
    empty value means "not given" for optional inputs."""
    if raw is _MISSING:
        raw = inp.default
    if raw is None or (isinstance(raw, str) and raw.strip() == "") or raw == []:
        if inp.optional:
            return None
        if inp.default is None:
            raise ValueError(f"missing input '{inp.label}'")
        raw = inp.default
    if inp.kind == "number":
        return parse_quantity(raw, inp.unit)
    if inp.kind == "list":
        if isinstance(raw, (list, tuple)):
            return [parse_quantity(v, inp.unit) for v in raw]
        parts = [p for p in str(raw).replace(";", ",").replace("[", "").replace("]", "").split(",") if p.strip()]
        if len(parts) == 1:
            parts = str(raw).split()
        return [parse_quantity(p, inp.unit) for p in parts]
    if inp.kind == "bool":
        return raw if isinstance(raw, bool) else str(raw).lower() in ("1", "true", "yes", "on")
    if inp.kind == "choice":
        if inp.choices and raw not in inp.choices:
            raise ValueError(f"'{raw}' is not a valid choice for {inp.label}")
        return raw
    if inp.kind == "table":
        rows = []
        for row in raw:
            conv = {}
            for col in inp.columns or []:
                v = row.get(col["name"])
                if col.get("kind", "number") == "number":
                    conv[col["name"]] = None if v in (None, "") else parse_quantity(v, col.get("unit", ""))
                else:
                    conv[col["name"]] = v
            rows.append(conv)
        return rows
    return raw  # text / expr


def run(solver_id: str, params: dict[str, Any]) -> Result:
    spec = SOLVERS[solver_id]
    kwargs = {}
    for i in spec.inputs:
        try:
            kwargs[i.name] = _convert(i, params.get(i.name, _MISSING))
        except ValueError:
            raise
        except Exception as exc:  # pint/parse errors -> readable message for the form
            raw = params.get(i.name)
            raise ValueError(f"could not read '{raw}' for '{i.label}'"
                             + (f" (expected a number, optionally with a unit like {i.unit})" if i.unit else "")) from exc
    return spec.func(**kwargs)


def load_all() -> None:
    """Import every solver module so their decorators register."""
    import importlib
    import pkgutil

    from .. import solvers

    for mod in pkgutil.walk_packages(solvers.__path__, solvers.__name__ + "."):
        importlib.import_module(mod.name)
