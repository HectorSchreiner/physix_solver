"""Thermodynamics: ideal-gas process chains, heat conduction, engines."""

from __future__ import annotations

import math

from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import R_GAS

GASES = {"monatomic (Cv = 3/2 R)": 1.5, "diatomic (Cv = 5/2 R)": 2.5, "polyatomic (Cv = 3R)": 3.0}
PROCESSES = ["isobaric", "isochoric", "isothermal", "adiabatic", "linear (straight line in pV)"]

STEP_COLUMNS = [
    {"name": "process", "label": "Process", "kind": "choice", "choices": PROCESSES},
    {"name": "V", "label": "End V (e.g. 2.5 L)", "kind": "number", "unit": "m^3"},
    {"name": "p", "label": "End p (e.g. 1 atm)", "kind": "number", "unit": "Pa"},
    {"name": "T", "label": "End T (e.g. 120 °C)", "kind": "number", "unit": "K"},
    {"name": "to_state", "label": "…or back to state", "kind": "text"},
]


def _close(a: float, b: float) -> bool:
    return math.isclose(a, b, rel_tol=1e-2, abs_tol=1e-12)  # exam data is rounded


@solver(
    "thermo.process_chain", "thermo", "Ideal-gas process chain / cycle",
    [
        Input("n", "Amount of gas", "mol", 1.0),
        Input("gas", "Gas type", "", "monatomic (Cv = 3/2 R)", kind="choice", choices=list(GASES)),
        Input("p1", "Initial pressure (give two of p, V, T)", "Pa", optional=True),
        Input("V1", "Initial volume", "m^3", "1.2 L", optional=True),
        Input("T1", "Initial temperature", "K", "230 degC", optional=True),
        Input("steps", "Processes in order", kind="table", columns=STEP_COLUMNS, default=[
            {"process": "isothermal", "V": "1.8 L", "p": "", "T": "", "to_state": ""},
            {"process": "isochoric", "V": "", "p": "", "T": "111 degC", "to_state": ""},
            {"process": "adiabatic", "V": "", "p": "", "T": "", "to_state": "a"},
        ]),
    ],
    description="""
States are labelled a, b, c, … For each process give ONE end quantity (V, p or T), or the label of an
earlier state to return to (closing a cycle). Linear processes need both end p and V (or a state label).
Gives W (by the gas), Q (into the gas), ΔU and ΔS for every step, the net work, efficiency and the
Carnot efficiency between T_min and T_max.
""",
    refs=["2017-05/q14", "2017-08/q13", "2019-05/q17", "2019-05/q18", "2019-05/q19", "2020-05/q16", "2020-05/q17", "2020-05/q18"],
)
def process_chain(n, gas, p1, V1, T1, steps):
    r = Result()
    cv = GASES[gas] * R_GAS
    cp = cv + R_GAS
    gamma = cp / cv
    nR = n * R_GAS
    if [p1, V1, T1].count(None) != 1:
        raise ValueError("give exactly two of the initial p, V and T")
    if p1 is None:
        p1 = nR * T1 / V1
    elif V1 is None:
        V1 = nR * T1 / p1
    elif T1 is None:
        T1 = p1 * V1 / nR
    r.step("Gas constants", rf"C_V = {L(cv)},\; C_p = {L(cp)}\;\mathrm{{J/(mol\,K)}},\; \gamma = {L(gamma)}")
    r.step("State a from pV = nRT", rf"p_a = {L(p1)}\,\mathrm{{Pa}},\; V_a = {L(V1)}\,\mathrm{{m^3}},\; T_a = {L(T1)}\,\mathrm{{K}}")
    states = [("a", p1, V1, T1)]
    procs = []
    for i, s in enumerate(steps):
        label = chr(ord("a") + i + 1)
        _, p, V, T = states[-1]
        kind = s["process"]
        V2, p2, T2 = s.get("V"), s.get("p"), s.get("T")
        back = (s.get("to_state") or "").strip()
        if back:
            match = [st for st in states if st[0] == back]
            if not match:
                raise ValueError(f"unknown state '{back}'")
            _, p2, V2, T2 = match[0]
            label = back
        if not back and V2 is None and p2 is None and T2 is None:
            raise ValueError(f"step {i + 1}: give an end quantity (V, p or T) or a state label")
        if kind == "isobaric":
            p2 = p
            if V2 is None:
                V2 = V * T2 / T
            T2 = p2 * V2 / nR
            W, dU = p * (V2 - V), n * cv * (T2 - T)
            Q, dS = n * cp * (T2 - T), n * cp * math.log(T2 / T)
        elif kind == "isochoric":
            V2 = V
            if T2 is None:
                T2 = p2 * V / nR
            p2 = nR * T2 / V
            W, dU = 0.0, n * cv * (T2 - T)
            Q, dS = dU, n * cv * math.log(T2 / T)
        elif kind == "isothermal":
            T2 = T
            if V2 is None:
                V2 = nR * T / p2
            p2 = nR * T / V2
            W = nR * T * math.log(V2 / V)
            dU, Q, dS = 0.0, W, nR * math.log(V2 / V)
        elif kind == "adiabatic":
            if back:
                pass
            elif V2 is not None:
                T2 = T * (V / V2) ** (gamma - 1)
            elif T2 is not None:
                V2 = V * (T / T2) ** (1 / (gamma - 1))
            elif p2 is not None:
                V2 = V * (p / p2) ** (1 / gamma)
                T2 = p2 * V2 / nR
            else:
                raise ValueError(f"step {i + 1}: give an end quantity")
            p2 = nR * T2 / V2
            dU = n * cv * (T2 - T)
            W, Q, dS = -dU, 0.0, 0.0
            if back and not _close(T * V ** (gamma - 1), T2 * V2 ** (gamma - 1)):
                r.warn(f"Step {i + 1}: TV^(γ−1) differs between the end points – not a true adiabat with these states.")
        else:  # linear
            if p2 is None or V2 is None:
                raise ValueError(f"step {i + 1}: a linear process needs end p and V (or a state)")
            T2 = p2 * V2 / nR
            W = 0.5 * (p + p2) * (V2 - V)
            dU = n * cv * (T2 - T)
            Q, dS = dU + W, n * cv * math.log(T2 / T) + nR * math.log(V2 / V)
        if back and not (_close(p2, nR * T2 / V2)):
            r.warn(f"Step {i + 1}: inconsistent state '{back}'.")
        states.append((label, p2, V2, T2))
        procs.append([f"{states[-2][0]}→{label}", kind, W, Q, dU, dS, f"{states[-2][0]}{label}"])
        r.step(f"{states[-2][0]} → {label}: {kind}",
               rf"p = {L(p2)}\,\mathrm{{Pa}},\; V = {L(V2)}\,\mathrm{{m^3}},\; T = {L(T2)}\,\mathrm{{K}}\;({L(T2 - 273.15)}\,^\circ\mathrm{{C}}),\quad "
               rf"W = {L(W)},\; Q = {L(Q)},\; \Delta U = {L(dU)}\,\mathrm{{J}},\; \Delta S = {L(dS)}\,\mathrm{{J/K}}")
    r.table("States", ["state", "p [Pa]", "V [L]", "T [K]", "T [°C]"],
            [[s[0], s[1], s[2] * 1000, s[3], s[3] - 273.15] for s in states])
    r.table("Processes", ["process", "type", "W by gas [J]", "Q into gas [J]", "ΔU [J]", "ΔS [J/K]"], [p[:6] for p in procs])
    W_net = sum(p[2] for p in procs)
    Q_in = sum(p[3] for p in procs if p[3] > 0)
    Q_out = sum(p[3] for p in procs if p[3] < 0)
    Ts = [s[3] for s in states]
    r.step("Totals", rf"W_{{net}} = {L(W_net)}\,\mathrm{{J}},\; Q_{{in}} = {L(Q_in)},\; Q_{{out}} = {L(Q_out)}\,\mathrm{{J}},\; \Delta S_{{tot}} = {L(sum(p[5] for p in procs))}\,\mathrm{{J/K}}")
    for st in states[1:]:
        r.value(f"T_{st[0]}", f"temperature in {st[0]}", st[3], "K")
        r.value(f"p_{st[0]}", f"pressure in {st[0]}", st[1], "Pa")
        r.value(f"V_{st[0]}", f"volume in {st[0]}", st[2], "m^3")
    for pr in procs:  # names like W_ab, Q_bc, dS_ca
        r.value(f"W_{pr[6]}", f"work by gas {pr[0]}", pr[2], "J")
        r.value(f"Q_{pr[6]}", f"heat into gas {pr[0]}", pr[3], "J")
        r.value(f"dU_{pr[6]}", f"ΔU {pr[0]}", pr[4], "J")
        r.value(f"dS_{pr[6]}", f"entropy change {pr[0]}", pr[5], "J/K")
    r.value("W_net", "net work by gas", W_net, "J")
    r.value("dS_total", "total entropy change", sum(p[5] for p in procs), "J/K")
    if Q_in > 0:
        r.value("efficiency", "efficiency W_net/Q_in", W_net / Q_in)
    eta_c = 1 - min(Ts) / max(Ts)
    r.step("Carnot efficiency between T_min and T_max", rf"\eta_C = 1 - \frac{{T_{{min}}}}{{T_{{max}}}} = 1 - \frac{{{L(min(Ts))}}}{{{L(max(Ts))}}} = {L(eta_c)}")
    r.value("eta_carnot", "Carnot efficiency", eta_c)
    return r


@solver(
    "thermo.ideal_gas", "thermo", "Ideal gas law pV = nRT",
    [
        Input("p", "Pressure", "Pa", optional=True),
        Input("V", "Volume", "m^3", "2.50 L", optional=True),
        Input("n", "Amount", "mol", 1.5, optional=True),
        Input("T", "Temperature", "K", "120 degC", optional=True),
    ],
    description="Leave exactly one empty. Units like '2.5 L', '1 atm', '120 degC' are converted.",
    refs=["2017-08/q13"],
)
def ideal_gas(p, V, n, T):
    r = Result()
    missing = [k for k, v in {"p": p, "V": V, "n": n, "T": T}.items() if v is None]
    if len(missing) != 1:
        raise ValueError("leave exactly one quantity empty")
    m = missing[0]
    if m == "p":
        p = n * R_GAS * T / V
    elif m == "V":
        V = n * R_GAS * T / p
    elif m == "n":
        n = p * V / (R_GAS * T)
    else:
        T = p * V / (n * R_GAS)
    r.step("pV = nRT", rf"p = {L(p)}\,\mathrm{{Pa}},\; V = {L(V)}\,\mathrm{{m^3}},\; n = {L(n)}\,\mathrm{{mol}},\; T = {L(T)}\,\mathrm{{K}}")
    r.value(m, {"p": "pressure", "V": "volume", "n": "amount", "T": "temperature"}[m], {"p": p, "V": V, "n": n, "T": T}[m],
            {"p": "Pa", "V": "m^3", "n": "mol", "T": "K"}[m])
    return r


LAYER_COLUMNS = [
    {"name": "k", "label": "Conductivity k [W/(m K)]", "kind": "number", "unit": "W/(m*K)"},
    {"name": "L", "label": "Length [m]", "kind": "number", "unit": "m"},
]


@solver(
    "thermo.conduction_series", "thermo", "Heat conduction through layers in series",
    [
        Input("layers", "Layers (from hot to cold)", kind="table", columns=LAYER_COLUMNS, default=[
            {"k": 220, "L": 0.50}, {"k": 386, "L": 0.40},
        ]),
        Input("A", "Cross-section area", "m^2", "5 cm^2"),
        Input("T_hot", "Hot end temperature", "K", "25 degC"),
        Input("T_cold", "Cold end temperature", "K", 77),
        Input("time", "Duration (optional)", "s", optional=True),
        Input("L_latent", "Latent heat of a substance absorbing the heat (optional)", "J/kg", optional=True),
    ],
    description="Thermal resistances add: R = Σ Lᵢ/(kᵢA); H = ΔT/R. Optionally the mass evaporated m = H t / L.",
    refs=["2017-05/q13"],
)
def conduction_series(layers, A, T_hot, T_cold, time=None, L_latent=None):
    r = Result()
    Rs = [ly["L"] / (ly["k"] * A) for ly in layers]
    Rt = sum(Rs)
    H = (T_hot - T_cold) / Rt
    r.step("Thermal resistances", r"R_i = \frac{L_i}{k_iA}:\; " + r",\; ".join(L(x) for x in Rs) + rf"\;\mathrm{{K/W}},\quad R = {L(Rt)}")
    r.step("Heat current", rf"H = \frac{{T_H - T_C}}{{R}} = \frac{{{L(T_hot - T_cold)}}}{{{L(Rt)}}} = {L(H)}\,\mathrm{{W}}")
    T = T_hot
    temps = []
    for i, Ri in enumerate(Rs[:-1]):
        T -= H * Ri
        temps.append(T)
    if temps:
        r.step("Interface temperatures", r",\; ".join(rf"{L(t)}\,\mathrm{{K}}" for t in temps))
    r.value("H", "heat current", H, "W")
    if time is not None:
        Q = H * time
        r.step("Heat in the given time", rf"Q = H t = {L(Q)}\,\mathrm{{J}}")
        r.value("Q", "heat transferred", Q, "J")
        if L_latent is not None:
            m = Q / L_latent
            r.step("Mass changing phase", rf"m = Q/L = {L(m)}\,\mathrm{{kg}}")
            r.value("m", "mass evaporated/melted", m, "kg")
    return r


@solver(
    "thermo.carnot", "thermo", "Heat engine / refrigerator efficiency",
    [
        Input("T_h", "Hot reservoir", "K", 500),
        Input("T_c", "Cold reservoir", "K", 300),
        Input("Q_h", "Heat from hot reservoir (optional)", "J", optional=True),
    ],
    description="η_Carnot = 1 − T_C/T_H, COP_refrigerator = T_C/(T_H − T_C).",
)
def carnot(T_h, T_c, Q_h=None):
    r = Result()
    eta = 1 - T_c / T_h
    r.step("Carnot efficiency", rf"\eta = 1 - \frac{{T_C}}{{T_H}} = {L(eta)}")
    r.step("Refrigerator COP", rf"K = \frac{{T_C}}{{T_H - T_C}} = {L(T_c / (T_h - T_c))}")
    r.value("eta", "Carnot efficiency", eta)
    r.value("cop", "refrigerator COP", T_c / (T_h - T_c))
    if Q_h is not None:
        r.value("W", "maximum work", eta * Q_h, "J")
    return r
