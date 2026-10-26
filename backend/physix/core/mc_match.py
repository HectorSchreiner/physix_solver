"""Match solver results against multiple-choice options.

Options are short strings such as ``"t = 24 s"``, ``"9.58 ± 0.31 m/s^2"`` or
``"v0 = L*sqrt(g/(2*h))"``. Numeric options are compared by relative error
(after unit conversion), symbolic options by deterministic numeric
substitution followed by ``sympy.simplify`` as a tie-breaker.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass

import sympy as sp
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)

from .result import Result, Value
from .units import dimensionality, parse_quantity, to_si

TRANSFORMS = standard_transformations + (implicit_multiplication_application, convert_xor)
# Fixed, "unrelated" positive test values for symbolic comparison (deterministic).
_PROBE = [1.37, 2.71, 0.83, 3.19, 1.91, 0.57, 2.23, 1.13, 4.07, 0.69, 1.53, 2.97]


@dataclass
class OptionScore:
    letter: str
    text: str
    error: float | None  # relative error (numeric) or 0/1 (symbolic); None = not comparable
    target: str = ""


def _rhs(text: str) -> str:
    # "t = 24 s" -> "24 s"; keep inequalities as-is.
    if re.search(r"[<>]", text):
        return text
    return re.split(r"=|≅|≈", text)[-1].strip()


def parse_numeric_option(text: str) -> tuple[float, float | None, str] | None:
    """Return (SI value, SI uncertainty or None, SI unit) or None if not numeric."""
    s = _rhs(text).replace("≅", "").replace("≈", "").replace("~", "").strip()
    unc = None
    m = re.match(r"^\s*([-+]?[\d.]+(?:e[-+]?\d+)?)\s*(?:±|\+/-|\+-)\s*([\d.]+(?:e[-+]?\d+)?)\s*(.*)$", s)
    try:
        if m:
            unit = m.group(3).strip()
            val, si_unit = to_si(f"{m.group(1)} {unit}".strip())
            unc_si = abs(to_si(f"{m.group(2)} {unit}".strip())[0]) if unit else float(m.group(2))
            if unit and ("degC" in unit or "°C" in unit):  # uncertainty is a temperature difference
                unc_si = float(m.group(2))
            return val, unc_si, si_unit
        if not re.match(r"^\s*[-+]?\.?\d", s):
            return None
        val, si_unit = to_si(s)
        return val, unc, si_unit
    except Exception:
        return None


def _symbols_in(text: str) -> dict[str, sp.Symbol]:
    names = set(re.findall(r"[A-Za-z_][A-Za-z_0-9]*", text))
    reserved = {"sqrt", "sin", "cos", "tan", "pi", "exp", "log", "ln", "asin", "acos", "atan", "E", "I"}
    return {n: sp.Symbol(n, positive=True) for n in names - reserved}


def parse_symbolic(text: str, extra: dict[str, sp.Symbol] | None = None) -> sp.Expr:
    loc = {**_symbols_in(text), **(extra or {}), "ln": sp.log, "pi": sp.pi}
    return parse_expr(text, local_dict=loc, transformations=TRANSFORMS)


def symbolic_equal(a: sp.Expr, b: sp.Expr) -> bool:
    syms = sorted(a.free_symbols | b.free_symbols, key=lambda s: s.name)
    for k in range(3):
        subs = {s: _PROBE[(i + 5 * k) % len(_PROBE)] for i, s in enumerate(syms)}
        try:
            va, vb = complex(a.evalf(subs=subs)), complex(b.evalf(subs=subs))
        except (TypeError, ValueError):
            break
        if not math.isclose(abs(va - vb), 0, abs_tol=1e-9 * max(1.0, abs(va), abs(vb))):
            return False
    else:
        return True
    return sp.simplify(a - b) == 0


_REL = re.compile(r"(<=|>=|==|!=|<|>|=)")


def evaluate_statement(expr: str, values: dict[str, float], rel_tol: float = 0.01) -> bool | None:
    """Evaluate e.g. ``"I_A > I_B"``, ``"I_A = I_C"`` or ``"W = 212 and Q = 755"``.

    Equality uses a relative tolerance (exam numbers are rounded); strict
    inequalities require a difference larger than that tolerance.
    Returns None if not evaluable.
    """
    if " and " in expr:
        parts_ok = [evaluate_statement(p, values, rel_tol) for p in expr.split(" and ")]
        return None if None in parts_ok else all(parts_ok)
    parts = _REL.split(expr)
    if len(parts) != 3:
        return None
    lhs, op, rhs = (p.strip() for p in parts)
    syms = {n: sp.Symbol(n) for n in values}
    try:
        a = float(parse_symbolic(lhs, syms).subs({syms[k]: v for k, v in values.items()}))
        b = float(parse_symbolic(rhs, syms).subs({syms[k]: v for k, v in values.items()}))
    except (TypeError, ValueError, SyntaxError):
        return None
    eq = math.isclose(a, b, rel_tol=rel_tol, abs_tol=1e-12)
    return {"<": a < b and not eq, ">": a > b and not eq, "<=": a < b or eq, ">=": a > b or eq,
            "=": eq, "==": eq, "!=": not eq}[op]


def match_statements(result: Result, statements: dict[str, str], rel_tol: float = 0.01) -> dict:
    values = {v.name: v.value for v in result.values if v.kind == "number"}
    scores, selected = [], []
    for letter, expr in statements.items():
        ok = evaluate_statement(expr, values, rel_tol)
        scores.append(OptionScore(letter, expr, None if ok is None else (0.0 if ok else 1.0), "statement").__dict__)
        if ok:
            selected.append(letter)
    return {"selected": sorted(selected), "scores": scores, "method": "statements"}


def match_options(result: Result, options: dict[str, str], targets: list[str] | None = None,
                  rel_tol: float = 0.03, multi: bool = False) -> dict:
    """Score every option against the result.

    Returns ``{"selected": [...], "scores": [...]}``. For each target value
    the closest comparable option within ``rel_tol`` is selected; list values
    select one option per element (multi-answer questions).
    """
    if result.selected is not None:
        return {"selected": sorted(result.selected), "scores": [], "method": "solver"}

    values = [v for v in result.values if not targets or v.name in targets]
    scores: list[OptionScore] = []
    selected: set[str] = set()

    # (name, raw value, uncertainty, unit)
    numeric_targets: list[tuple[str, float, float | None, str]] = []
    symbolic_targets: list[tuple[str, sp.Expr]] = []
    for v in values:
        if v.kind == "number":
            numeric_targets.append((v.name, v.value, v.uncertainty, v.unit))
        elif v.kind == "list":
            numeric_targets += [(f"{v.name}[{i}]", x, None, v.unit) for i, x in enumerate(v.value)]
        elif v.kind == "expr":
            symbolic_targets.append((v.name, parse_symbolic(v.value)))

    parsed = {k: parse_numeric_option(t) for k, t in options.items()}

    for name, x_raw, unc_raw, tunit in numeric_targets:
        best: tuple[float, str] | None = None
        si = _target_si(x_raw, unc_raw, tunit)
        for letter, p in parsed.items():
            if p is None:
                continue
            val, ounc, ounit = p
            if ounit and si:
                if dimensionality(ounit) != si[3]:
                    continue  # incompatible units (e.g. option in grams, target in m/s^2)
                x, unc = si[0], si[1]
            else:
                x, unc = x_raw, unc_raw  # unitless option: compare in the target's own unit
            denom = max(abs(x), 1e-300)
            err = abs(val - x) / denom
            if unc is not None and ounc is not None:
                err = max(err, abs(ounc - unc) / max(abs(unc), 1e-300) / 3)
            scores.append(OptionScore(letter, options[letter], err, name))
            if best is None or err < best[0]:
                best = (err, letter)
        if best and best[0] <= rel_tol:
            selected.add(best[1])

    for name, expr in symbolic_targets:
        for letter, text in options.items():
            try:
                oexpr = parse_symbolic(_rhs(text))
            except Exception:
                continue
            ok = symbolic_equal(expr, oexpr)
            scores.append(OptionScore(letter, text, 0.0 if ok else 1.0, name))
            if ok:
                selected.add(letter)

    if not multi and len(selected) > 1:
        # keep the single closest option
        best_letter = min((s for s in scores if s.letter in selected and s.error is not None),
                          key=lambda s: s.error).letter
        selected = {best_letter}

    return {
        "selected": sorted(selected),
        "scores": [s.__dict__ for s in sorted(scores, key=lambda s: (s.target, s.error if s.error is not None else 9))],
        "method": "match",
    }


def _target_si(x: float, unc: float | None, unit: str) -> tuple[float, float | None, str, str] | None:
    """Convert a target value to SI; returns (value, unc, si_unit, dimensionality) or None if unitless."""
    if not unit or unit in ("%",):
        return None
    try:
        val, si_unit = to_si(f"{x} {unit}")
        unc_si = None
        if unc is not None:
            unc_si = abs(to_si(f"{unc} {unit}")[0]) if "degC" not in unit else unc
        return val, unc_si, si_unit, dimensionality(si_unit)
    except Exception:  # noqa: BLE001
        return None


def value_of(result: Result, name: str) -> Value:
    return result.get(name)


__all__ = ["match_options", "parse_numeric_option", "parse_symbolic", "symbolic_equal", "parse_quantity"]
