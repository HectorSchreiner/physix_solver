import math

import pytest

from physix.core.equation_solver import solve_system
from physix.core.mc_match import evaluate_statement, match_options, parse_numeric_option, symbolic_equal, parse_symbolic
from physix.core.registry import SOLVERS, load_all, run
from physix.core.units import parse_quantity

load_all()


@pytest.mark.parametrize("text,unit,expected", [
    ("6.00 m/s", "m/s", 6.0),
    ("36 km/h", "m/s", 10.0),
    ("2.5 L", "m^3", 0.0025),
    ("120 °C", "K", 393.15),
    ("1 atm", "Pa", 101325),
    ("5 cm^2", "m^2", 5e-4),
    ("1.07*10^24", "kg", 1.07e24),
    (3, "m", 3.0),
])
def test_parse_quantity(text, unit, expected):
    assert math.isclose(parse_quantity(text, unit), expected, rel_tol=1e-9)


def test_numeric_option_with_uncertainty():
    val, unc, unit = parse_numeric_option("g = 9.58 ± 0.31 m/s^2")
    assert (val, unc) == pytest.approx((9.58, 0.31))
    assert unit == "m / s ** 2"


def test_symbolic_equal():
    assert symbolic_equal(parse_symbolic("sqrt(g*L^2/(2*h))"), parse_symbolic("L*sqrt(g/(2*h))"))
    assert not symbolic_equal(parse_symbolic("L*sqrt(g/h)"), parse_symbolic("L*sqrt(g/(2*h))"))


def test_statements():
    vals = {"a": 1.0, "b": 2.0}
    assert evaluate_statement("a < b", vals)
    assert evaluate_statement("a + b = 3.01 and b > a", vals, rel_tol=0.01)
    assert not evaluate_statement("a = b", vals)


def test_equation_solver_numeric_roots():
    r = solve_system(["x = x0 + v0*t + a*t^2/2"], {"x": "0", "x0": "0", "v0": "20", "a": "-9.82"}, ["t"])
    assert r.get("t").value == pytest.approx([0.0, 4.0733], abs=1e-3)


def test_unit_mismatch_is_ignored():
    r = run("dynamics.atwood", {"m1": 4, "m2": 3})
    # "1/7 g" parses as grams in pint; it must not be compared with an acceleration
    m = match_options(r, {"A": "1/7 g"}, ["a"])
    assert m["selected"] == []


@pytest.mark.parametrize("sid", sorted(SOLVERS))
def test_every_solver_runs_with_defaults(sid):
    r = run(sid, {})
    assert r.steps or r.tables
