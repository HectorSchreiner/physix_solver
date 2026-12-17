"""Formula calculator: insert your own numbers into a topic formula and solve for one unknown.

Each formula in content/topics/*.yaml may carry a ``calc`` block::

    calc:
      equation: 'Delta_L = alpha*L*Delta_T'      # SymPy syntax, names = vars below
      vars:
        - {name: Delta_L, sym: '\\Delta L', label: Længdeændring, unit: m}
        - {name: Delta_T, sym: '\\Delta T', label: Temperaturændring, unit: K, delta: true, default: '35'}

Values are parsed with pint into the variable's SI unit, the equation is solved with
SymPy (deterministic), and the answer comes back with the steps as LaTeX.
"""

from __future__ import annotations

import math

import sympy as sp
from sympy.parsing.sympy_parser import parse_expr

from .core.units import convert, fmt, fmt_latex, parse_quantity, parse_quantity_with_uncertainty


class CalcError(ValueError):
    """A problem with the user's input, shown as-is in the UI."""


def _symbols(spec: dict) -> dict[str, sp.Symbol]:
    return {v["name"]: sp.Symbol(v["name"], real=True) for v in spec["vars"]}


def _equation(spec: dict, syms: dict[str, sp.Symbol]) -> sp.Eq:
    lhs, rhs = spec["equation"].split("=", 1)
    return sp.Eq(parse_expr(lhs, local_dict=syms), parse_expr(rhs, local_dict=syms))


def _unit_tex(unit: str) -> str:
    return rf"\,\text{{{unit}}}" if unit else ""


def _pick_root(roots: list[sp.Expr], var: dict) -> sp.Expr:
    real = [r for r in roots if r.is_real is not False]
    if not real:
        raise CalcError(f"Ingen reel løsning for {var['label'].lower()} med de tal.")
    if len(real) > 1:  # e.g. T^4: keep the physical (positive) root
        pos = [r for r in real if r.is_positive is not False]
        real = pos or real
        if len(real) > 1:  # e.g. sin θ = 0.5: 30° and 150° – take the smallest
            try:
                real = sorted(real, key=lambda r: float(r))
            except TypeError:
                pass
    return real[0]


def _report_unc(value: float, unc: float, unit: str = "") -> str:
    """Format 'value ± unc unit' by DTU's rounding rule (2 sig figs if unc starts with 1–3, else 1)."""
    if not math.isfinite(unc) or unc <= 0:
        return f"{fmt(value)} {unit}".strip()
    if abs(value) >= 1e5 or (value != 0 and abs(value) < 1e-3) or unc >= 1e5 or unc < 1e-4:
        return f"({fmt(value, 4)} ± {fmt(unc, 2)}) {unit}".strip()

    def dec_for(u: float) -> int:
        e = math.floor(math.log10(u))
        first = int(math.floor(u / (10 ** e) + 1e-9))
        return -(e - (1 if first < 4 else 0))

    dec = dec_for(unc)
    u_r = round(unc, dec)
    if u_r > 0:
        again = dec_for(u_r)
        if again < dec:
            dec = again
            u_r = round(unc, dec)
    v_r = round(value, dec)
    if dec > 0:
        s_v, s_u = f"{v_r:.{dec}f}", f"{u_r:.{dec}f}"
    else:
        s_v, s_u = str(int(round(v_r))), str(int(round(u_r)))
    return f"{s_v} ± {s_u} {unit}".strip()


def solve(formula: dict, unknown: str, values: dict[str, str], out_unit: str | None = None) -> dict:
    spec = formula.get("calc")
    if not spec:
        raise CalcError("Denne formel har ingen lommeregner.")
    by_name = {v["name"]: v for v in spec["vars"]}
    if unknown not in by_name:
        raise CalcError(f"Ukendt størrelse '{unknown}'.")
    syms = _symbols(spec)
    eq = _equation(spec, syms)
    target = by_name[unknown]

    # 1. parse the known values (and optional ± uncertainties) into SI numbers
    known: dict[sp.Symbol, float] = {}
    uncs: dict[sp.Symbol, float] = {}
    for name, var in by_name.items():
        if name == unknown:
            continue
        raw = (values.get(name) or "").strip() or str(var.get("default") or "").strip()
        if not raw:
            raise CalcError(f"Udfyld {var['label'].lower()} ({name}).")
        try:
            val, u_val = parse_quantity_with_uncertainty(raw, var.get("unit", ""), delta=bool(var.get("delta")))
            known[syms[name]] = val
            if u_val is not None and u_val > 0:
                uncs[syms[name]] = u_val
        except Exception as exc:  # noqa: BLE001 - pint/parse errors become a readable message
            unit = var.get("unit", "")
            raise CalcError(
                f"Kunne ikke læse '{raw}' som {var['label'].lower()}"
                + (f" – skriv et tal, evt. med enhed som {unit}." if unit else ".")
            ) from exc

    # 2. isolate the unknown symbolically, then insert the numbers
    x = syms[unknown]
    roots = sp.solve(eq, x)
    if not roots:
        raise CalcError("Ligningen kan ikke løses for den størrelse.")
    names = {syms[n]: v.get("sym", n) for n, v in by_name.items()}
    # angles that are whole multiples of 15° go in as exact multiples of π, so cos 90° is 0, not 6e-17
    exact: dict[sp.Symbol, sp.Expr | float] = dict(known)
    for name, var in by_name.items():
        if var.get("unit") == "rad" and syms[name] in known:
            k = known[syms[name]] / math.pi * 12
            if abs(k - round(k)) < 1e-9:
                exact[syms[name]] = sp.pi * sp.Rational(round(k), 12)
    numeric = [sp.N(r.subs(exact)) for r in roots]
    chosen = _pick_root(numeric, target)
    expr = roots[numeric.index(chosen)]
    try:
        value = float(chosen)
    except TypeError as exc:
        raise CalcError("Resultatet er ikke et reelt tal – tjek fortegn og enheder.") from exc

    # 2b. exact symbolic Gaussian error propagation when any input has ± uncertainty
    unc_si: float | None = None
    unc_max_si: float | None = None
    raw_contribs: list[tuple[str, float]] = []
    if uncs:
        for s, dx in uncs.items():
            try:
                deriv = abs(float(sp.N(sp.diff(expr, s).subs(exact))))
            except (TypeError, ValueError):
                deriv = 0.0
            if math.isfinite(deriv):
                raw_contribs.append((str(s), deriv * dx))
        if raw_contribs:
            unc_si = math.hypot(*(c for _, c in raw_contribs))
            unc_max_si = sum(c for _, c in raw_contribs)

    # 3. steps as LaTeX
    sub_names = {
        s: rf"\left({fmt_latex(known[s])}{_unit_tex(by_name[str(s)].get('unit', ''))}\right)"
        if known[s] < 0 or by_name[str(s)].get("unit") else fmt_latex(known[s])
        for s in known
    }
    sym_tex = target.get("sym", unknown)
    si_unit = target.get("unit", "")
    steps = [
        {"text": "Formlen", "latex": sp.latex(eq, symbol_names=names)},
        *([] if eq.lhs == x else [  # skip when the unknown already stands alone
            {"text": f"Isolér {target['label'].lower()}", "latex": f"{sym_tex} = {sp.latex(expr, symbol_names=names)}"}]),
        {"text": "Indsæt tallene i SI-enheder", "latex": f"{sym_tex} = {sp.latex(expr, symbol_names=sub_names)}"},
        {"text": "Resultat", "latex": f"{sym_tex} = {fmt_latex(value)}{_unit_tex(si_unit)}"},
    ]

    # 4. optional conversion of the answer (and uncertainty)
    display_value, display_unit = value, si_unit
    display_unc = unc_si
    display_unc_max = unc_max_si
    conv_scale = 1.0
    if out_unit and out_unit.strip() == "%" and not si_unit:  # a pure number shown in percent
        display_value, display_unit = value * 100, "%"
        conv_scale = 100.0
        if display_unc is not None:
            display_unc *= 100.0
        if display_unc_max is not None:
            display_unc_max *= 100.0
        steps.append({"text": "I procent", "latex": f"{sym_tex} = {fmt_latex(display_value)}\\,\\%"})
    elif out_unit and out_unit.strip() and si_unit:
        try:
            display_value = convert(f"{value} {si_unit}", out_unit.strip(), delta=bool(target.get("delta")))
            display_unit = out_unit.strip()
            conv_scale = abs(convert(f"1 {si_unit}", display_unit, delta=True))
            if display_unc is not None:
                display_unc = unc_si * conv_scale
            if display_unc_max is not None:
                display_unc_max = unc_max_si * conv_scale
            steps.append({"text": f"Omregnet til {display_unit}",
                          "latex": f"{sym_tex} = {fmt_latex(display_value)}{_unit_tex(display_unit)}"})
        except Exception as exc:  # noqa: BLE001
            raise CalcError(f"Kan ikke omregne {si_unit} til '{out_unit}'.") from exc

    contributions = []
    if display_unc is not None and display_unc > 0:
        steps.append({
            "text": "Usikkerhedsforplantning",
            "latex": rf"\delta({sym_tex}) = {fmt_latex(display_unc)}{_unit_tex(display_unit)}"
                     rf" \;\Rightarrow\; {sym_tex} = {fmt_latex(display_value)} \pm {fmt_latex(display_unc)}{_unit_tex(display_unit)}",
        })
        total_sq = sum(c * c for _, c in raw_contribs)
        for name, c_si in sorted(raw_contribs, key=lambda item: -item[1]):
            var = by_name[name]
            c_disp = c_si * conv_scale
            contributions.append({
                "name": name,
                "q": var.get("q", name),
                "sym": var.get("sym", name),
                "label": var["label"],
                "delta": c_disp,
                "display": f"{fmt(c_disp, 3)} {display_unit}".strip(),
                "share_pct": round(100.0 * (c_si * c_si) / total_sq, 1) if total_sq > 0 else 0.0,
            })

    shown = (
        _report_unc(display_value, display_unc, display_unit)
        if display_unc is not None and display_unc > 0
        else f"{fmt(display_value)} {display_unit}".strip()
    )
    out = {
        "unknown": unknown,
        "label": target["label"],
        "value": value,
        "unit": si_unit,
        "display": shown,
        "steps": steps,
    }
    if unc_si is not None and unc_si > 0:
        out["unc"] = unc_si
        out["unc_max"] = unc_max_si
        out["unc_max_display"] = f"{fmt(display_unc_max, 3)} {display_unit}".strip()
        out["contributions"] = contributions
    return out


def convert_quantity(value: str, to: str, delta: bool = False) -> dict:
    try:
        x = convert(value, to, delta=delta)
    except Exception as exc:  # noqa: BLE001
        raise CalcError(f"Kan ikke omregne '{value}' til '{to}'. Tjek at enhederne måler det samme.") from exc
    shown = fmt(x, 6)
    if "e" not in shown and "." in shown:
        shown = shown.rstrip("0").rstrip(".")
    return {"value": x, "unit": to, "display": f"{shown} {to}".strip()}


# ---------------------------------------------------------------- task solver (opgave-solver)

def explore(topic: dict, known: dict[str, str], target: str | None = None, max_rounds: int = 8,
            process: str | None = None) -> dict:
    """From the quantities given in a task, find everything that can be computed.

    Repeats: any formula with exactly one unknown quantity is solved, and the result is
    added to the known values (so results chain). Formulas missing one or two more
    quantities come back as hints. Only variables with a shared ``q`` id take part.

    Topics with ``processes`` (isobaric, isothermal …): a formula marked ``process: x`` only
    holds in process x, so it is used only when the user chose x. The chosen process also adds
    what it implies (isochoric: W = 0, adiabatic: Q = 0, …).
    """
    catalog = {q["id"]: q for q in topic.get("quantities", [])}
    values: dict[str, str] = {}
    for qid, raw in known.items():
        if qid not in catalog:
            raise CalcError(f"Ukendt størrelse '{qid}'.")
        if (raw or "").strip():
            # validate early so the error names the field the user typed in
            q = catalog[qid]
            try:
                parse_quantity(raw, q.get("unit", ""), delta=bool(q.get("delta")))
            except Exception as exc:  # noqa: BLE001
                raise CalcError(f"Kunne ikke læse '{raw}' som {q['label'].lower()}.") from exc
            values[qid] = raw.strip()
    given = set(values)
    warnings = []
    for qid in given:  # catch unit slips like 4186 kJ/(kg·K) for water
        q, rng = catalog[qid], catalog[qid].get("range")
        if not rng:
            continue
        lo, hi = float(rng[0]), float(rng[1])
        si = parse_quantity(values[qid], q.get("unit", ""), delta=bool(q.get("delta")))
        if lo <= si <= hi:
            continue
        unit = q.get("unit", "")
        if q.get("unit") == "K" and si < 0:
            text = f"{q['label']} = {fmt(si)} K ligger under det absolutte nulpunkt. Tjek tallet og enheden."
        elif not unit:
            text = f"{q['label']} = {fmt(si)} skal ligge mellem {fmt(lo, 2)} og {fmt(hi, 2)}. Skrev du procent?"
        else:
            text = (f"{q['label']} = {fmt(si)} {unit} virker urealistisk "
                    f"(typisk {fmt(lo, 2)}–{fmt(hi, 2)} {unit}). Tjek enheden – fx J mod kJ.")
        warnings.append({"q": qid, "text": text})
    for qid in given:  # heat, time, ΔT … are used as positive sizes, like the answer options
        q = catalog[qid]
        if q.get("magnitude"):
            si, u_si = parse_quantity_with_uncertainty(values[qid], q.get("unit", ""), delta=bool(q.get("delta")))
            if si < 0:
                if u_si is not None and u_si > 0:
                    values[qid] = f"{abs(si)} +- {u_si} {q.get('unit', '')}".strip()
                else:
                    values[qid] = f"{abs(si)} {q.get('unit', '')}".strip()
    for rule in topic.get("rules", []):  # combinations that suggest a mix-up
        if all(x in given for x in rule.get("if_given", [])) and not any(x in given for x in rule.get("unless_given", [])):
            warnings.append({"q": rule["if_given"][-1], "text": rule["text"].strip()})
    for qid, q in catalog.items():  # constants are always known
        if q.get("const") and qid not in values:
            values[qid] = str(q["const"])

    processes = {p["id"]: p for p in topic.get("processes", [])}
    if process and process not in processes:
        raise CalcError(f"Ukendt proces '{process}'.")
    derived: list[dict] = []
    if process:  # what the process itself says: isochoric → W = 0 …
        proc = processes[process]
        for qid, raw in (proc.get("implies") or {}).items():
            if qid in catalog and qid not in values:
                values[qid] = str(raw)
                q = catalog[qid]
                derived.append({
                    "q": qid, "sym": q["sym"], "label": q["label"], "display": str(raw),
                    "formula_id": None, "formula": proc["name"], "topic_id": proc.get("_topic", topic.get("id")),
                    "uses": [], "steps": [{"text": proc["name"], "latex": f"{q['sym']} = {raw}"}],
                })

    def applies(f: dict) -> bool:
        return not processes or not f.get("process") or f["process"] == process

    formulas = [f for f in topic.get("formulas", []) if f.get("calc") and applies(f)]
    linked = [f for f in formulas if all("q" in v for v in f["calc"]["vars"])]

    def dominated(f: dict, out: str, inputs: set[str]) -> bool:
        """A more complete formula for the same quantity is ready (Q = mcΔT + mL beats Q = mcΔT)."""
        for g in linked:
            qs = {v["q"] for v in g["calc"]["vars"]}
            if g is not f and out in qs and (qs - {out}) > inputs and all(x in values for x in qs - {out}):
                return True
        return False

    for _ in range(max_rounds):
        progress = False
        for f in linked:
            vars_ = f["calc"]["vars"]
            missing = [v for v in vars_ if v["q"] not in values]
            if len(missing) != 1:
                continue
            u = missing[0]
            inputs = [v["q"] for v in vars_ if v is not u]
            if dominated(f, u["q"], set(inputs)):
                continue
            if catalog[u["q"]].get("material") and not all(
                q in given or catalog[q].get("const") for q in inputs
            ):
                continue  # don't back out a material constant from another formula's result
            try:
                res = solve(f, u["name"], {v["name"]: values[v["q"]] for v in vars_ if v is not u})
            except CalcError:
                continue  # no (real) solution with these numbers: this formula does not apply here
            if not math.isfinite(res["value"]):
                continue  # 0/0 (e.g. C_V from ΔE = 0 and ΔT = 0): the formula says nothing here
            q = catalog[u["q"]]
            if q.get("magnitude") and res["value"] < 0:  # e.g. ΔT = 0 °C − 20 °C: use the size, 20 K
                res["value"] = -res["value"]
                res["display"] = res["display"].lstrip("-")
                res["steps"].append({"text": "Brug størrelsen", "latex": f"|{q['sym']}| = {fmt_latex(res['value'])}"
                                     + (rf"\,\text{{{u.get('unit')}}}" if u.get("unit") else "")})
            if res.get("unc"):
                values[u["q"]] = f"{res['value']} +- {res['unc']} {u.get('unit', '')}".strip()
            else:
                values[u["q"]] = f"{res['value']} {u.get('unit', '')}".strip()
            entry = {
                "q": u["q"], "sym": q["sym"], "label": q["label"], "display": res["display"],
                "formula_id": f["id"], "formula": f["name"], "topic_id": f.get("_topic", topic.get("id")),
                "uses": [catalog[v["q"]]["sym"] for v in vars_ if v is not u],
                "steps": res["steps"],
            }
            if res.get("contributions"):
                entry["contributions"] = res["contributions"]
                entry["unc_max_display"] = res.get("unc_max_display")
            derived.append(entry)
            progress = True
        if not progress:
            break

    hints = []
    for f in linked:
        vars_ = f["calc"]["vars"]
        missing = [v for v in vars_ if v["q"] not in values]
        have = [v for v in vars_ if v["q"] in given]
        if len(missing) == 2 and have:
            # when exactly one of the two is a material constant, say "add that one, get the other"
            mats = [v for v in missing if catalog[v["q"]].get("material")]
            hint = {
                "formula_id": f["id"], "formula": f["name"], "topic_id": f.get("_topic", topic.get("id")),
                "need": None, "gives": None,
                "missing": [{"sym": catalog[v["q"]]["sym"], "label": catalog[v["q"]]["label"]} for v in missing],
            }
            if len(mats) == 1:
                need = mats[0]
                gives = missing[1] if missing[0] is need else missing[0]
                nq, gq = catalog[need["q"]], catalog[gives["q"]]
                hint["need"] = {"q": need["q"], "sym": nq["sym"], "label": nq["label"], "common": nq.get("common", [])}
                hint["gives"] = {"q": gives["q"], "sym": gq["sym"], "label": gq["label"]}
            hints.append(hint)
    # actionable hints first (a constant with typical values), then those that lead to the target
    hints.sort(key=lambda h: (not (h["need"] and h["need"]["common"]), not (h["gives"] and h["gives"]["q"] == target)))

    return {
        "derived": derived,
        "hints": hints,
        "warnings": warnings,
        "process_needed": bool(processes) and not process,
        "target_found": bool(target) and (target in given or any(d["q"] == target for d in derived)),
    }


def explore_many(topics: list[dict], known: dict[str, str], target: str | None = None,
                 process: str | None = None) -> dict:
    """explore() over several topics at once: merge them into one virtual topic first.

    Quantities are merged by id (the first topic wins), rules and formulas are concatenated.
    Every formula remembers where it came from (``_topic``), so the result says which topic to
    link each derived value and hint back to.
    """
    quantities: dict[str, dict] = {}
    rules: list[dict] = []
    formulas: list[dict] = []
    processes: dict[str, dict] = {}
    for t in topics:
        for q in t.get("quantities", []):
            quantities.setdefault(q["id"], q)
        for pr in t.get("processes", []):
            processes.setdefault(pr["id"], {**pr, "_topic": t.get("id")})
        rules.extend(t.get("rules", []))
        for f in t.get("formulas", []):
            formulas.append({**f, "_topic": t.get("id")})
    merged = {"id": None, "quantities": list(quantities.values()), "rules": rules, "formulas": formulas,
              "processes": list(processes.values())}
    return explore(merged, known, target, process=process)
