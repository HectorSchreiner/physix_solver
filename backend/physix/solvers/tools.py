"""Cross-cutting tools exposed as solvers so exam questions can link to them."""

from __future__ import annotations

from ..core.equation_solver import solve_system
from ..core.registry import Input, solver


@solver(
    "tools.equation_system", "tools", "Equation system (symbolic or numeric)",
    [
        Input("equations", "Equations (one per line)", "", "L = v0*t\nh = g*t^2/2", kind="text"),
        Input("knowns", "Known values, e.g. v0 = 20 m/s, h = 1.8 (comma separated)", "", "", kind="text"),
        Input("unknowns", "Unknowns (comma separated)", "", "v0, t", kind="text"),
        Input("positive", "Assume all symbols positive", "", True, kind="bool"),
        Input("constants", "Fill in g, G, R, … automatically when numeric", "", False, kind="bool"),
    ],
    description="Type the physics as equations; SymPy solves for the unknowns. Leave symbols out of 'knowns' to keep them symbolic.",
)
def equation_system(equations, knowns, unknowns, positive, constants):
    eqs = [e.strip() for e in str(equations).replace(";", "\n").splitlines() if e.strip()]
    kn = {}
    for part in str(knowns).split(","):
        if "=" in part:
            k, v = part.split("=", 1)
            kn[k.strip()] = v.strip()
    unk = [u.strip() for u in str(unknowns).split(",") if u.strip()]
    return solve_system(eqs, kn, unk, use_constants=constants, positive_only=positive)
