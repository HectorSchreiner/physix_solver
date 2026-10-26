"""Circular motion."""

from __future__ import annotations

import math

from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import G_ACCEL


@solver(
    "circular.uniform", "circular", "Uniform circular motion (any of v, ω, T, rpm, a_c)",
    [
        Input("r", "Radius (leave empty to solve for it)", "m", optional=True),
        Input("v", "Speed", "m/s", optional=True),
        Input("omega", "Angular speed", "rad/s", optional=True),
        Input("rpm", "Revolutions per minute", "", 10000, optional=True),
        Input("T", "Period", "s", optional=True),
        Input("a_c", "Centripetal acceleration", "m/s^2", optional=True),
        Input("a_g", "Centripetal acceleration as multiple of g", "", 8500, optional=True),
        Input("m", "Mass (for the force)", "kg", optional=True),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="Give any two independent quantities (e.g. rpm and a_c); the rest follow from v = ωr, a = v²/r = ω²r, T = 2π/ω.",
    refs=["2025-06/q7", "2020-05/q7", "2020-05/q9"],
)
def uniform(r, v, omega, rpm, T, a_c, a_g, m, g):
    res = Result()
    if a_g is not None and a_c is None:
        a_c = a_g * g
        res.step("Acceleration from multiple of g", rf"a_c = {L(a_g)}\,g = {L(a_c)}\,\mathrm{{m/s^2}}")
    if rpm is not None and omega is None:
        omega = rpm * 2 * math.pi / 60
        res.step("ω from rpm", rf"\omega = \frac{{2\pi\cdot {L(rpm)}}}{{60}} = {L(omega)}\,\mathrm{{rad/s}}")
    if T is not None and omega is None:
        omega = 2 * math.pi / T
        res.step("ω from period", rf"\omega = 2\pi/T = {L(omega)}\,\mathrm{{rad/s}}")
    # Resolve r, v, omega, a_c iteratively.
    for _ in range(3):
        if r is None:
            if v is not None and omega is not None:
                r = v / omega
            elif a_c is not None and omega is not None:
                r = a_c / omega ** 2
                res.step("Radius from a = ω²r", rf"r = a_c/\omega^2 = {L(r)}\,\mathrm{{m}}")
            elif a_c is not None and v is not None:
                r = v ** 2 / a_c
                res.step("Radius from a = v²/r", rf"r = v^2/a_c = {L(r)}\,\mathrm{{m}}")
            elif T is not None and v is not None:
                r = v * T / (2 * math.pi)
        if omega is None:
            if v is not None and r is not None:
                omega = v / r
            elif a_c is not None and r is not None:
                omega = math.sqrt(a_c / r)
        if v is None and omega is not None and r is not None:
            v = omega * r
            res.step("Speed", rf"v = \omega r = {L(v)}\,\mathrm{{m/s}}")
        if a_c is None and omega is not None and r is not None:
            a_c = omega ** 2 * r
            res.step("Centripetal acceleration", rf"a_c = \omega^2 r = {L(a_c)}\,\mathrm{{m/s^2}}")
    if None in (r, v, omega, a_c):
        raise ValueError("not enough information: give two independent quantities")
    res.value("r", "radius", r, "m")
    res.value("v", "speed", v, "m/s")
    res.value("omega", "angular speed", omega, "rad/s")
    res.value("T", "period", 2 * math.pi / omega, "s")
    res.value("a_c", "centripetal acceleration", a_c, "m/s^2")
    if m is not None:
        res.step("Centripetal force", rf"F = m a_c = {L(m * a_c)}\,\mathrm{{N}}")
        res.value("F", "centripetal force", m * a_c, "N")
    return res


@solver(
    "circular.conical_pendulum", "circular", "Conical pendulum (string at angle, horizontal circle)",
    [
        Input("Lstr", "String length", "m", 1.5),
        Input("m", "Mass", "kg", 0.1),
        Input("v", "Speed (leave empty if tension is given)", "m/s", 5.5, optional=True),
        Input("T", "String tension (leave empty if speed is given)", "N", 2.4, optional=True),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="T cosθ = mg and T sinθ = m v²/(L sinθ). If both v and T are given, both estimates of θ are shown.",
    refs=["2017-05/q5"],
)
def conical_pendulum(Lstr, m, v, T, g):
    r = Result()
    r.step("Force balance", r"T\cos\theta = mg,\qquad T\sin\theta = \frac{m v^2}{L\sin\theta}")
    if T is not None:
        th_vert = math.degrees(math.acos(min(m * g / T, 1)))
        r.step("From the vertical balance", rf"\cos\theta = \frac{{mg}}{{T}} \Rightarrow \theta = {L(th_vert)}^\circ")
        r.value("theta_vertical", "angle from vertical (from T and mg)", th_vert, "deg")
        if v is not None:
            s2 = m * v ** 2 / (T * Lstr)
            th_h = math.degrees(math.asin(math.sqrt(min(s2, 1))))
            r.step("From the horizontal balance", rf"\sin^2\theta = \frac{{m v^2}}{{T L}} = {L(s2)} \Rightarrow \theta = {L(th_h)}^\circ")
            r.value("theta", "angle from vertical (from T and v)", th_h, "deg")
    elif v is not None:
        # sin^2θ / cosθ = v^2/(gL)  ->  solve for cosθ
        k = v ** 2 / (g * Lstr)
        c = (-k + math.sqrt(k * k + 4)) / 2
        th = math.degrees(math.acos(c))
        r.step("Eliminate T", rf"\frac{{\sin^2\theta}}{{\cos\theta}} = \frac{{v^2}}{{gL}} = {L(k)} \Rightarrow \theta = {L(th)}^\circ")
        r.value("theta", "angle from vertical", th, "deg")
        r.value("T", "tension", m * g / c, "N")
    else:
        raise ValueError("give the speed or the tension")
    return r


@solver(
    "circular.vertical_circle", "circular", "Vertical circle on a string or rod",
    [
        Input("R", "Radius", "m", 1.0),
        Input("m", "Mass", "kg", 1.0),
        Input("v_bottom", "Speed at the bottom", "m/s", 5.0),
        Input("angle", "Angle from the bottom (90 = horizontal string, 180 = top)", "deg", 90.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="""
Energy conservation: v² = v_b² − 2gR(1 − cosφ). Radial Newton: T − mg cos(π−φ)… gives
T = m v²/R + mg cosφ with φ measured from the bottom. Also reports the minimum bottom speeds for a full loop.
""",
    refs=["2025-06/q10", "2019-05/q11", "2020-05/q5"],
)
def vertical_circle(R, m, v_bottom, angle, g):
    r = Result()
    ph = math.radians(angle)
    h = R * (1 - math.cos(ph))
    v2 = v_bottom ** 2 - 2 * g * h
    r.step("Energy conservation", rf"v^2 = v_b^2 - 2gR(1-\cos\varphi) = {L(v2)}\,\mathrm{{m^2/s^2}}")
    if v2 < 0:
        r.warn("The mass does not reach this angle.")
        v2 = 0.0
    T = m * v2 / R + m * g * math.cos(ph)
    r.step("Radial equation (towards centre)", rf"T - mg\cos(\pi - \varphi) = \frac{{mv^2}}{{R}} \Rightarrow T = \frac{{mv^2}}{{R}} + mg\cos\varphi = {L(T)}\,\mathrm{{N}}")
    r.value("v", "speed at the angle", math.sqrt(v2), "m/s")
    r.value("T", "string/rod force at the angle", T, "N")
    r.value("v_min_string", "min bottom speed for loop (string)", math.sqrt(5 * g * R), "m/s")
    r.value("v_min_rod", "min bottom speed to reach top (rod)", math.sqrt(4 * g * R), "m/s")
    r.step("Full loop limits", r"\text{string: } v_b \ge \sqrt{5gR},\qquad \text{rod: } v_b \ge \sqrt{4gR}")
    # Rod: stops where v = 0 (if it cannot go over the top).
    h_rod = v_bottom ** 2 / (2 * g)
    if h_rod < 2 * R:
        c = 1 - h_rod / R
        phi = math.acos(c)
        r.step("Rod: highest point where v = 0", rf"h = \frac{{v_b^2}}{{2g}} = {L(h_rod)}\,\mathrm{{m}},\; \cos\varphi = 1 - h/R \Rightarrow \varphi = {L(math.degrees(phi))}^\circ,\; x = R\sin\varphi = {L(R * math.sin(phi))}\,\mathrm{{m}}")
        r.value("x_rod_top", "horizontal distance at max height (rod)", R * math.sin(phi), "m")
        r.value("h_rod_top", "max height above bottom (rod)", h_rod, "m")
    # String: goes slack where T = 0 (above the horizontal), then free flight.
    # T = 0: v^2 = -gR cos(phi) together with energy -> cos(phi) = -(v_b^2 - 2gR)/(3gR)
    c = -(v_bottom ** 2 - 2 * g * R) / (3 * g * R)
    if -1 < c < 0:
        phi = math.acos(c)
        r.step("String goes slack where T = 0", rf"\cos\varphi = -\frac{{v_b^2 - 2gR}}{{3gR}} \Rightarrow \varphi = {L(math.degrees(phi))}^\circ")
        r.value("phi_slack", "angle where string goes slack", math.degrees(phi), "deg")
    if v2 > 0 and abs(angle - 90) < 1e-9:
        h_extra = v2 / (2 * g)
        r.step("If released at the horizontal (moving straight up)", rf"\Delta h = \frac{{v^2}}{{2g}} = {L(h_extra)}\,\mathrm{{m}},\; h_{{top}} = R + \Delta h = {L(R + h_extra)}\,\mathrm{{m}}")
        r.value("h_release_top", "max height above bottom if released at horizontal", R + h_extra, "m")
    return r


@solver(
    "circular.rotating_stress", "circular", "Minimum diameter of a rotating string/fibre",
    [
        Input("m", "Mass", "kg", 50.0),
        Input("R", "Radius of circle", "m", 1.0),
        Input("v", "Speed", "m/s", 100.0),
        Input("sigma_max", "Maximum stress", "MPa", 1600.0),
    ],
    description="F = m v²/R must not exceed σ_max·A with A = π d²/4.",
    refs=["2024-05/q14"],
)
def rotating_stress(m, R, v, sigma_max):
    r = Result()
    F = m * v ** 2 / R
    A = F / (sigma_max * 1e6)
    d = math.sqrt(4 * A / math.pi)
    r.step("Required centripetal force", rf"F = \frac{{mv^2}}{{R}} = {L(F)}\,\mathrm{{N}}")
    r.step("Area and diameter", rf"A = F/\sigma_{{max}} = {L(A)}\,\mathrm{{m^2}},\quad d = \sqrt{{4A/\pi}} = {L(d)}\,\mathrm{{m}}")
    r.value("F", "tension", F, "N")
    r.value("d", "minimum diameter", d, "m")
    return r


@solver(
    "circular.coin_on_disc", "circular", "Object on a rotating disc: when does it slide?",
    [
        Input("r", "Distance from axis", "m", 0.5),
        Input("mu_s", "Static friction coefficient", "", 0.5),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="Static friction provides the centripetal force: μ_s g = ω² r ⇒ ω = √(μ_s g / r). With r = R/2: ω = √(2μ_s g/R).",
    refs=["2019-05/q13"],
)
def coin_on_disc(r, mu_s, g):
    res = Result()
    w = math.sqrt(mu_s * g / r)
    res.step("Friction limit", rf"\mu_s m g = m\omega^2 r \Rightarrow \omega = \sqrt{{\mu_s g/r}} = {L(w)}\,\mathrm{{rad/s}}")
    res.value("omega", "angular speed where it slides", w, "rad/s")
    return res
