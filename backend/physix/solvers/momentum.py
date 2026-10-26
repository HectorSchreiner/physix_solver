"""Momentum, collisions, explosions, rockets."""

from __future__ import annotations

import math

from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import G_ACCEL


@solver(
    "momentum.collision_1d", "momentum", "1D collision of two bodies",
    [
        Input("m1", "Mass 1", "kg", 2.0),
        Input("m2", "Mass 2", "kg", 1.5),
        Input("v1", "Velocity 1 before (right positive)", "m/s", 3.0),
        Input("v2", "Velocity 2 before", "m/s", -1.0),
        Input("kind", "Collision type", "", "given u1", kind="choice",
              choices=["elastic", "perfectly inelastic", "given u1", "restitution e"]),
        Input("u1", "Velocity 1 after (for 'given u1')", "m/s", 1.0, optional=True),
        Input("e", "Coefficient of restitution (for 'restitution e')", "", optional=True),
    ],
    description="Momentum is always conserved. Elastic also conserves kinetic energy; perfectly inelastic means the bodies stick.",
    refs=["2026-06/q10", "2017-05/q7", "2017-08/q8"],
)
def collision_1d(m1, m2, v1, v2, kind, u1=None, e=None):
    r = Result()
    p = m1 * v1 + m2 * v2
    r.step("Total momentum before", rf"p = m_1v_1 + m_2v_2 = {L(p)}\,\mathrm{{kg\,m/s}}")
    if kind == "elastic":
        e = 1.0
    if kind == "perfectly inelastic":
        e = 0.0
    if kind == "given u1":
        if u1 is None:
            raise ValueError("give u1")
        u2 = (p - m1 * u1) / m2
        r.step("Momentum conservation", rf"u_2 = \frac{{p - m_1u_1}}{{m_2}} = {L(u2)}\,\mathrm{{m/s}}")
    else:
        if e is None:
            raise ValueError("give e")
        # u2 - u1 = -e (v2 - v1)
        u1 = (p - m2 * e * (v1 - v2)) / (m1 + m2)
        u2 = u1 + e * (v1 - v2)
        r.step("Momentum + restitution", rf"u_2 - u_1 = e(v_1 - v_2),\; e = {L(e)} \Rightarrow u_1 = {L(u1)},\; u_2 = {L(u2)}\,\mathrm{{m/s}}")
    Ki = 0.5 * m1 * v1 ** 2 + 0.5 * m2 * v2 ** 2
    Kf = 0.5 * m1 * u1 ** 2 + 0.5 * m2 * u2 ** 2
    r.step("Kinetic energy", rf"K_i = {L(Ki)}\,\mathrm{{J}},\quad K_f = {L(Kf)}\,\mathrm{{J}},\quad K_f/K_i = {L(Kf / Ki if Ki else float('nan'))}")
    if Kf > Ki * (1 + 1e-9):
        r.warn("Kinetic energy increases: this collision is not physically possible without an energy source.")
    r.value("u1", "velocity 1 after", u1, "m/s")
    r.value("u2", "velocity 2 after", u2, "m/s")
    r.value("Ki", "KE before", Ki, "J")
    r.value("Kf", "KE after", Kf, "J")
    if Ki:
        r.value("K_ratio", "Kf/Ki", Kf / Ki)
    return r


@solver(
    "momentum.collision_ratio_symbolic", "momentum", "Head-on collision with mass ratio (symbolic in u)",
    [
        Input("mass_ratio", "m_B / m_A", "", 4),
        Input("speed_ratio", "speed_B / speed_A (moving towards each other)", "", 1),
        Input("kind", "Collision type", "", "elastic", kind="choice", choices=["elastic", "perfectly inelastic"]),
    ],
    description="A (mass m) moves right with speed u, B (mass k·m) moves left. Results expressed in u.",
    refs=["2017-05/q7", "2017-08/q8"],
)
def collision_ratio_symbolic(mass_ratio, speed_ratio, kind):
    import sympy as sp

    u, m = sp.symbols("u m", positive=True)
    k, s = sp.nsimplify(mass_ratio), sp.nsimplify(speed_ratio)
    mA, mB, vA, vB = m, k * m, u, -s * u
    r = Result()
    if kind == "elastic":
        uA = sp.simplify(((mA - mB) * vA + 2 * mB * vB) / (mA + mB))
        uB = sp.simplify(((mB - mA) * vB + 2 * mA * vA) / (mA + mB))
        r.step("Elastic formulas", rf"u_A = \frac{{(m_A-m_B)v_A + 2m_Bv_B}}{{m_A+m_B}} = {sp.latex(uA)},\quad u_B = {sp.latex(uB)}")
    else:
        uA = uB = sp.simplify((mA * vA + mB * vB) / (mA + mB))
        r.step("Bodies stick together", rf"u = \frac{{m_Av_A + m_Bv_B}}{{m_A+m_B}} = {sp.latex(uA)}")
    Ki = sp.Rational(1, 2) * (mA * vA ** 2 + mB * vB ** 2)
    Kf = sp.Rational(1, 2) * (mA * uA ** 2 + mB * uB ** 2)
    ratio = sp.simplify(Kf / Ki)
    r.step("Energy ratio", rf"K_f/K_i = {sp.latex(ratio)}")
    r.value("uA", "velocity of A after", uA)
    r.value("uB", "velocity of B after", uB)
    r.value("K_ratio", "Kf/Ki", float(ratio))
    return r


@solver(
    "momentum.explosion", "momentum", "Explosion / spring push-off / decay into two parts",
    [
        Input("m1", "Mass 1", "kg", 2.0),
        Input("m2", "Mass 2", "kg", 6.0),
        Input("v2", "Velocity of body 2 after (optional)", "m/s", optional=True),
        Input("E", "Released kinetic energy (optional)", "J", optional=True),
    ],
    description="Starting from rest: m₁v₁ = −m₂v₂. Kinetic energy splits as K₁/K₂ = m₂/m₁ (lighter body gets more).",
    refs=["2025-06/q11", "2025-06/q12", "2017-05/q6"],
)
def explosion(m1, m2, v2=None, E=None):
    r = Result()
    f1 = m2 / (m1 + m2)
    r.step("Equal and opposite momenta", r"m_1v_1 = -m_2v_2 \Rightarrow \frac{K_1}{K_2} = \frac{p^2/2m_1}{p^2/2m_2} = \frac{m_2}{m_1}")
    r.step("Energy shares", rf"\frac{{K_1}}{{K}} = \frac{{m_2}}{{m_1+m_2}} = {L(f1)},\quad \frac{{K_2}}{{K}} = {L(1 - f1)}")
    r.value("share1", "fraction of KE to body 1", f1)
    r.value("share2", "fraction of KE to body 2", 1 - f1)
    r.value("share1_pct", "percent of KE to body 1", 100 * f1, "%")
    if v2 is not None:
        v1 = -m2 * v2 / m1
        r.step("Velocity of body 1", rf"v_1 = -\frac{{m_2 v_2}}{{m_1}} = {L(v1)}\,\mathrm{{m/s}}")
        r.value("v1", "velocity of body 1", v1, "m/s")
        r.value("speed1", "speed of body 1", abs(v1), "m/s")
    if E is not None:
        r.value("K1", "KE of body 1", f1 * E, "J")
        r.value("K2", "KE of body 2", (1 - f1) * E, "J")
    return r


@solver(
    "momentum.rocket", "momentum", "Rocket acceleration at time t",
    [
        Input("m0", "Initial mass", "kg", 10000.0),
        Input("mdot", "Fuel burn rate", "kg/s", 100.0),
        Input("u", "Exhaust speed relative to rocket", "m/s", 2000.0),
        Input("t", "Time", "s", 20.0),
        Input("gravity", "Include gravity (vertical launch)", "", True, kind="bool"),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="Thrust u·ṁ; mass m(t) = m₀ − ṁt. a = u ṁ/m − g. Velocity (no gravity): Δv = u ln(m₀/m).",
    refs=["2019-05/q8"],
)
def rocket(m0, mdot, u, t, gravity, g):
    r = Result()
    m = m0 - mdot * t
    if m <= 0:
        raise ValueError("all mass burned before t")
    gg = g if gravity else 0.0
    a = u * mdot / m - gg
    r.step("Mass at time t", rf"m = m_0 - \dot m t = {L(m)}\,\mathrm{{kg}}")
    r.step("Thrust and acceleration", rf"a = \frac{{u\dot m}}{{m}} - g = \frac{{{L(u * mdot)}}}{{{L(m)}}} - {L(gg)} = {L(a)}\,\mathrm{{m/s^2}}")
    dv = u * math.log(m0 / m) - gg * t
    r.step("Velocity (Tsiolkovsky)", rf"v = u\ln\frac{{m_0}}{{m}} - g t = {L(dv)}\,\mathrm{{m/s}}")
    r.value("a", "acceleration", a, "m/s^2")
    r.value("v", "velocity", dv, "m/s")
    return r


@solver(
    "momentum.impulse_launch", "momentum", "Impulse from average force, then horizontal launch",
    [
        Input("m", "Mass", "kg", 15.0),
        Input("F", "Average force", "N", 60000.0),
        Input("dt", "Duration", "s", 0.05),
        Input("h", "Launch height", "m", 5.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="v = FΔt/m, then horizontal projectile from height h: x = v√(2h/g).",
    refs=["2019-05/q5"],
)
def impulse_launch(m, F, dt, h, g):
    r = Result()
    v = F * dt / m
    t = math.sqrt(2 * h / g)
    r.step("Impulse–momentum theorem", rf"v = \frac{{F\Delta t}}{{m}} = {L(v)}\,\mathrm{{m/s}}")
    r.step("Fall time and range", rf"t = \sqrt{{2h/g}} = {L(t)}\,\mathrm{{s}},\quad x = v t = {L(v * t)}\,\mathrm{{m}}")
    r.value("v", "launch speed", v, "m/s")
    r.value("x", "range", v * t, "m")
    return r


@solver(
    "momentum.decay_2d", "momentum", "Recoil direction after a 2D decay / explosion from rest",
    [
        Input("p1", "Momentum of particle 1", "", 1.19),
        Input("p2", "Momentum of particle 2 (perpendicular to 1 by default)", "", 1.00),
        Input("angle12", "Angle between particle 1 and 2", "deg", 90.0),
    ],
    description="Total momentum is zero, so the recoil is p_rec = −(p₁ + p₂). Reports the angle between the recoil and particle 2.",
    refs=["2019-05/q14"],
)
def decay_2d(p1, p2, angle12):
    r = Result()
    a = math.radians(angle12)
    # particle 1 along x, particle 2 at angle a
    px, py = p1 + p2 * math.cos(a), p2 * math.sin(a)
    rx, ry = -px, -py
    prec = math.hypot(rx, ry)
    ang = math.degrees(math.acos((rx * math.cos(a) + ry * math.sin(a)) / prec))
    ang1 = math.degrees(math.acos(rx / prec))
    r.step("Recoil momentum", rf"\vec p_{{rec}} = -(\vec p_1 + \vec p_2) = ({L(rx)},\,{L(ry)}),\;|p_{{rec}}| = {L(prec)}")
    r.step("Angles", rf"\angle(\vec p_{{rec}}, \vec p_2) = {L(ang)}^\circ,\quad \angle(\vec p_{{rec}}, \vec p_1) = {L(ang1)}^\circ")
    r.value("angle_to_2", "angle between recoil and particle 2", ang, "deg")
    r.value("angle_to_1", "angle between recoil and particle 1", ang1, "deg")
    r.value("p_rec", "recoil momentum", prec)
    return r


@solver(
    "momentum.pendulum_catch", "momentum", "Pendulum bob catches a mass at the bottom (inelastic)",
    [
        Input("Lp", "Pendulum length", "m", 2.0),
        Input("M", "Bob mass", "kg", 100.0),
        Input("h", "Release height above lowest point", "m", 1.0),
        Input("m", "Added mass (at rest, jumps on at bottom)", "kg", 50.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="Energy down → perfectly inelastic catch (momentum) → energy up. New max height h' = h·(M/(M+m))².",
    refs=["2019-05/q9"],
)
def pendulum_catch(Lp, M, h, m, g):
    r = Result()
    v = math.sqrt(2 * g * h)
    u = M * v / (M + m)
    h2 = u ** 2 / (2 * g)
    th1 = math.degrees(math.acos(1 - h / Lp))
    th2 = math.degrees(math.acos(1 - h2 / Lp))
    r.step("Speed at bottom", rf"v = \sqrt{{2gh}} = {L(v)}\,\mathrm{{m/s}}")
    r.step("Inelastic catch", rf"u = \frac{{Mv}}{{M+m}} = {L(u)}\,\mathrm{{m/s}}")
    r.step("New height and angle", rf"h' = u^2/2g = {L(h2)}\,\mathrm{{m}},\; \theta' = \arccos(1 - h'/L) = {L(th2)}^\circ\; (\text{{before: }} {L(th1)}^\circ)")
    r.value("theta_new", "new max angle", th2, "deg")
    r.value("theta_old", "original max angle", th1, "deg")
    r.value("dtheta", "change in max angle", th1 - th2, "deg")
    return r
