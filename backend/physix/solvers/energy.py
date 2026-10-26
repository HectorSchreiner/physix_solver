"""Work, energy and power."""

from __future__ import annotations

import math

from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import G_ACCEL


@solver(
    "energy.power_drag", "energy", "Constant power against air drag",
    [
        Input("P", "Power", "W", 300.0),
        Input("k", "Drag constant k = ½CρA", "kg/m", 0.15),
        Input("d", "Distance (optional)", "m", optional=True),
        Input("F_other", "Other constant resistance (rolling, etc.)", "N", 0.0),
    ],
    description="At constant speed P = F·v = (k v² + F_other) v. Solves for v and the travel time.",
    refs=["2026-06/q9"],
)
def power_drag(P, k, d, F_other):
    import numpy as np

    r = Result()
    roots = np.roots([k, 0, F_other, -P])
    v = max(float(x.real) for x in roots if abs(x.imag) < 1e-9 and x.real > 0)
    r.step("Constant speed: driving force equals drag", rf"P = (k v^2 + F_0)\,v \Rightarrow v = {L(v)}\,\mathrm{{m/s}}")
    r.value("v", "speed", v, "m/s")
    if d is not None:
        t = d / v
        r.step("Travel time", rf"t = d/v = {L(t)}\,\mathrm{{s}} = {L(t / 60)}\,\mathrm{{min}}")
        r.value("t", "time", t, "s")
        r.value("t_min", "time in minutes", t / 60, "min")
    return r


@solver(
    "energy.work_ratio_same_distance", "energy", "Work ratio for same distance in k times the time",
    [Input("k", "Time factor (new time = k · old time)", "", 3)],
    description="From rest with constant force: d = ½(F/m)t² ⇒ F ∝ 1/t², and W = F d ∝ 1/t².",
    refs=["2025-06/q14"],
)
def work_ratio_same_distance(k):
    import sympy as sp

    W1 = sp.Symbol("W1", positive=True)
    kk = sp.nsimplify(k)
    W2 = W1 / kk ** 2
    r = Result()
    r.step("Constant force from rest", r"d = \tfrac12\frac{F}{m}t^2 \Rightarrow F = \frac{2md}{t^2},\quad W = Fd = \frac{2md^2}{t^2}")
    r.step("Ratio", rf"\frac{{W_2}}{{W_1}} = \left(\frac{{t}}{{{sp.latex(kk)}t}}\right)^2 \Rightarrow W_2 = {sp.latex(W2)}")
    r.value("W2", "work W2", W2)
    return r


@solver(
    "energy.spring_launch", "energy", "Spring energy ↔ speed ↔ height",
    [
        Input("k", "Spring constant", "N/m", 200.0),
        Input("x", "Compression", "m", 0.1),
        Input("m", "Mass", "kg", 0.5),
        Input("h", "Height gained after launch", "m", 0.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="½kx² = ½mv² + mgh (no friction).",
)
def spring_launch(k, x, m, h, g):
    r = Result()
    E = 0.5 * k * x * x
    r.step("Spring energy", rf"E = \tfrac12 k x^2 = {L(E)}\,\mathrm{{J}}")
    K = E - m * g * h
    if K < 0:
        r.warn("Not enough energy to reach that height.")
        K = 0
    v = math.sqrt(2 * K / m)
    r.step("Speed", rf"v = \sqrt{{2(E - mgh)/m}} = {L(v)}\,\mathrm{{m/s}}")
    r.value("E", "spring energy", E, "J")
    r.value("v", "speed", v, "m/s")
    r.value("h_max", "max height (all energy to PE)", E / (m * g), "m")
    return r


@solver(
    "energy.spring_shm_speed", "energy", "Speed of a mass between springs (symbolic)",
    [Input("springs", "Spring arrangement", "", "both sides (parallel)", kind="choice",
           choices=["both sides (parallel)", "single", "series"])],
    description="Energy: ½k_eff A² = ½k_eff x² + ½mv² ⇒ v = √(k_eff/m · (A² − x²)). Springs on both sides act in parallel.",
    refs=["2019-05/q10"],
)
def spring_shm_speed(springs):
    import sympy as sp

    k1, k2, m, A, x = sp.symbols("k1 k2 m A x", positive=True)
    keff = {"both sides (parallel)": k1 + k2, "single": k1, "series": k1 * k2 / (k1 + k2)}[springs]
    v = sp.sqrt(keff / m * (A ** 2 - x ** 2))
    r = Result()
    r.step("Effective spring constant", rf"k_{{eff}} = {sp.latex(keff)}")
    r.step("Energy conservation", rf"\tfrac12 k_{{eff}}A^2 = \tfrac12 k_{{eff}}x^2 + \tfrac12 m v^2 \Rightarrow v = {sp.latex(v)}")
    r.value("v", "speed", v)
    return r
