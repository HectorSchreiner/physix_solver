"""General equation-system solver (symbolic or numeric) on top of SymPy.

Equations are strings like ``"x = x0 + v0*t + a*t^2/2"``. Knowns are given as
strings with optional units (converted to SI). Unknowns not given are solved
for; any symbol that is neither known nor unknown stays symbolic.
"""

from __future__ import annotations

import sympy as sp

from .mc_match import TRANSFORMS, _symbols_in
from .result import Result, L
from .units import CONSTANTS, parse_quantity

from sympy.parsing.sympy_parser import parse_expr


def parse_equation(text: str, syms: dict[str, sp.Symbol]) -> sp.Eq:
    loc = {**syms, "ln": sp.log, "pi": sp.pi}
    if "=" in text:
        lhs, rhs = text.split("=", 1)
        return sp.Eq(parse_expr(lhs, local_dict=loc, transformations=TRANSFORMS),
                     parse_expr(rhs, local_dict=loc, transformations=TRANSFORMS))
    return sp.Eq(parse_expr(text, local_dict=loc, transformations=TRANSFORMS), 0)


def symbols_of(equations: list[str]) -> list[str]:
    names: set[str] = set()
    for e in equations:
        names |= set(_symbols_in(e))
    return sorted(names)


def solve_system(equations: list[str], knowns: dict[str, str], unknowns: list[str],
                 use_constants: bool = True, real_only: bool = True, positive_only: bool = False) -> Result:
    res = Result()
    all_names = symbols_of(equations)
    # positive_only also makes SymPy assume positive symbols, which gives much
    # cleaner symbolic answers (sqrt(x^2) = x) and drops negative roots.
    syms = {n: sp.Symbol(n, positive=True) if positive_only else sp.Symbol(n, real=True) for n in all_names}
    eqs = [parse_equation(e, syms) for e in equations]
    res.step("Equations", r" \\ ".join(sp.latex(e) for e in eqs))

    subs: dict[sp.Symbol, float] = {}
    for name, raw in knowns.items():
        if name in syms and str(raw).strip() != "":
            subs[syms[name]] = parse_quantity(raw)
    if use_constants:
        for cname, (cval, _u, _d) in CONSTANTS.items():
            if cname in syms and syms[cname] not in subs and cname not in unknowns:
                subs[syms[cname]] = cval
    if subs:
        res.step("Known values (SI)", r",\; ".join(f"{sp.latex(s)} = {L(v)}" for s, v in subs.items()))

    unk = [syms[u] for u in unknowns if u in syms]
    if not unk:
        raise ValueError("choose at least one unknown")
    if len(unk) > len(eqs):
        res.warn(f"{len(unk)} unknowns but only {len(eqs)} equations: solution may be under-determined")

    symbolic = sp.solve(eqs, unk, dict=True)
    if symbolic:
        for i, sol in enumerate(symbolic):
            res.step(f"Symbolic solution {i + 1}" if len(symbolic) > 1 else "Symbolic solution",
                     r",\quad ".join(f"{sp.latex(k)} = {sp.latex(sp.simplify(v))}" for k, v in sol.items()))
    numeric_eqs = [e.subs(subs) for e in eqs]

    solutions: list[dict] = []
    if symbolic:
        for sol in symbolic:
            solutions.append({k: sp.simplify(v.subs(subs)) for k, v in sol.items()})
    else:
        solutions = sp.solve(numeric_eqs, unk, dict=True)
        if not solutions and len(unk) == len(numeric_eqs):
            try:
                guess = [1.0] * len(unk)
                sol = sp.nsolve([e.lhs - e.rhs for e in numeric_eqs], unk, guess)
                solutions = [{u: sol[i] for i, u in enumerate(unk)}]
                res.step("No closed form found; solved numerically (Newton) from initial guess 1.")
            except Exception as exc:  # noqa: BLE001
                res.warn(f"numeric solve failed: {exc}")

    kept = []
    for sol in solutions:
        ok = True
        for k, v in sol.items():
            if v.free_symbols:
                continue
            c = complex(v.evalf())
            if real_only and abs(c.imag) > 1e-9 * max(1, abs(c.real)):
                ok = False
            if positive_only and c.real < 0:
                ok = False
        if ok:
            kept.append(sol)
    if not kept and solutions:
        res.warn("all solutions were complex/negative and were filtered out")

    for u in unk:
        vals = [sol[u] for sol in kept if u in sol]
        if not vals:
            continue
        if all(not v.free_symbols for v in vals):
            nums = sorted({round(float(sp.re(v.evalf())), 12) for v in vals})
            if len(nums) == 1:
                res.value(u.name, u.name, nums[0], latex=sp.latex(u))
            else:
                res.value(u.name, u.name, nums, latex=sp.latex(u))
            res.step(f"Result for {u.name}", sp.latex(u) + " = " + r",\; ".join(L(n) for n in nums))
        else:
            for v in vals:
                res.value(u.name, u.name, sp.simplify(v))
    return res
