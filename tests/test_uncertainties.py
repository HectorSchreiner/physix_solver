"""Tests for ± / +- uncertainty parsing and symbolic Gaussian error propagation."""

from __future__ import annotations

import math

import pytest

from physix import analyze, calc, topics
from physix.core.units import dimension_of, parse_quantity_with_uncertainty


@pytest.mark.parametrize(
    "raw,unit,exp_v,exp_u",
    [
        ("1,4 +- 0,001 s", "s", 1.4, 0.001),
        ("1,4 s +- 0,01 s", "s", 1.4, 0.01),
        ("1,4 s +- 0,01", "s", 1.4, 0.01),
        ("1,4 ± 0,001 s", "s", 1.4, 0.001),
        ("1,60 m +- 5 cm", "m", 1.60, 0.05),
        ("140 cm +- 1", "m", 1.40, 0.01),
        ("20,0 ± 0,5 °C", "K", 293.15, 0.5),
        ("1,4 s +- 2 %", "s", 1.4, 0.028),
        ("1,4 +- 0,02", "m", 1.4, 0.02),
        ("12 ± 1 m/s2", "m/s^2", 12.0, 1.0),
        ("(1,7 ± 0,1) · 10^3 kg", "kg", 1700.0, 100.0),
    ],
)
def test_parse_quantity_with_uncertainty(raw, unit, exp_v, exp_u):
    v, u = parse_quantity_with_uncertainty(raw, unit)
    assert v == pytest.approx(exp_v, rel=1e-6)
    assert u == pytest.approx(exp_u, rel=1e-6)


def test_dimension_of_with_uncertainty():
    dim1, has1 = dimension_of("1,4 +- 0,001 s")
    dim2, has2 = dimension_of("1,4 s +- 0,01")
    assert dim1 == "[time]" and has1
    assert dim2 == "[time]" and has2


def test_solve_propagates_uncertainties_exactly():
    # Ohm's law: U = R * I -> with R = 10.0 +- 0.2 ohm, I = 2.00 +- 0.05 A
    # U = 20.0 V, dU/dR = I = 2, dU/dI = R = 10 -> dU = sqrt((2*0.2)^2 + (10*0.05)^2) = sqrt(0.16 + 0.25) = sqrt(0.41)
    t = topics.topic("current")
    f = next(x for x in t["formulas"] if x["id"] == "ohms_law")
    res = calc.solve(f, "V", {"R": "10,0 +- 0,2 ohm", "I": "2,00 A +- 0,05"})
    assert res["value"] == pytest.approx(20.0)
    assert res["unc"] == pytest.approx(math.sqrt(0.41), rel=1e-6)
    assert res["unc_max"] == pytest.approx(0.9, rel=1e-6)
    assert "±" in res["display"]
    shares = sum(c["share_pct"] for c in res["contributions"])
    assert shares == pytest.approx(100.0, abs=0.2)


def test_explore_chains_uncertainties():
    t = topics.topic("heat")
    res = calc.explore(
        t,
        {
            "V": "1,00 +- 0,02 L",
            "rho": "1000 kg/m^3",
            "c": "4186 J/(kg*K)",
            "T_start": "20,0 ± 0,5 °C",
            "T_end": "80,0 ± 0,5 °C",
        },
    )
    by_q = {d["q"]: d for d in res["derived"]}
    assert "m" in by_q and "±" in by_q["m"]["display"]
    assert "Q" in by_q and "±" in by_q["Q"]["display"]
    assert by_q["Q"].get("contributions")


def test_analyze_preserves_uncertainty_in_extracted_rows():
    txt = "En sten slippes fra højden h = 1.60 ± 0.05 m og falder i tiden t = 0.57 +- 0.01 s."
    res = analyze.analyze_text(txt, topic_ids=["kinematics"])
    vals = {r["q"]: r["value"] for r in res["rows"]}
    assert any("±" in v for v in vals.values())
