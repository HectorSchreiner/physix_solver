"""Oscillations."""

from __future__ import annotations

import math

import sympy as sp

from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import G_ACCEL


@solver(
    "oscillations.physical_pendulum", "oscillations", "Physical pendulum period",
    [
        Input("I", "Moment of inertia about the pivot", "kg*m^2", 17 / 12),
        Input("m", "Total mass", "kg", 2.0),
        Input("d", "Pivot–centre-of-mass distance", "m", 0.75),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="T = 2π√(I/(m g d)). Simple pendulum is the special case I = m l², d = l.",
    refs=["2017-05/q9"],
)
def physical_pendulum(I, m, d, g):
    r = Result()
    T = 2 * math.pi * math.sqrt(I / (m * g * d))
    r.step("Period", rf"T = 2\pi\sqrt{{\frac{{I}}{{mgd}}}} = {L(T)}\,\mathrm{{s}}")
    q = sp.nsimplify(I / (m * d), tolerance=1e-9, rational=True)
    r.step("Equivalent simple-pendulum length", rf"l_{{eq}} = \frac{{I}}{{md}} = {sp.latex(q)}")
    r.value("T", "period", T, "s")
    r.value("l_eq", "equivalent length I/(md)", I / (m * d), "m")
    Ls, gs = sp.symbols("L g", positive=True)
    r.value("T_sym", "period with m = L = 1 scaling", 2 * sp.pi * sp.sqrt(q * Ls / gs))
    return r


@solver(
    "oscillations.l_shape_pendulum", "oscillations", "T/L-shaped two-rod pendulum (symbolic)",
    [Input("attach", "Horizontal rod attached at", "", "its centre (T-shape)", kind="choice",
           choices=["its centre (T-shape)", "its end (L-shape)"])],
    description="Vertical rod (m, L) hanging from its end A, plus a horizontal rod (m, L) attached at the bottom.",
    refs=["2017-05/q8", "2017-05/q9"],
)
def l_shape_pendulum(attach):
    m, Ls, g = sp.symbols("m L g", positive=True)
    off = 0 if attach.startswith("its centre") else Ls / 2  # horizontal offset of the horizontal rod's centre
    I_v = m * Ls ** 2 / 3
    I_h = m * Ls ** 2 / 12 + m * (Ls ** 2 + off ** 2)
    I = sp.simplify(I_v + I_h)
    # CM: vertical rod at (0, -L/2), horizontal rod at (off, -L)
    xc, yc = off / 2, (-Ls / 2 - Ls) / 2
    d = sp.sqrt(xc ** 2 + yc ** 2)
    T = 2 * sp.pi * sp.sqrt(I / (2 * m * g * d))
    r = Result()
    r.step("Vertical rod about its end", rf"I_1 = \tfrac13 mL^2")
    r.step("Horizontal rod via the parallel-axis theorem", rf"I_2 = \tfrac1{{12}}mL^2 + m\,d_2^2 = {sp.latex(sp.simplify(I_h))}")
    r.step("Total", rf"I = {sp.latex(I)}")
    r.step("Centre of mass distance from pivot", rf"d = \sqrt{{x_c^2 + y_c^2}} = {sp.latex(sp.simplify(d))}")
    r.step("Period", rf"T = 2\pi\sqrt{{\frac{{I}}{{2mgd}}}} = {sp.latex(sp.simplify(T))}")
    r.value("I", "moment of inertia about A", I)
    r.value("T", "period", sp.simplify(T))
    return r


@solver(
    "oscillations.spring_mass", "oscillations", "Mass–spring oscillator",
    [
        Input("m", "Mass", "kg", 1.0),
        Input("k1", "Spring constant 1", "N/m", 100.0),
        Input("k2", "Spring constant 2 (0 if only one)", "N/m", 0.0),
        Input("arrangement", "Arrangement of two springs", "", "parallel / both sides", kind="choice",
              choices=["parallel / both sides", "series"]),
        Input("A", "Amplitude", "m", 0.1),
        Input("x", "Displacement for speed", "m", 0.0),
    ],
    description="ω = √(k_eff/m). Springs on both sides of a mass act in parallel (k₁ + k₂).",
)
def spring_mass(m, k1, k2, arrangement, A, x):
    r = Result()
    if k2 == 0:
        k = k1
    elif arrangement == "series":
        k = k1 * k2 / (k1 + k2)
    else:
        k = k1 + k2
    w = math.sqrt(k / m)
    v = w * math.sqrt(max(A * A - x * x, 0))
    r.step("Effective spring constant", rf"k_{{eff}} = {L(k)}\,\mathrm{{N/m}},\quad \omega = \sqrt{{k/m}} = {L(w)}\,\mathrm{{rad/s}}")
    r.step("Speed at x", rf"v = \omega\sqrt{{A^2 - x^2}} = {L(v)}\,\mathrm{{m/s}}")
    r.value("omega", "angular frequency", w, "rad/s")
    r.value("T", "period", 2 * math.pi / w, "s")
    r.value("f", "frequency", w / (2 * math.pi), "Hz")
    r.value("v", "speed at x", v, "m/s")
    r.value("E", "total energy", 0.5 * k * A * A, "J")
    return r
