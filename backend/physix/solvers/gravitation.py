"""Gravitation."""

from __future__ import annotations

import math

from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import G_GRAV


@solver(
    "gravitation.planet_from_drop", "gravitation", "Planet radius from a drop experiment",
    [
        Input("M", "Planet mass", "kg", 1.07e24),
        Input("h", "Drop height", "m", 1.80),
        Input("t", "Fall time", "s", 0.87),
    ],
    description="g = 2h/t² from free fall, then g = GM/R² ⇒ R = √(GM/g).",
    refs=["2017-05/q3"],
)
def planet_from_drop(M, h, t):
    r = Result()
    g = 2 * h / t ** 2
    R = math.sqrt(G_GRAV * M / g)
    r.step("Surface gravity from free fall", rf"g = \frac{{2h}}{{t^2}} = {L(g)}\,\mathrm{{m/s^2}}")
    r.step("Radius", rf"R = \sqrt{{\frac{{GM}}{{g}}}} = {L(R)}\,\mathrm{{m}}")
    r.value("g", "surface gravity", g, "m/s^2")
    r.value("R", "planet radius", R, "m")
    return r


@solver(
    "gravitation.circular_orbit", "gravitation", "Circular orbit",
    [
        Input("M", "Central mass", "kg", 5.97e24),
        Input("r", "Orbit radius (from centre; leave empty to solve from T)", "m", "6771 km", optional=True),
        Input("T", "Period (leave empty to solve from r)", "s", optional=True),
    ],
    description="GMm/r² = mv²/r ⇒ v = √(GM/r), T² = 4π²r³/(GM).",
)
def circular_orbit(M, r=None, T=None):
    res = Result()
    if r is None and T is None:
        raise ValueError("give r or T")
    if r is None:
        r = (G_GRAV * M * T ** 2 / (4 * math.pi ** 2)) ** (1 / 3)
        res.step("Kepler's 3rd law", rf"r = \left(\frac{{GMT^2}}{{4\pi^2}}\right)^{{1/3}} = {L(r)}\,\mathrm{{m}}")
    v = math.sqrt(G_GRAV * M / r)
    T = 2 * math.pi * r / v
    res.step("Orbital speed and period", rf"v = \sqrt{{GM/r}} = {L(v)}\,\mathrm{{m/s}},\; T = {L(T)}\,\mathrm{{s}}")
    res.value("r", "orbit radius", r, "m")
    res.value("v", "orbital speed", v, "m/s")
    res.value("T", "period", T, "s")
    res.value("v_esc", "escape speed at r", math.sqrt(2 * G_GRAV * M / r), "m/s")
    return res
