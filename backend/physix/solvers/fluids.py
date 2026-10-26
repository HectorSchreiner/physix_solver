"""Fluids."""

from __future__ import annotations

import math

import sympy as sp

from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import G_ACCEL


@solver(
    "fluids.tank_equilibrium", "fluids", "Tank with inflow and a hole: equilibrium level",
    [
        Input("Q", "Inflow rate", "m^3/s", 3.2e-4),
        Input("r_hole", "Hole radius", "m", 0.005),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="Equilibrium when outflow A·√(2gh) equals the inflow Q ⇒ h = (Q/A)²/(2g).",
    refs=["2017-08/q5"],
)
def tank_equilibrium(Q, r_hole, g):
    r = Result()
    A = math.pi * r_hole ** 2
    v = Q / A
    h = v * v / (2 * g)
    r.step("Outflow speed needed", rf"v = Q/A = {L(v)}\,\mathrm{{m/s}}")
    r.step("Torricelli", rf"v = \sqrt{{2gh}} \Rightarrow h = \frac{{v^2}}{{2g}} = {L(h)}\,\mathrm{{m}}")
    r.value("h", "equilibrium height", h, "m")
    return r


@solver(
    "fluids.pipe_constriction", "fluids", "Pipe narrowing: continuity + Bernoulli (symbolic)",
    [Input("radius_ratio", "r_B / r_A", "", 0.75)],
    description="v_B = v_A (r_A/r_B)², p_B = p_A − ½ρ(v_B² − v_A²) for a horizontal pipe.",
    refs=["2019-05/q12"],
)
def pipe_constriction(radius_ratio):
    q = sp.nsimplify(radius_ratio)
    pA, rho, vA = sp.symbols("p_A rho v_A", positive=True)
    vB = vA / q ** 2
    pB = pA - sp.Rational(1, 2) * rho * (vB ** 2 - vA ** 2)
    r = Result()
    r.step("Continuity", rf"v_B = v_A\left(\frac{{r_A}}{{r_B}}\right)^2 = {sp.latex(vB)}")
    r.step("Bernoulli (same height)", rf"p_B = p_A - \tfrac12\rho(v_B^2 - v_A^2) = {sp.latex(sp.expand(pB))}")
    r.value("vB", "speed at B", vB)
    r.value("pB", "pressure at B", sp.expand(pB))
    return r
