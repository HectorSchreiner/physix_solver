"""Newton's laws and friction."""

from __future__ import annotations

import math

from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import G_ACCEL


@solver(
    "dynamics.incline", "dynamics", "Block on an incline (with friction and pulling force)",
    [
        Input("m", "Mass", "kg", 2.0),
        Input("angle", "Incline angle", "deg", 30.0),
        Input("mu_s", "Static friction coefficient", "", 0.0),
        Input("mu_k", "Kinetic friction coefficient", "", 0.0),
        Input("F", "Applied force (along the incline, up positive)", "N", 0.0),
        Input("F_angle", "Angle of applied force above the incline", "deg", 0.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="""
Axes along the incline (up positive) and perpendicular to it. Checks if static friction can hold
the block; if not, uses kinetic friction opposite to the direction of motion.
""",
)
def incline(m, angle, mu_s, mu_k, F, F_angle, g):
    r = Result()
    th, ph = math.radians(angle), math.radians(F_angle)
    Fpar, Fperp = F * math.cos(ph), F * math.sin(ph)
    N = m * g * math.cos(th) - Fperp
    r.step("Normal force (perpendicular balance)", rf"N = mg\cos\theta - F\sin\varphi = {L(N)}\,\mathrm{{N}}")
    if N < 0:
        r.warn("N < 0: the block lifts off the surface.")
        N = 0.0
    drive = Fpar - m * g * math.sin(th)
    r.step("Net force along incline without friction", rf"F\cos\varphi - mg\sin\theta = {L(drive)}\,\mathrm{{N}}")
    fs_max = mu_s * N
    r.step("Maximum static friction", rf"f_{{s,max}} = \mu_s N = {L(fs_max)}\,\mathrm{{N}}")
    if abs(drive) <= fs_max + 1e-12:
        r.step("|net force| ≤ f_s,max → the block stays at rest", rf"f_s = {L(-drive)}\,\mathrm{{N}},\; a = 0")
        r.value("a", "acceleration (up incline positive)", 0.0, "m/s^2")
        r.value("f", "friction force", -drive, "N")
    else:
        fk = mu_k * N * (-1 if drive > 0 else 1)
        a = (drive + fk) / m
        r.step("Block slides: kinetic friction opposes motion", rf"a = \frac{{{L(drive)} {'+' if fk >= 0 else '-'} {L(abs(fk))}}}{{{L(m)}}} = {L(a)}\,\mathrm{{m/s^2}}")
        r.value("a", "acceleration (up incline positive)", a, "m/s^2")
        r.value("f", "friction force", fk, "N")
    r.value("N", "normal force", N, "N")
    return r


@solver(
    "dynamics.stacked_blocks", "dynamics", "Two stacked blocks, force on the top block",
    [
        Input("m1", "Top block mass", "kg", 1.0),
        Input("m2", "Bottom block mass", "kg", 1.0),
        Input("F", "Horizontal force on the top block", "N", 20.0),
        Input("mu_s", "Static friction between blocks", "", 0.80),
        Input("mu_k", "Kinetic friction between blocks", "", 0.50),
        Input("mu_floor", "Kinetic friction floor–bottom block", "", 0.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="""
First assume the blocks move together and compute the friction needed on the top block.
If it exceeds μ_s·m₁g the top block slips and kinetic friction acts. The centre-of-mass
acceleration only depends on the external forces.
""",
    refs=["2025-06/q8"],
)
def stacked_blocks(m1, m2, F, mu_s, mu_k, mu_floor, g):
    r = Result()
    M = m1 + m2
    f_floor = mu_floor * M * g
    a_common = max((F - f_floor) / M, 0)
    f_need = F - m1 * a_common
    r.step("Assume no slipping", rf"a = \frac{{F - f_{{floor}}}}{{m_1+m_2}} = {L(a_common)},\quad f_{{needed}} = F - m_1 a = {L(f_need)}\,\mathrm{{N}}")
    fs_max = mu_s * m1 * g
    r.step("Maximum static friction on the top block", rf"\mu_s m_1 g = {L(fs_max)}\,\mathrm{{N}}")
    if f_need <= fs_max:
        r.step("Needed friction ≤ maximum → the blocks move together")
        a1 = a2 = a_common
    else:
        fk = mu_k * m1 * g
        a1 = (F - fk) / m1
        a2 = max((fk - f_floor) / m2, 0)
        r.step("Needed friction > maximum → the top block slips (kinetic friction)",
               rf"a_1 = \frac{{F - \mu_k m_1 g}}{{m_1}} = {L(a1)},\quad a_2 = \frac{{\mu_k m_1 g - f_{{floor}}}}{{m_2}} = {L(a2)}")
    a_cm = (m1 * a1 + m2 * a2) / M
    r.step("Centre of mass", rf"a_{{cm}} = \frac{{m_1a_1 + m_2a_2}}{{m_1+m_2}} = {L(a_cm)}\,\mathrm{{m/s^2}}")
    r.value("a_cm", "centre-of-mass acceleration", a_cm, "m/s^2")
    r.value("a1", "top block acceleration", a1, "m/s^2")
    r.value("a2", "bottom block acceleration", a2, "m/s^2")
    return r


@solver(
    "dynamics.pulled_boxes", "dynamics", "Maximum number of boxes pulled in a row",
    [
        Input("m", "Mass per box", "kg", 20.0),
        Input("mu_k", "Kinetic friction coefficient", "", 0.1),
        Input("F", "Pulling force on the first box", "N", 105.0),
        Input("angle", "Pull angle above horizontal", "deg", 30.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="""
The angled pull reduces the normal force on the first box only. Find the largest n with
F cosθ ≥ μ[(n·m g) − F sinθ] (constant velocity or speeding up).
""",
    refs=["2017-05/q4"],
)
def pulled_boxes(m, mu_k, F, angle, g):
    r = Result()
    th = math.radians(angle)
    Fx, Fy = F * math.cos(th), F * math.sin(th)
    r.step("Force components", rf"F_x = {L(Fx)},\; F_y = {L(Fy)}\,\mathrm{{N}}")
    r.step("Condition for moving n boxes", r"F\cos\theta \ge \mu_k (n m g - F\sin\theta)")
    n = math.floor((Fx / mu_k + Fy) / (m * g) + 1e-9)
    r.step("Solve for n", rf"n \le \frac{{F\cos\theta/\mu_k + F\sin\theta}}{{mg}} = {L((Fx / mu_k + Fy) / (m * g))}")
    r.value("n", "maximum number of boxes", n)
    return r


@solver(
    "dynamics.atwood", "dynamics", "Atwood machine / hanging mass over a pulley",
    [
        Input("m1", "Mass 1 (hanging)", "kg", 3.0),
        Input("m2", "Mass 2 (hanging, or on table)", "kg", 1.0),
        Input("setup", "Setup", "", "both hanging", kind="choice", choices=["both hanging", "m2 on table"]),
        Input("mu_k", "Kinetic friction for m2 on table", "", 0.0),
        Input("I", "Pulley moment of inertia", "kg*m^2", 0.0),
        Input("R", "Pulley radius (if I > 0)", "m", 0.1),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="Massive pulley adds I/R² to the inertia of the system; tensions differ on the two sides.",
    refs=["2020-05/q4", "2024-05/q12"],
)
def atwood(m1, m2, setup, mu_k, I, R, g):
    r = Result()
    extra = I / R ** 2 if I else 0.0
    if setup == "both hanging":
        a = (m1 - m2) * g / (m1 + m2 + extra)
        r.step("Newton's 2nd law for the system (m₁ down positive)", rf"a = \frac{{(m_1 - m_2)g}}{{m_1 + m_2 + I/R^2}} = {L(a)}\,\mathrm{{m/s^2}}")
        T1, T2 = m1 * (g - a), m2 * (g + a)
    else:
        a = max((m1 - mu_k * m2) * g / (m1 + m2 + extra), 0)
        r.step("m₁ hangs, m₂ slides on table", rf"a = \frac{{(m_1 - \mu_k m_2)g}}{{m_1 + m_2 + I/R^2}} = {L(a)}\,\mathrm{{m/s^2}}")
        T1, T2 = m1 * (g - a), m2 * a + mu_k * m2 * g
    r.step("String tensions", rf"T_1 = {L(T1)},\; T_2 = {L(T2)}\,\mathrm{{N}}")
    r.value("a", "acceleration", a, "m/s^2")
    r.value("a_g", "acceleration in units of g", a / g)
    r.value("T1", "tension at mass 1", T1, "N")
    r.value("T2", "tension at mass 2", T2, "N")
    if I:
        r.value("alpha", "pulley angular acceleration", a / R, "rad/s^2")
    return r


@solver(
    "dynamics.max_accel_static", "dynamics", "Max acceleration without slipping (belt / incline)",
    [
        Input("angle", "Incline angle (0 for horizontal)", "deg", 20.0),
        Input("mu_s", "Static friction coefficient", "", 0.5),
        Input("direction", "Acceleration direction", "", "up the incline", kind="choice", choices=["up the incline", "down the incline"]),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="Static friction must supply m·a plus the gravity component: a_max = g(μ cosθ ∓ sinθ).",
    refs=["2020-05/q13"],
)
def max_accel_static(angle, mu_s, direction, g):
    r = Result()
    th = math.radians(angle)
    if direction == "up the incline":
        a = g * (mu_s * math.cos(th) - math.sin(th))
        r.step("Friction points up the slope", rf"\mu_s mg\cos\theta - mg\sin\theta = m a_{{max}} \Rightarrow a_{{max}} = {L(a)}\,\mathrm{{m/s^2}}")
    else:
        a = g * (mu_s * math.cos(th) + math.sin(th))
        r.step("Accelerating down the slope", rf"a_{{max}} = g(\mu_s\cos\theta + \sin\theta) = {L(a)}\,\mathrm{{m/s^2}}")
    if a < 0:
        r.warn("Negative: the load slides even at rest.")
    r.value("a_max", "maximum acceleration", a, "m/s^2")
    return r


@solver(
    "dynamics.friction_from_motion", "dynamics", "Friction coefficient from sliding to a stop",
    [
        Input("v0", "Initial speed", "m/s", 2.0),
        Input("d", "Sliding distance (leave empty if time is given)", "m", 25.0, optional=True),
        Input("t", "Sliding time (leave empty if distance is given)", "s", optional=True),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="Kinetic friction is the only horizontal force: a = −μ_k g, so μ_k = v₀²/(2gd) or v₀/(gt).",
    refs=["2025-06/q9"],
)
def friction_from_motion(v0, d, t, g):
    r = Result()
    if d is not None:
        mu = v0 ** 2 / (2 * g * d)
        r.step("v² = v₀² − 2μgd with v = 0", rf"\mu_k = \frac{{v_0^2}}{{2gd}} = {L(mu)}")
    elif t is not None:
        mu = v0 / (g * t)
        r.step("v = v₀ − μgt with v = 0", rf"\mu_k = \frac{{v_0}}{{gt}} = {L(mu)}")
    else:
        raise ValueError("give either the distance or the time")
    r.value("mu_k", "kinetic friction coefficient", mu)
    return r


@solver(
    "dynamics.two_strings", "dynamics", "Mass hanging from two strings at angles",
    [
        Input("m", "Mass", "kg", 1.0),
        Input("theta1", "Angle of string 1 from the ceiling (horizontal)", "deg", 30.0),
        Input("theta2", "Angle of string 2 from the ceiling (horizontal)", "deg", 60.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="""
Horizontal: T₁cosθ₁ = T₂cosθ₂; vertical: T₁sinθ₁ + T₂sinθ₂ = mg. Angles measured from the horizontal.
Also returns the symbolic expressions.
""",
    refs=["2020-05/q11", "2020-05/q12"],
)
def two_strings(m, theta1, theta2, g):
    import sympy as sp

    r = Result()
    t1, t2 = math.radians(theta1), math.radians(theta2)
    T1 = m * g * math.cos(t2) / math.sin(t1 + t2)
    T2 = m * g * math.cos(t1) / math.sin(t1 + t2)
    r.step("Equilibrium", r"T_1\cos\theta_1 = T_2\cos\theta_2,\quad T_1\sin\theta_1 + T_2\sin\theta_2 = mg")
    r.step("Solve", r"T_1 = \frac{mg\cos\theta_2}{\sin\theta_1\cos\theta_2 + \cos\theta_1\sin\theta_2},\quad \frac{T_2}{T_1} = \frac{\cos\theta_1}{\cos\theta_2}")
    r.value("T1", "tension 1", T1, "N")
    r.value("T2", "tension 2", T2, "N")
    mm, gg, a1, a2 = sp.symbols("m g theta1 theta2", positive=True)
    r.value("T1_sym", "T1 symbolic", mm * gg * sp.cos(a2) / (sp.sin(a1) * sp.cos(a2) + sp.cos(a1) * sp.sin(a2)))
    r.value("ratio_sym", "T2/T1 symbolic", sp.cos(a1) / sp.cos(a2))
    return r


@solver(
    "dynamics.lowering_load", "dynamics", "Rope tension and work while lowering/raising a load",
    [
        Input("a_frac", "Acceleration as fraction of g (downward positive)", "", 0.25),
    ],
    description="S = m(g − a) for downward acceleration a; work by the rope over a drop h is W = −S·h.",
    refs=["2019-05/q6", "2019-05/q7"],
)
def lowering_load(a_frac):
    import sympy as sp

    m, g, h = sp.symbols("m g h", positive=True)
    f = sp.nsimplify(a_frac)
    S = m * g * (1 - f)
    W = -S * h
    r = Result()
    r.step("Newton's 2nd law (down positive)", rf"mg - S = m a,\; a = {sp.latex(f)}g \Rightarrow S = {sp.latex(S)}")
    r.step("The rope force points up while the box moves down", rf"W = -S h = {sp.latex(W)}")
    r.value("S", "string tension", S)
    r.value("W", "work done by the person", W)
    return r
