"""Kinematics: constant acceleration, free fall, projectiles."""

from __future__ import annotations

import math

import numpy as np

from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import G_ACCEL


def _roots(a: float, b: float, c: float) -> list[float]:
    """Real roots of a t^2 + b t + c = 0 (handles a = 0)."""
    if abs(a) < 1e-15:
        return [] if abs(b) < 1e-15 else [-c / b]
    d = b * b - 4 * a * c
    if d < -1e-12:
        return []
    d = max(d, 0.0)
    return sorted({(-b - math.sqrt(d)) / (2 * a), (-b + math.sqrt(d)) / (2 * a)})


@solver(
    "kinematics.meeting_1d", "kinematics", "Two bodies meeting (1D, constant acceleration)",
    [
        Input("x01", "Body 1: initial position", "m", 0),
        Input("v01", "Body 1: initial velocity", "m/s", 6.0),
        Input("a1", "Body 1: acceleration", "m/s^2", 0),
        Input("x02", "Body 2: initial position", "m", 0),
        Input("v02", "Body 2: initial velocity", "m/s", 0),
        Input("a2", "Body 2: acceleration", "m/s^2", 0.5),
    ],
    description="""
Both bodies follow x(t) = x0 + v0 t + ½ a t². The meeting time solves x1(t) = x2(t).
For vertical problems use up as positive and a = −g (e.g. a ball thrown up and a ball dropped).
""",
    refs=["2026-06/q2", "2025-06/q4"],
)
def meeting_1d(x01, v01, a1, x02, v02, a2):
    r = Result()
    r.step("Positions", rf"x_1(t) = {L(x01)} + {L(v01)}t + \tfrac12({L(a1)})t^2,\quad x_2(t) = {L(x02)} + {L(v02)}t + \tfrac12({L(a2)})t^2")
    A, B, C = 0.5 * (a1 - a2), v01 - v02, x01 - x02
    r.step("Set x₁ = x₂ and collect terms", rf"{L(A)}\,t^2 + {L(B)}\,t + {L(C)} = 0")
    ts = [t for t in _roots(A, B, C) if t > 1e-12]
    if not ts:
        r.warn("The bodies never meet for t > 0.")
        return r
    for t in ts:
        x = x01 + v01 * t + 0.5 * a1 * t * t
        r.step(f"Meeting at t = {t:.4g} s", rf"t = {L(t)}\,\mathrm{{s}},\quad x = {L(x)}\,\mathrm{{m}}")
    r.value("t", "meeting time", ts[0] if len(ts) == 1 else ts, "s")
    xs = [x01 + v01 * t + 0.5 * a1 * t * t for t in ts]
    r.value("x", "meeting position", xs[0] if len(xs) == 1 else xs, "m")
    return r


@solver(
    "kinematics.vertical_throw", "kinematics", "Vertical throw / free fall",
    [
        Input("y0", "Initial height", "m", 0),
        Input("v0", "Initial velocity (up positive)", "m/s", 20.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
        Input("speed", "Find times when speed equals", "m/s", optional=True),
        Input("height", "Find times when height equals", "m", optional=True),
    ],
    description="""
y(t) = y0 + v0 t − ½ g t², v(t) = v0 − g t. Gives max height, time to the top and time to hit
y = 0, plus every time where the speed |v| or the height takes a given value.
""",
    refs=["2026-06/q3", "2024-05/q1"],
)
def vertical_throw(y0, v0, g, speed=None, height=None):
    r = Result()
    r.step("Equations of motion", r"y(t) = y_0 + v_0 t - \tfrac12 g t^2,\qquad v(t) = v_0 - g t")
    t_top = v0 / g
    if t_top > 0:
        y_max = y0 + v0 ** 2 / (2 * g)
        r.step("Top point: v = 0", rf"t_{{top}} = \frac{{v_0}}{{g}} = {L(t_top)}\,\mathrm{{s}},\quad y_{{max}} = y_0 + \frac{{v_0^2}}{{2g}} = {L(y_max)}\,\mathrm{{m}}")
        r.value("t_top", "time to top", t_top, "s")
        r.value("y_max", "maximum height", y_max, "m")
    tg = [t for t in _roots(-0.5 * g, v0, y0) if t > 1e-12]
    if tg:
        r.step("Hits y = 0", rf"0 = y_0 + v_0 t - \tfrac12 g t^2 \Rightarrow t = \frac{{v_0 + \sqrt{{v_0^2 + 2 g y_0}}}}{{g}} = {L(tg[-1])}\,\mathrm{{s}}")
        r.value("t_ground", "time to reach y = 0", tg[-1], "s")
        r.value("v_ground", "velocity at y = 0", v0 - g * tg[-1], "m/s")
    if speed is not None:
        ts = sorted(t for t in {(v0 - speed) / g, (v0 + speed) / g} if t > 1e-12)
        r.step("|v| = given speed: v₀ − g t = ±v",
               rf"t = \frac{{v_0 \mp v}}{{g}} = " + r",\; ".join(L(t) for t in ts) + r"\,\mathrm{s}")
        r.value("t_speed", "times with given speed", ts if len(ts) > 1 else ts[0], "s")
    if height is not None:
        ts = [t for t in _roots(-0.5 * g, v0, y0 - height) if t > 1e-12]
        r.step("y(t) = given height", r"t = " + (r",\; ".join(L(t) for t in ts) or r"\text{never}") + r"\,\mathrm{s}")
        if ts:
            r.value("t_height", "times at given height", ts if len(ts) > 1 else ts[0], "s")
    return r


@solver(
    "kinematics.projectile", "kinematics", "Projectile motion",
    [
        Input("v0", "Launch speed", "m/s", 10.0),
        Input("angle", "Launch angle above horizontal", "deg", 35.0),
        Input("y0", "Launch height above landing level", "m", 0.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
        Input("x_target", "Height at horizontal distance (optional)", "m", optional=True),
    ],
    description="""
Splits the motion into x(t) = v0 cosθ t and y(t) = y0 + v0 sinθ t − ½ g t².
Horizontal launch: angle = 0. Gives flight time, range, max height and impact velocity.
""",
    refs=["2020-05/q10", "2017-08/q3", "2026-06/q4", "2024-05/q5"],
)
def projectile(v0, angle, y0, g, x_target=None):
    r = Result()
    th = math.radians(angle)
    vx, vy = v0 * math.cos(th), v0 * math.sin(th)
    r.step("Velocity components", rf"v_x = v_0\cos\theta = {L(vx)},\quad v_{{y0}} = v_0\sin\theta = {L(vy)}\;\mathrm{{m/s}}")
    tf = max(_roots(-0.5 * g, vy, y0))
    r.step("Flight time from y(t) = 0", rf"0 = {L(y0)} + {L(vy)}t - \tfrac12 g t^2 \Rightarrow t = {L(tf)}\,\mathrm{{s}}")
    R = vx * tf
    r.step("Range", rf"x = v_x t = {L(R)}\,\mathrm{{m}}")
    t_top = max(vy / g, 0)
    h = y0 + vy * t_top - 0.5 * g * t_top ** 2
    r.step("Highest point (v_y = 0)", rf"t = v_{{y0}}/g = {L(t_top)}\,\mathrm{{s}},\; y_{{max}} = {L(h)}\,\mathrm{{m}},\; x = {L(vx * t_top)}\,\mathrm{{m}}")
    vyf = vy - g * tf
    vf = math.hypot(vx, vyf)
    r.step("Impact velocity", rf"v = \sqrt{{v_x^2 + v_y^2}} = {L(vf)}\,\mathrm{{m/s}},\; \text{{angle below horizontal}} = {L(math.degrees(math.atan2(-vyf, vx)))}^\circ")
    r.value("t_flight", "flight time", tf, "s")
    r.value("range", "range (horizontal distance)", R, "m")
    r.value("y_max", "maximum height", h, "m")
    r.value("x_top", "horizontal position of top point", vx * t_top, "m")
    r.value("v_impact", "impact speed", vf, "m/s")
    if x_target is not None:
        if vx <= 0:
            r.warn("No horizontal velocity: x_target is never reached.")
        else:
            t = x_target / vx
            y = y0 + vy * t - 0.5 * g * t * t
            r.step("At the target distance", rf"t = x/v_x = {L(t)}\,\mathrm{{s}},\; y = {L(y)}\,\mathrm{{m}}")
            r.value("y_target", "height at target distance", y, "m")
    return r


@solver(
    "kinematics.projectile_grid", "kinematics", "Which throw lands where? (grid of speeds × angles)",
    [
        Input("speeds", "Launch speeds", "m/s", "10, 11, 12", kind="list"),
        Input("angles", "Launch angles", "deg", "40, 50, 60", kind="list"),
        Input("y0", "Launch height", "m", 0.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="Tabulates range, max height and flight time for each combination, to compare with a figure.",
    refs=["2024-05/q5"],
)
def projectile_grid(speeds, angles, y0, g):
    r = Result()
    rows = []
    for v in speeds:
        for a in angles:
            th = math.radians(a)
            vx, vy = v * math.cos(th), v * math.sin(th)
            tf = max(_roots(-0.5 * g, vy, y0))
            rows.append([v, a, vx * tf, y0 + vy ** 2 / (2 * g), tf])
    r.step("Range R = v₀² sin(2θ)/g on level ground; max height H = (v₀ sinθ)²/(2g)")
    r.table("Throws", ["v0 [m/s]", "θ [°]", "range [m]", "max height [m]", "flight time [s]"], rows)
    return r


@solver(
    "kinematics.accel_then_brake", "kinematics", "Accelerate then brake (symbolic ratio)",
    [
        Input("a_up", "Acceleration while speeding up (multiple of a)", "", 1),
        Input("a_down", "Braking magnitude (multiple of a)", "", 2),
    ],
    description="""
Starts from rest, accelerates with a₁ then brakes with a₂ to rest, total time T.
Returns the distance as a coefficient times a·T².
""",
    refs=["2017-08/q1"],
)
def accel_then_brake(a_up, a_down):
    import sympy as sp

    a, T = sp.symbols("a T", positive=True)
    a1, a2 = sp.nsimplify(a_up) * a, sp.nsimplify(a_down) * a
    t1 = sp.Symbol("t1", positive=True)
    # v_max = a1 t1 = a2 (T - t1)
    t1s = sp.solve(sp.Eq(a1 * t1, a2 * (T - t1)), t1)[0]
    vmax = a1 * t1s
    d = sp.simplify(vmax * T / 2)
    r = Result()
    r.step("Peak speed reached at t₁ where a₁t₁ = a₂(T − t₁)", rf"t_1 = {sp.latex(t1s)},\quad v_{{max}} = {sp.latex(vmax)}")
    r.step("Distance = area under the v–t triangle", rf"d = \tfrac12 v_{{max}} T = {sp.latex(d)}")
    r.value("d", "distance", d)
    return r


@solver(
    "kinematics.area_under_vt", "kinematics", "Position from a piecewise-linear v(t) graph",
    [
        Input("t", "Time points (from the graph)", "s", "0, 2, 4, 6, 8, 10", kind="list"),
        Input("v", "Velocity at those times", "m/s", "0, 4, 4, 2, 2, 0", kind="list"),
        Input("x0", "Initial position", "m", 0),
    ],
    description="x(t) = x0 + ∫v dt, computed with the trapezoid rule (exact for straight-line segments).",
    refs=["2024-05/q3"],
)
def area_under_vt(t, v, x0):
    if len(t) != len(v):
        raise ValueError("t and v need the same number of points")
    r = Result()
    rows, x = [], x0
    for i in range(1, len(t)):
        dx = 0.5 * (v[i] + v[i - 1]) * (t[i] - t[i - 1])
        x += dx
        rows.append([f"{t[i-1]:g}–{t[i]:g}", dx, x])
    r.step("Each segment contributes ½(v₁ + v₂)Δt")
    r.table("Segments", ["interval [s]", "Δx [m]", "x [m]"], rows)
    acc = np.diff(v) / np.diff(t)
    r.table("Acceleration per segment", ["interval [s]", "a [m/s²]"],
            [[f"{t[i]:g}–{t[i+1]:g}", float(acc[i])] for i in range(len(acc))])
    r.value("x", "final position", x, "m")
    r.value("distance", "total distance travelled", sum(abs(row[1]) for row in rows), "m")
    return r
