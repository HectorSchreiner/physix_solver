"""Rotation and rigid bodies."""

from __future__ import annotations

import math

import sympy as sp

from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import G_ACCEL

# I_cm = c * m * size^2 (size = length for rods/plates, radius otherwise)
SHAPES = {
    "point mass": 0.0,
    "thin rod (about centre)": 1 / 12,
    "solid disc / cylinder": 1 / 2,
    "thin ring / hoop / thin-walled cylinder": 1.0,
    "solid sphere": 2 / 5,
    "hollow sphere (thin shell)": 2 / 3,
    "thick ring (use I_cm override)": 0.0,
}

PART_COLUMNS = [
    {"name": "shape", "label": "Shape", "kind": "choice", "choices": list(SHAPES)},
    {"name": "m", "label": "Mass [kg]", "kind": "number", "unit": "kg"},
    {"name": "size", "label": "Length / radius [m]", "kind": "number", "unit": "m"},
    {"name": "d", "label": "Axis ↔ CM distance [m]", "kind": "number", "unit": "m"},
    {"name": "I_cm", "label": "I_cm override [kg m²]", "kind": "number", "unit": "kg*m^2"},
]


@solver(
    "rotation.moment_of_inertia", "rotation", "Moment of inertia of a composite body",
    [
        Input("parts", "Parts", kind="table", columns=PART_COLUMNS, default=[
            {"shape": "thin rod (about centre)", "m": 1, "size": 1, "d": 0.5, "I_cm": ""},
            {"shape": "thin rod (about centre)", "m": 1, "size": 1, "d": math.hypot(0.5, 1.0), "I_cm": ""},
        ]),
    ],
    description="""
Sum of I_cm + m d² (parallel-axis theorem) for each part. A rod rotating about its end has d = L/2.
Use symbolic mode for "m, L" answers by entering m = 1 and L = 1 and reading I in units of mL².
""",
    refs=["2017-05/q8", "2026-06/q11"],
)
def moment_of_inertia(parts):
    r = Result()
    rows, I_tot, M = [], 0.0, 0.0
    for p in parts:
        c = SHAPES[p["shape"]]
        m, s, d = p["m"] or 0.0, p["size"] or 0.0, p["d"] or 0.0
        Icm = p["I_cm"] if p.get("I_cm") not in (None, "") else c * m * s * s
        I = Icm + m * d * d
        rows.append([p["shape"], m, s, d, Icm, I])
        I_tot += I
        M += m
    r.table("Parts", ["shape", "m", "size", "d", "I_cm", "I_cm + m d²"], rows)
    r.step("Parallel-axis theorem for each part, then sum", rf"I = \sum (I_{{cm,i}} + m_i d_i^2) = {L(I_tot)}\,\mathrm{{kg\,m^2}}")
    frac = sp.nsimplify(I_tot, tolerance=1e-9, rational=True)
    r.value("I", "total moment of inertia", I_tot, "kg*m^2")
    r.value("I_frac", "as fraction (useful with m = L = 1)", str(frac))
    r.value("M", "total mass", M, "kg")
    return r


@solver(
    "rotation.angular_collision", "rotation", "Point mass sticks to a rotating body",
    [
        Input("I0", "Moment of inertia of the body about the axis", "kg*m^2", 0.0833),
        Input("omega0", "Initial angular velocity of the body", "rad/s", 0.0),
        Input("m", "Mass of the projectile/ball", "kg", 0.1),
        Input("v", "Speed of the projectile just before impact (leave empty to solve)", "m/s", 5.0, optional=True),
        Input("r", "Lever arm (perpendicular distance from axis)", "m", 0.5),
        Input("omega", "Angular velocity just after (leave empty to solve)", "rad/s", optional=True),
        Input("drop_h", "Drop height (sets v = √(2gh) if v empty)", "m", optional=True),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="""
Angular momentum about the axis is conserved during the short collision:
I₀ω₀ + m v r = (I₀ + m r²) ω. Use rod about centre I₀ = M L²/12, cylinder I₀ = ½MR².
""",
    refs=["2026-06/q12", "2017-05/q10"],
)
def angular_collision(I0, omega0, m, v, r, omega, drop_h, g):
    res = Result()
    I1 = I0 + m * r * r
    if v is None and drop_h is not None:
        v = math.sqrt(2 * g * drop_h)
        res.step("Speed after the fall", rf"v = \sqrt{{2gh}} = {L(v)}\,\mathrm{{m/s}}")
    res.step("Moment of inertia after", rf"I = I_0 + m r^2 = {L(I1)}\,\mathrm{{kg\,m^2}}")
    if omega is None:
        if v is None:
            raise ValueError("give v, drop height or ω")
        omega = (I0 * omega0 + m * v * r) / I1
        res.step("Conservation of angular momentum", rf"\omega = \frac{{I_0\omega_0 + m v r}}{{I_0 + m r^2}} = {L(omega)}\,\mathrm{{rad/s}}")
    else:
        v = (I1 * omega - I0 * omega0) / (m * r)
        res.step("Conservation of angular momentum solved for v", rf"v = \frac{{(I_0+mr^2)\omega - I_0\omega_0}}{{m r}} = {L(v)}\,\mathrm{{m/s}}")
    Ki = 0.5 * I0 * omega0 ** 2 + 0.5 * m * v * v
    Kf = 0.5 * I1 * omega ** 2
    res.step("Kinetic energy", rf"K_i = {L(Ki)},\; K_f = {L(Kf)}\,\mathrm{{J}}")
    res.value("omega", "angular velocity after", omega, "rad/s")
    res.value("v", "projectile speed", v, "m/s")
    res.value("I", "moment of inertia after", I1, "kg*m^2")
    res.value("Kf", "kinetic energy after", Kf, "J")
    return res


@solver(
    "rotation.swing_up_after_collision", "rotation", "Max angle after a rotating collision (bullet in cylinder)",
    [
        Input("I", "Total moment of inertia after the collision", "kg*m^2", 1.25),
        Input("omega", "Angular velocity just after", "rad/s", 0.12),
        Input("m_off", "Off-axis mass (whose height changes)", "kg", 0.01),
        Input("r", "Its distance from the axis", "m", 0.05),
        Input("start", "Start position of the off-axis mass", "", "below axis", kind="choice",
              choices=["below axis", "level with axis", "above axis"]),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="½Iω² = m g Δh with Δh measured for the off-axis mass only (a uniform body about its centre has no PE change).",
    refs=["2017-05/q11"],
)
def swing_up_after_collision(I, omega, m_off, r, start, g):
    res = Result()
    K = 0.5 * I * omega ** 2
    dh = K / (m_off * g)
    res.step("Energy", rf"\tfrac12 I\omega^2 = m g\Delta h \Rightarrow \Delta h = {L(dh)}\,\mathrm{{m}}")
    phi0 = {"below axis": 0.0, "level with axis": 90.0, "above axis": 180.0}[start]
    # height of mass relative to axis: -r cos(phi), phi from the downward vertical
    h0 = -r * math.cos(math.radians(phi0))
    c = -(h0 + dh) / r
    if c < -1:
        res.warn("Enough energy to go over the top (full rotation).")
        return res
    phi = math.degrees(math.acos(c))
    res.step("Angle from the downward vertical", rf"\cos\varphi = -\frac{{h_0 + \Delta h}}{{r}} \Rightarrow \varphi = {L(phi)}^\circ")
    res.value("theta", "angle turned", phi - phi0, "deg")
    res.value("phi", "angle from downward vertical", phi, "deg")
    return res


@solver(
    "rotation.disc_coupling", "rotation", "Two discs coupled by friction (common ω)",
    [
        Input("I1", "Disc 1 moment of inertia", "kg*m^2", 1.0),
        Input("w1", "Disc 1 initial angular velocity", "rad/s", 10.0),
        Input("I2", "Disc 2 moment of inertia (leave empty to solve)", "kg*m^2", optional=True),
        Input("w2", "Disc 2 initial angular velocity", "rad/s", 0.0),
        Input("ratio", "Final ω as fraction of ω₁ (to solve for I₂)", "", 0.6, optional=True),
    ],
    description="I₁ω₁ + I₂ω₂ = (I₁+I₂)ω. Kinetic energy is lost to friction. Give I₂ or the final ratio.",
    refs=["2024-05/q13", "2025-06/q15"],
)
def disc_coupling(I1, w1, I2, w2, ratio):
    r = Result()
    if I2 is None:
        if ratio is None:
            raise ValueError("give I2 or the ratio")
        I1s = sp.Symbol("I1", positive=True)
        q = sp.nsimplify(ratio)
        I2s = sp.simplify(I1s * (1 - q) / q)
        r.step("Angular momentum, ω₂ initially 0", rf"I_1\omega_1 = (I_1 + I_2)\,{sp.latex(q)}\,\omega_1 \Rightarrow I_2 = {sp.latex(I2s)}")
        r.value("I2_sym", "I2", I2s)
        I2 = I1 * (1 - ratio) / ratio
        w2 = 0.0
    w = (I1 * w1 + I2 * w2) / (I1 + I2)
    Ki = 0.5 * I1 * w1 ** 2 + 0.5 * I2 * w2 ** 2
    Kf = 0.5 * (I1 + I2) * w ** 2
    r.step("Common angular velocity", rf"\omega = \frac{{I_1\omega_1 + I_2\omega_2}}{{I_1+I_2}} = {L(w)}\,\mathrm{{rad/s}}")
    r.step("Energy (decreases — mechanical energy is lost to friction)", rf"K_i = {L(Ki)},\; K_f = {L(Kf)},\; K_f/K_i = {L(Kf / Ki if Ki else 0)}")
    r.value("omega", "common angular velocity", w, "rad/s")
    r.value("I2", "I2", I2, "kg*m^2")
    r.value("K_ratio", "Kf/Ki", Kf / Ki if Ki else 0)
    return r


@solver(
    "rotation.friction_brake", "rotation", "Braking a rotating wheel with friction",
    [
        Input("shape_c", "I = c·M·R², c =", "", 0.5),
        Input("M", "Wheel mass", "kg", 40.0),
        Input("R", "Wheel radius", "m", 0.5),
        Input("rpm", "Initial rpm", "", 180.0),
        Input("N", "Normal force from the tool", "N", 120.0),
        Input("mu", "Friction coefficient", "", 0.6),
    ],
    description="Friction torque τ = μN R decelerates the wheel: α = τ/I, t = ω₀/α.",
    refs=["2019-05/q15"],
)
def friction_brake(shape_c, M, R, rpm, N, mu):
    r = Result()
    I = shape_c * M * R * R
    w0 = rpm * 2 * math.pi / 60
    tau = mu * N * R
    alpha = tau / I
    t = w0 / alpha
    r.step("Moment of inertia and ω₀", rf"I = {L(shape_c)}MR^2 = {L(I)}\,\mathrm{{kg\,m^2}},\quad \omega_0 = {L(w0)}\,\mathrm{{rad/s}}")
    r.step("Friction torque", rf"\tau = \mu N R = {L(tau)}\,\mathrm{{N\,m}},\quad \alpha = \tau/I = {L(alpha)}\,\mathrm{{rad/s^2}}")
    r.step("Stopping time", rf"t = \omega_0/\alpha = {L(t)}\,\mathrm{{s}}")
    r.value("t", "stopping time", t, "s")
    r.value("alpha", "angular deceleration", alpha, "rad/s^2")
    r.value("revs", "revolutions before stopping", w0 * t / 2 / (2 * math.pi))
    return r


@solver(
    "rotation.flywheel_energy_density", "rotation", "Flywheel maximum energy density",
    [
        Input("sigma", "Maximum stress", "MPa", 2500.0),
        Input("rho", "Density", "g/cm^3", 2.0),
        Input("K", "Shape factor (thin rim 0.5, flat disc 0.606, …)", "", 0.5),
    ],
    description="E/m = K·σ/ρ. For a thin-walled ring the hoop stress is σ = ρv², so E/m = ½v² = σ/(2ρ).",
    refs=["2026-06/q13"],
)
def flywheel_energy_density(sigma, rho, K):
    r = Result()
    e = K * sigma * 1e6 / (rho * 1000)
    r.step("Energy density", rf"\frac{{E}}{{m}} = K\frac{{\sigma}}{{\rho}} = {L(K)}\cdot\frac{{{L(sigma * 1e6)}}}{{{L(rho * 1000)}}} = {L(e)}\,\mathrm{{J/kg}} = {L(e / 1e6)}\,\mathrm{{MJ/kg}}")
    r.value("e", "energy density", e / 1e6, "MJ/kg")
    return r


@solver(
    "rotation.rolling", "rotation", "Rolling without slipping down an incline",
    [
        Input("c", "I = c·m·R², c = (sphere 2/5, cylinder 1/2, hoop 1)", "", 0.4),
        Input("angle", "Incline angle", "deg", 30.0),
        Input("h", "Height dropped (for final speed)", "m", 1.0),
        Input("g", "Gravitational acceleration", "m/s^2", G_ACCEL),
    ],
    description="a = g sinθ/(1+c), v = √(2gh/(1+c)). Static friction does no work while rolling.",
)
def rolling(c, angle, h, g):
    r = Result()
    a = g * math.sin(math.radians(angle)) / (1 + c)
    v = math.sqrt(2 * g * h / (1 + c))
    r.step("Acceleration", rf"a = \frac{{g\sin\theta}}{{1+c}} = {L(a)}\,\mathrm{{m/s^2}}")
    r.step("Energy", rf"mgh = \tfrac12 m v^2 (1 + c) \Rightarrow v = {L(v)}\,\mathrm{{m/s}}")
    r.value("a", "acceleration", a, "m/s^2")
    r.value("v", "speed at bottom", v, "m/s")
    return r


@solver(
    "rotation.torque_zero_time", "rotation", "When is the torque zero? θ(t) polynomial",
    [Input("theta", "θ(t) expression (use t)", "", "3*t^3 - 2*t^2", kind="expr")],
    description="τ = Iα with α = d²θ/dt². Torque is zero where α(t) = 0.",
    refs=["2020-05/q14"],
)
def torque_zero_time(theta):
    from ..core.mc_match import parse_symbolic

    t = sp.Symbol("t", positive=True)
    th = parse_symbolic(theta, {"t": t})
    w, a = sp.diff(th, t), sp.diff(th, t, 2)
    roots = [x for x in sp.solve(sp.Eq(a, 0), t) if x.is_real and x > 0]
    r = Result()
    r.step("Derivatives", rf"\omega = {sp.latex(w)},\quad \alpha = {sp.latex(a)}")
    r.step("α = 0", r"t = " + r",\; ".join(sp.latex(x) for x in roots))
    if roots:
        r.value("t", "time with zero torque", float(roots[0]) if len(roots) == 1 else [float(x) for x in roots], "s")
    return r


CONFIG_COLUMNS = [
    {"name": "label", "label": "Label", "kind": "text"},
    {"name": "distances", "label": "Distances of the point masses from the axis (in r)", "kind": "text"},
    {"name": "m", "label": "Mass of each (in m)", "kind": "number"},
]


@solver(
    "rotation.compare_configurations", "rotation", "Compare moments of inertia of point-mass configurations",
    [
        Input("configs", "Configurations", kind="table", columns=CONFIG_COLUMNS, default=[
            {"label": "A", "distances": "1, 1, 1, 1", "m": 1},
            {"label": "B", "distances": "1, 1, 1", "m": 1},
            {"label": "C", "distances": "2", "m": 1},
            {"label": "D", "distances": "3/2, 3/2", "m": 1},
        ]),
    ],
    description="""
I = Σ mᵢ rᵢ² for point masses on massless rods. Distances may be fractions (3/2). Results are named
I_A, I_B, … so statements like "I_A > I_B" can be checked automatically.
""",
    refs=["2026-06/q11"],
)
def compare_configurations(configs):
    r = Result()
    rows = []
    for c in configs:
        ds = [sp.nsimplify(d.strip()) for d in str(c["distances"]).split(",") if d.strip()]
        m = sp.nsimplify(c["m"] or 1)
        I = sum(m * d ** 2 for d in ds)
        rows.append([c["label"], ", ".join(str(d) for d in ds), str(I)])
        r.step(f"Configuration {c['label']}", rf"I_{{{c['label']}}} = " + " + ".join(rf"m({sp.latex(d)}r)^2" for d in ds) + rf" = {sp.latex(I)}\,mr^2")
        r.value(f"I_{c['label']}", f"I_{c['label']} (in m r²)", float(I))
    r.table("Moments of inertia", ["config", "distances [r]", "I [m r²]"], rows)
    return r
