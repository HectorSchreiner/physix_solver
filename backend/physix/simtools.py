"""Solvers behind the visual tools (Værktøjer › Simuleringer) that find unknowns.

Each takes raw text with units, as the student types it ("2,0 atm", "55,1 L"), and returns SI numbers.
Everything is deterministic: closed formulas, propagation of known values, and SymPy for small systems.

- cycle():       states and processes of an ideal gas (pV diagram) → p, V, T, W, Q, ΔE, ΔS per process
- projectile():  motion with constant acceleration (gravity and/or a uniform electric field)
- machines():    heat engines, refrigerators and heat pumps, alone or coupled
- ratio():       how the answer of a formula scales when the inputs are multiplied by factors
- uncertainty(): relative uncertainty of a formula's answer from the inputs' relative uncertainties
"""

from __future__ import annotations

import math
import re

import sympy as sp
from sympy.parsing.sympy_parser import parse_expr

from .calc import CalcError
from .core.units import R_GAS, parse_quantity

G = 9.82  # DTU convention


def _num(raw: str | None, unit: str, label: str, delta: bool = False) -> float | None:
    """Parse an optional field; blank means unknown."""
    text = (raw or "").strip()
    if not text:
        return None
    try:
        return parse_quantity(text, unit, delta=delta)
    except Exception as exc:  # noqa: BLE001 - pint errors become a Danish message
        raise CalcError(f"Kunne ikke læse '{text}' som {label} – skriv et tal, evt. med enhed ({unit}).") from exc


# ------------------------------------------------------------------------------------------------- cycle

GAS_CV = {"mono": 1.5, "di": 2.5, "poly": 3.0}  # C_V / R
KINDS = {"isobar", "isokor", "isoterm", "adiabat", "linear"}


def cycle(gas: dict, n_raw: str, states: list[dict], processes: list[dict]) -> dict:
    """Solve an ideal-gas path. `states`: [{id, p, V, T}] raw text; `processes`: [{a, b, kind}]."""
    if gas.get("kind") == "gamma":
        gamma = _num(gas.get("gamma"), "", "γ")
        if not gamma or gamma <= 1:
            raise CalcError("γ skal være større end 1 (luft: 1,4, enatomig: 5/3).")
        cv = 1 / (gamma - 1)
    else:
        cv = GAS_CV.get(gas.get("kind", "mono"), 1.5)
        gamma = (cv + 1) / cv
    n = _num(n_raw, "mol", "stofmængde")
    ids = [s["id"] for s in states]
    if len(set(ids)) != len(ids):
        raise CalcError("To tilstande har samme navn.")
    val: dict[tuple[str, str], float] = {}
    how: dict[tuple[str, str], str] = {}
    for s in states:
        for var, unit, label in (("p", "Pa", "tryk"), ("V", "m^3", "volumen"), ("T", "K", "temperatur")):
            x = _num(s.get(var), unit, f"{label} i {s['id']}")
            if x is not None:
                if x <= 0:
                    raise CalcError(f"{label.capitalize()} i {s['id']} skal være positiv (temperatur i kelvin).")
                val[(s["id"], var)] = x
                how[(s["id"], var)] = "givet"
    procs = []
    for pr in processes:
        if pr.get("a") not in ids or pr.get("b") not in ids or pr.get("kind") not in KINDS:
            raise CalcError("En proces mangler start, slut eller type.")
        procs.append((pr["a"], pr["b"], pr["kind"]))

    def get(s, v):
        return val.get((s, v))

    def put(s, v, x, why):
        if (s, v) not in val and x is not None and math.isfinite(x) and x > 0:
            val[(s, v)] = x
            how[(s, v)] = why
            return True
        return False

    def rel4(a, b, fa, fb, solve_for, why):
        """fa(sa) = fb(sb) style relation handled by the caller; kept for readability."""

    # propagate until nothing changes
    for _ in range(60):
        changed = False
        nr = n * R_GAS if n else None
        if n is None:  # n from a complete state
            for s in ids:
                p, V, T = get(s, "p"), get(s, "V"), get(s, "T")
                if p and V and T:
                    n = p * V / (R_GAS * T)
                    nr = n * R_GAS
                    changed = True
                    break
        for s in ids:
            p, V, T = get(s, "p"), get(s, "V"), get(s, "T")
            if nr:
                if p and V and not T:
                    changed |= put(s, "T", p * V / nr, "idealgasloven")
                elif p and T and not V:
                    changed |= put(s, "V", nr * T / p, "idealgasloven")
                elif V and T and not p:
                    changed |= put(s, "p", nr * T / V, "idealgasloven")
        # combined gas law between two states (closed system, n unknown is fine)
        for s in ids:
            ps, Vs, Ts = get(s, "p"), get(s, "V"), get(s, "T")
            if not (ps and Vs and Ts):
                continue
            k = ps * Vs / Ts
            for o in ids:
                p, V, T = get(o, "p"), get(o, "V"), get(o, "T")
                if p and V and not T:
                    changed |= put(o, "T", p * V / k, f"pV/T som i {s}")
                elif p and T and not V:
                    changed |= put(o, "V", k * T / p, f"pV/T som i {s}")
                elif V and T and not p:
                    changed |= put(o, "p", k * T / V, f"pV/T som i {s}")
        for a, b, kind in procs:
            for x, y in ((a, b), (b, a)):
                why = f"{kind} {a}→{b}"
                if kind == "isobar" and get(x, "p"):
                    changed |= put(y, "p", get(x, "p"), why)
                if kind == "isokor" and get(x, "V"):
                    changed |= put(y, "V", get(x, "V"), why)
                if kind == "isoterm":
                    if get(x, "T"):
                        changed |= put(y, "T", get(x, "T"), why)
                    if get(x, "p") and get(x, "V"):
                        c = get(x, "p") * get(x, "V")
                        if get(y, "p") and not get(y, "V"):
                            changed |= put(y, "V", c / get(y, "p"), why)
                        if get(y, "V") and not get(y, "p"):
                            changed |= put(y, "p", c / get(y, "V"), why)
                if kind == "adiabat":
                    px, Vx, Tx = get(x, "p"), get(x, "V"), get(x, "T")
                    py, Vy, Ty = get(y, "p"), get(y, "V"), get(y, "T")
                    if px and Vx:  # pV^γ
                        c = px * Vx**gamma
                        if Vy and not py:
                            changed |= put(y, "p", c / Vy**gamma, why)
                        if py and not Vy:
                            changed |= put(y, "V", (c / py) ** (1 / gamma), why)
                    if Tx and Vx:  # TV^(γ-1)
                        c = Tx * Vx ** (gamma - 1)
                        if Vy and not Ty:
                            changed |= put(y, "T", c / Vy ** (gamma - 1), why)
                        if Ty and not Vy:
                            changed |= put(y, "V", (c / Ty) ** (1 / (gamma - 1)), why)
                    if Tx and px:  # T^γ p^(1-γ)
                        c = Tx**gamma * px ** (1 - gamma)
                        if py and not Ty:
                            changed |= put(y, "T", (c / py ** (1 - gamma)) ** (1 / gamma), why)
                        if Ty and not py:
                            changed |= put(y, "p", (c / Ty**gamma) ** (1 / (1 - gamma)), why)
        if not changed:
            break
    nr = n * R_GAS if n else None

    def pv(s):
        p, V = get(s, "p"), get(s, "V")
        if p and V:
            return p * V
        if nr and get(s, "T"):
            return nr * get(s, "T")
        return None

    def nr_from(s):  # nR, from n or from a complete state
        if nr:
            return nr
        p, V, T = get(s, "p"), get(s, "V"), get(s, "T")
        return p * V / T if p and V and T else None

    out_procs = []
    for a, b, kind in procs:
        pva, pvb = pv(a), pv(b)
        dE = cv * (pvb - pva) if pva is not None and pvb is not None else None
        W = None
        Va, Vb, pa, pb = get(a, "V"), get(b, "V"), get(a, "p"), get(b, "p")
        if kind == "isokor":
            W = 0.0
        elif kind == "isobar":
            W = pa * (Vb - Va) if pa and Va and Vb else (pvb - pva if pva is not None and pvb is not None else None)
        elif kind == "isoterm":
            if pva is not None and Va and Vb:
                W = pva * math.log(Vb / Va)
            elif pva is not None and pa and pb:
                W = pva * math.log(pa / pb)
            dE = 0.0
        elif kind == "adiabat":
            W = -dE if dE is not None else None
        elif kind == "linear":
            W = (pa + pb) / 2 * (Vb - Va) if pa and pb and Va and Vb else None
        Q = 0.0 if kind == "adiabat" else (dE + W if dE is not None and W is not None else None)
        dS = None
        if kind == "adiabat":
            dS = 0.0
        else:
            k = nr_from(a) or nr_from(b)
            Ta, Tb = get(a, "T"), get(b, "T")
            if k and Ta and Tb and Va and Vb:
                dS = k * (cv * math.log(Tb / Ta) + math.log(Vb / Va))
            elif k and Ta and Tb and pa and pb:
                dS = k * ((cv + 1) * math.log(Tb / Ta) - math.log(pb / pa))
        out_procs.append({"a": a, "b": b, "kind": kind, "W": W, "Q": Q, "dE": dE, "dS": dS})

    # totals and the cycle's character
    closed = bool(procs) and procs[0][0] == procs[-1][1]
    tot = {}
    known = [p for p in out_procs if p["W"] is not None and p["Q"] is not None]
    if len(known) == len(out_procs) and out_procs:
        W = sum(p["W"] for p in out_procs)
        q_in = sum(p["Q"] for p in out_procs if p["Q"] > 0)
        q_out = -sum(p["Q"] for p in out_procs if p["Q"] < 0)
        tot = {"W": W, "Q": sum(p["Q"] for p in out_procs), "Q_in": q_in, "Q_out": q_out}
        if all(p["dE"] is not None for p in out_procs):
            tot["dE"] = sum(p["dE"] for p in out_procs)
        if all(p["dS"] is not None for p in out_procs):
            tot["dS"] = sum(p["dS"] for p in out_procs)
        if closed and q_in > 0:
            if W > 0:
                tot["machine"] = "motor"
                tot["e"] = W / q_in
            elif W < 0:
                tot["machine"] = "køleskab/varmepumpe"
                tot["K_R"] = q_in / -W
                tot["K_P"] = q_out / -W
    temps = [get(s, "T") for s in ids if get(s, "T")]
    if len(temps) >= 2:
        tot["T_max"], tot["T_min"] = max(temps), min(temps)
        tot["e_carnot"] = 1 - min(temps) / max(temps)

    curves = _cycle_curves(procs, val, gamma, cv, nr_from)
    return {
        "gamma": gamma, "cv": cv, "n": n,
        "states": [{"id": s, **{v: get(s, v) for v in ("p", "V", "T")},
                    "how": {v: how.get((s, v)) for v in ("p", "V", "T")}} for s in ids],
        "processes": out_procs, "totals": tot, "closed": closed, "curves": curves,
    }


def _cycle_curves(procs, val, gamma, cv, nr_from) -> list[dict]:
    """Points along each process for the pV, TV and TS diagrams (S = 0 in the first state)."""
    def g(s, v):
        return val.get((s, v))

    S: dict[str, float] = {}
    if procs:
        S[procs[0][0]] = 0.0
    curves = []
    for a, b, kind in procs:
        pa, Va, pb, Vb = g(a, "p"), g(a, "V"), g(b, "p"), g(b, "V")
        if not (pa and Va and pb and Vb):
            curves.append({"a": a, "b": b, "points": []})
            continue
        k = nr_from(a) or nr_from(b)
        pts = []
        for i in range(41):
            f = i / 40
            if kind == "isokor":
                V, p = Va, pa + (pb - pa) * f
            else:
                V = Va + (Vb - Va) * f
                if kind == "isobar":
                    p = pa
                elif kind == "isoterm":
                    p = pa * Va / V
                elif kind == "adiabat":
                    p = pa * (Va / V) ** gamma
                else:
                    p = pa + (pb - pa) * f
            T = p * V / k if k else None
            pts.append({"V": V, "p": p, "T": T})
        if k and a in S:
            Ta = pa * Va / k
            for pt in pts:
                pt["S"] = S[a] + k * (cv * math.log(pt["T"] / Ta) + math.log(pt["V"] / Va))
            if b not in S:
                S[b] = pts[-1]["S"]
        curves.append({"a": a, "b": b, "points": pts})
    return curves


# ------------------------------------------------------------------------------------------- projectile

def projectile(inp: dict) -> dict:
    """Constant acceleration in 2D: launch from height h0 with speed v0 at angle θ (above horizontal).

    Vertical acceleration a (positive up) is −g (gravity on) plus qE/m (uniform vertical field, E positive
    up). Unknowns are whatever is left blank; the system is solved with SymPy and the physical roots kept.
    """
    grav = bool(inp.get("gravity", True))
    field = bool(inp.get("field", False))
    spec = [
        ("v0", "m/s", "startfart"), ("theta", "rad", "vinkel"), ("h0", "m", "starthøjde"), ("h1", "m", "sluthøjde"),
        ("t", "s", "tid"), ("R", "m", "vandret afstand"), ("v1", "m/s", "slutfart"), ("a", "m/s^2", "acceleration"),
        ("H", "m", "største højde"),
    ]
    if field:
        spec += [("q", "C", "ladning"), ("m", "kg", "masse"), ("E", "V/m", "felt")]
    syms = {k: sp.Symbol(k, real=True) for k, _, _ in spec}
    vx, vy = sp.symbols("vx vy", real=True)
    known: dict[str, float] = {}
    for k, unit, label in spec:
        x = _num(inp.get(k), unit, label)
        if x is not None:
            known[k] = x
    if "h0" not in known:
        known["h0"] = 0.0
    if "theta" in known and not -math.pi / 2 <= known["theta"] <= math.pi / 2:
        raise CalcError("Vinklen skal ligge mellem −90° og 90° (skriv ° for grader).")
    v0, th, h0, h1, t, Rr, v1, a, H = (syms[k] for k in ("v0", "theta", "h0", "h1", "t", "R", "v1", "a", "H"))
    eqs = [Rr - vx * t, h1 - h0 - vy * t - a * t**2 / 2, v1**2 - vx**2 - (vy + a * t) ** 2]
    if "theta" in known:
        eqs += [vx - v0 * sp.cos(th), vy - v0 * sp.sin(th)]
    else:
        eqs += [v0**2 - vx**2 - vy**2]
    if field:
        q, m, E = syms["q"], syms["m"], syms["E"]
        eqs.append(m * a + (G * m if grav else 0) - q * E)
    elif grav and "a" not in known:
        known["a"] = -G
    use_H = "H" in known
    if use_H:
        eqs.append(2 * a * (H - h0) + vy**2)
    subs = {syms[k]: (sp.Float(v) if k != "theta" else _exact_angle(v)) for k, v in known.items()}
    eqs = [sp.simplify(e.subs(subs)) for e in eqs]
    eqs = [e for e in eqs if e != 0]
    unknowns = sorted({s for e in eqs for s in e.free_symbols}, key=str)
    if len(unknowns) > len(eqs):
        missing = len(unknowns) - len(eqs)
        raise CalcError(f"Der mangler {missing} oplysning{'er' if missing > 1 else ''} for at regne resten ud.")
    try:
        sols = sp.solve(eqs, unknowns, dict=True)
    except NotImplementedError as exc:
        raise CalcError("Kombinationen kan ikke løses direkte – prøv at give en anden størrelse.") from exc
    good = []
    for s in sols:
        vals = {str(k): complex(sp.N(v)) for k, v in s.items()}
        if any(abs(z.imag) > 1e-9 * max(1, abs(z.real)) for z in vals.values()):
            continue
        r = {k: z.real for k, z in vals.items()}
        full = {**known, **r}
        if full.get("t", 1) < -1e-12 or full.get("v0", 1) < -1e-12 or full.get("v1", 1) < -1e-12:
            continue
        if field and full.get("m", 1) <= 0:
            continue
        vxv, vyv = full.get("vx"), full.get("vy")
        if vxv is not None and vxv < -1e-12:
            continue
        good.append(full)
    if any(g["t"] > 1e-9 for g in good):  # drop the trivial "it is still at the start" root
        good = [g for g in good if g["t"] > 1e-9]
    if not good:
        raise CalcError("Ingen fysisk løsning med de tal – tjek fortegn (opad er positivt) og enheder.")
    out = []
    for full in good:
        vxv, vyv = full["vx"], full["vy"]
        full.setdefault("v0", math.hypot(vxv, vyv))
        full.setdefault("theta", math.atan2(vyv, vxv))
        acc = full["a"]
        if "H" not in full:
            full["H"] = full["h0"] + (vyv**2 / (-2 * acc) if acc < 0 and vyv > 0 else 0.0)
        tt = full["t"]
        full["v1x"], full["v1y"] = vxv, vyv + acc * tt
        full["angle1"] = math.atan2(full["v1y"], full["v1x"])
        pts = [{"x": vxv * tt * i / 60, "y": full["h0"] + vyv * tt * i / 60 + acc * (tt * i / 60) ** 2 / 2}
               for i in range(61)]
        out.append({"values": full, "path": pts})
    out.sort(key=lambda s: (s["values"]["t"], s["values"]["theta"]))
    return {"solutions": out, "unknowns": [str(u) for u in unknowns]}


def _exact_angle(rad: float):
    k = rad / math.pi * 12
    return sp.pi * sp.Rational(round(k), 12) if abs(k - round(k)) < 1e-9 else sp.Float(rad)


# --------------------------------------------------------------------------------------------- machines

def machines(items: list[dict], coupled: bool) -> dict:
    """Heat engines (motor), refrigerators (koeleskab) and heat pumps (varmepumpe), as magnitudes.

    With `coupled`, machine i+1 takes in the heat machine i gives off at its cold side (Q_c,i = Q_h,i+1)
    at the same temperature (T_c,i = T_h,i+1) – a combined engine.
    """
    if not items:
        raise CalcError("Tilføj mindst én maskine.")
    ms = []
    for i, it in enumerate(items, 1):
        kind = it.get("kind", "motor")
        m = {"kind": kind}
        for var, unit, label in (("Qh", "J", "Q_h"), ("Qc", "J", "Q_c"), ("W", "J", "W"),
                                 ("Th", "K", "T_h"), ("Tc", "K", "T_c"), ("perf", "", "e/K")):
            m[var] = _num(it.get(var), unit, f"{label} for maskine {i}")
        ms.append(m)
    for _ in range(30):
        changed = False

        def put(m, k, x):
            nonlocal changed
            if m[k] is None and x is not None and math.isfinite(x):
                m[k] = x
                changed = True

        for i, m in enumerate(ms):
            Qh, Qc, W, perf = m["Qh"], m["Qc"], m["W"], m["perf"]
            if Qh is not None and Qc is not None:
                put(m, "W", Qh - Qc)
            if Qh is not None and W is not None:
                put(m, "Qc", Qh - W)
            if Qc is not None and W is not None:
                put(m, "Qh", Qc + W)
            Qh, Qc, W = m["Qh"], m["Qc"], m["W"]
            if m["kind"] == "motor":
                if W is not None and Qh:
                    put(m, "perf", W / Qh)
                if perf is not None and Qh is not None:
                    put(m, "W", perf * Qh)
                if perf and W is not None:
                    put(m, "Qh", W / perf)
            elif m["kind"] == "koeleskab":
                if Qc is not None and W:
                    put(m, "perf", Qc / W)
                if perf is not None and W is not None:
                    put(m, "Qc", perf * W)
                if perf and Qc is not None:
                    put(m, "W", Qc / perf)
            else:  # varmepumpe
                if Qh is not None and W:
                    put(m, "perf", Qh / W)
                if perf is not None and W is not None:
                    put(m, "Qh", perf * W)
                if perf and Qh is not None:
                    put(m, "W", Qh / perf)
            if coupled and i + 1 < len(ms):
                nxt = ms[i + 1]
                put(nxt, "Qh", m["Qc"])
                put(m, "Qc", nxt["Qh"])
                put(nxt, "Th", m["Tc"])
                put(m, "Tc", nxt["Th"])
        if not changed:
            break
    out = []
    for m in ms:
        Th, Tc = m["Th"], m["Tc"]
        r = dict(m)
        if Th and Tc and Th > Tc:
            carnot = {"motor": 1 - Tc / Th, "koeleskab": Tc / (Th - Tc), "varmepumpe": Th / (Th - Tc)}[m["kind"]]
            r["carnot"] = carnot
        if m["Qh"] is not None and m["Qc"] is not None and Th and Tc:
            sign = -1 if m["kind"] == "motor" else 1
            r["dS"] = sign * (m["Qh"] / Th - m["Qc"] / Tc)
        verdict = None
        if m["W"] is not None and m["W"] < -1e-9:
            verdict = "umulig: arbejdet bliver negativt (1. hovedsætning)"
        elif r.get("dS") is not None:
            if r["dS"] < -1e-9 * max(1, abs(m["Qh"] or 1)):
                verdict = "umulig: entropien falder (2. hovedsætning) – bedre end Carnot"
            elif abs(r["dS"]) <= 1e-9 * max(1, abs(m["Qh"] or 1)):
                verdict = "mulig, men kun som ideel (reversibel) Carnot-maskine"
            else:
                verdict = "mulig"
        elif m["kind"] == "motor" and m["perf"] is not None and m["perf"] >= 1:
            verdict = "umulig: e ≥ 1"
        r["verdict"] = verdict
        out.append(r)
    total = {}
    if all(m["kind"] == "motor" for m in ms) and ms[0]["Qh"] and all(m["W"] is not None for m in ms):
        total = {"W": sum(m["W"] for m in ms), "e": sum(m["W"] for m in ms) / ms[0]["Qh"]}
    return {"machines": out, "total": total}


# ------------------------------------------------------------------------------- ratio and uncertainty

def _formula_expr(formula: dict, unknown: str):
    spec = formula.get("calc")
    if not spec:
        raise CalcError("Formlen kan ikke regnes med.")
    syms = {v["name"]: sp.Symbol(v["name"], positive=True) for v in spec["vars"]}
    lhs, rhs = spec["equation"].split("=", 1)
    eq = sp.Eq(parse_expr(lhs, local_dict=syms), parse_expr(rhs, local_dict=syms))
    if unknown not in syms:
        raise CalcError("Vælg den størrelse, der skal findes.")
    roots = sp.solve(eq, syms[unknown])
    if not roots:
        raise CalcError("Formlen kan ikke løses for den størrelse.")
    return roots[0], syms


def _factor(text: str) -> sp.Expr:
    t = (text or "").strip().replace(",", ".").replace("·", "*").replace("×", "*").replace("x", "*").lstrip("*")
    if not t:
        return sp.Integer(1)
    if not re.fullmatch(r"[0-9.+\-*/() ^]+", t):
        raise CalcError(f"Kunne ikke læse faktoren '{text}' – skriv fx 2, 1/2 eller 0,5.")
    return sp.nsimplify(parse_expr(t.replace("^", "**")))


def _values(formula: dict, raw: dict) -> dict:
    out = {}
    for v in formula["calc"]["vars"]:
        text = (raw.get(v["name"]) or v.get("default") or "").strip()
        if text:
            try:
                out[v["name"]] = parse_quantity(text, v.get("unit", ""), delta=bool(v.get("delta")))
            except Exception:  # noqa: BLE001
                pass
    return out


def ratio(formula: dict, unknown: str, factors: dict, values: dict) -> dict:
    """Multiply inputs by factors: by what factor does the unknown change?"""
    expr, syms = _formula_expr(formula, unknown)
    subs = {syms[k]: _factor(f) * syms[k] for k, f in factors.items() if k in syms and k != unknown}
    r = sp.simplify(sp.powsimp(expr.subs(subs) / expr, force=True))
    exact = not r.free_symbols
    if not exact:
        nums = _values(formula, values)
        r_num = r.subs({syms[k]: v for k, v in nums.items() if k in syms})
        if r_num.free_symbols:
            raise CalcError("Faktoren afhænger af værdierne – udfyld dem (eller brug standardværdierne).")
        r = r_num
    value = float(sp.N(r))
    return {"factor": value, "exact": sp.latex(sp.nsimplify(r, rational=True)) if exact else None, "depends": not exact}


def uncertainty(formula: dict, unknown: str, rel: dict, values: dict) -> dict:
    """Relative uncertainty of the unknown from independent relative uncertainties (in %) of the inputs."""
    expr, syms = _formula_expr(formula, unknown)
    nums = _values(formula, values)
    terms = []
    for name, pct in rel.items():
        if name not in syms or name == unknown:
            continue
        text = (pct or "").strip().replace(",", ".").replace("%", "")
        if not text:
            continue
        try:
            d = float(text) / 100
        except ValueError as exc:
            raise CalcError(f"Kunne ikke læse usikkerheden '{pct}' – skriv fx 2 %.") from exc
        sens = sp.simplify(sp.diff(expr, syms[name]) * syms[name] / expr)  # d ln f / d ln x
        exact = not sens.free_symbols
        s_num = sens.subs({syms[k]: v for k, v in nums.items() if k in syms})
        if s_num.free_symbols:
            raise CalcError(f"Følsomheden for {name} afhænger af værdierne – udfyld dem.")
        s = float(sp.N(s_num))
        terms.append({"var": name, "rel": d, "sens": s, "sens_tex": sp.latex(sens) if exact else None, "contrib": abs(s) * d})
    if not terms:
        raise CalcError("Skriv mindst én relativ usikkerhed (fx 2 %).")
    quad = math.sqrt(sum(t["contrib"] ** 2 for t in terms))
    lin = sum(t["contrib"] for t in terms)
    return {"terms": terms, "rel": quad, "rel_max": lin}


# ---------------------------------------------------------------- natural scales (dimensional analysis)

_BASE = [("[mass]", "M"), ("[length]", "L"), ("[time]", "T"), ("[temperature]", "Θ"), ("[current]", "I"), ("[substance]", "N")]
_TARGETS = {"masse": {"M": 1}, "laengde": {"L": 1}, "tid": {"T": 1}, "dimensionsloes": {}}
_EXPONENTS = [sp.Rational(x, 2) for x in (-4, -3, -2, -1, 1, 2, 3, 4)]


def _dims(unit: str) -> dict[str, sp.Rational]:
    """Exponents of M, L, T … of a unit ("N", "kg/s", "m/s²")."""
    from .core.units import _normalize, ureg

    text = (unit or "").strip()
    if not text or text == "1":
        return {}
    try:
        d = ureg.Quantity(1, _normalize(text)).dimensionality
    except Exception as exc:  # noqa: BLE001
        raise CalcError(f"Kunne ikke læse enheden '{unit}'.") from exc
    out = {}
    for key, short in _BASE:
        if key in d and d[key]:
            out[short] = sp.nsimplify(d[key], rational=True)
    return out


def _dim_text(d: dict) -> str:
    """{'M': 1, 'T': -1} → 'M T⁻¹' (1 for dimensionless)."""
    sup = str.maketrans("-0123456789/", "⁻⁰¹²³⁴⁵⁶⁷⁸⁹ᐟ")
    parts = [k + ("" if d[k] == 1 else str(d[k]).translate(sup)) for _, k in _BASE if d.get(k)]
    return " ".join(parts) or "1 (dimensionsløs)"


def _add(a: dict, b: dict, k=1) -> dict:
    out = dict(a)
    for key, v in b.items():
        out[key] = out.get(key, 0) + k * v
        if out[key] == 0:
            del out[key]
    return out


def scales(variables: list[dict], target: str, candidate: str) -> dict:
    """Combinations m^a g^b … with the dimension of a mass, length or time (or a given unit)."""
    names = [str(v.get("name", "")).strip() for v in variables]
    if len(set(names)) != len(names) or any(not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*", n) for n in names):
        raise CalcError("Giv hver variabel et kort navn med bogstaver (fx m, g, h, k), og brug hvert navn én gang.")
    if len(names) > 8:
        raise CalcError("Højst 8 variable.")
    dims = {n: _dims(str(v.get("unit", ""))) for n, v in zip(names, variables)}
    goal = _TARGETS.get(target) if target in _TARGETS else _dims(target)

    # search over half-integer exponents with integer vectors (exponent × 2 against dimension × 2)
    from itertools import combinations, product
    keys = [k for _, k in _BASE]
    vec = {n: tuple(int(2 * dims[n].get(k, 0)) for k in keys) for n in names}
    halves = [int(2 * e) for e in _EXPONENTS]
    want = tuple(int(4 * goal.get(k, 0)) for k in keys)  # (2e)·(2d) = 4·e·d
    found = []
    for size in ((1, 2, 3, 4) if len(names) <= 6 else (1, 2, 3)):
        for subset in combinations(names, size):
            vs = [vec[n] for n in subset]
            for exps in product(halves, repeat=size):
                if all(sum(e * v[i] for e, v in zip(exps, vs)) == want[i] for i in range(len(keys))):
                    found.append({n: sp.Rational(e, 2) for n, e in zip(subset, exps)})
    found.sort(key=lambda c: (len(c), sum(abs(e) for e in c.values()), sum(1 for e in c.values() if e.q != 1)))
    syms = {n: sp.Symbol(n, positive=True) for n in names}
    out = [{"latex": sp.latex(sp.Mul(*[syms[n] ** e for n, e in c.items()])),
            "powers": {n: str(e) for n, e in c.items()}} for c in found[:14]]

    check = None
    if (candidate or "").strip():
        try:
            expr = parse_expr(candidate.replace("^", "**"), local_dict=syms)
        except Exception as exc:  # noqa: BLE001
            raise CalcError(f"Kunne ikke læse udtrykket '{candidate}'.") from exc
        term_dims = []
        for term in sp.Add.make_args(sp.expand(expr)):
            d = {}
            for base, e in term.as_powers_dict().items():
                if base.is_number:
                    continue
                if not (base.is_Symbol and str(base) in dims and e.is_number):
                    raise CalcError("Udtrykket må kun bestå af produkter og potenser af variablene.")
                d = _add(d, dims[str(base)], sp.nsimplify(e))
            term_dims.append(d)
        same = all(t == term_dims[0] for t in term_dims)
        check = {"latex": sp.latex(expr), "dim": _dim_text(term_dims[0]) if same else None,
                 "consistent": same, "match": same and term_dims[0] == goal}

    return {
        "matrix": {"rows": [s for _, s in _BASE if any(s in d for d in dims.values()) or s in goal],
                   "cols": names, "dims": {n: {k: str(v) for k, v in d.items()} for n, d in dims.items()}},
        "goal": _dim_text(goal), "scales": out, "check": check,
    }
