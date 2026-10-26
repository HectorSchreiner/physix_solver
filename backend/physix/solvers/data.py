"""Data analysis: regression, error propagation, compatibility, dimensional analysis."""

from __future__ import annotations

import itertools
import math

import numpy as np
import sympy as sp
from scipy.optimize import curve_fit

from ..core.mc_match import parse_symbolic
from ..core.registry import Input, solver
from ..core.result import L, Result
from ..core.units import ureg


def _ols(X: np.ndarray, Y: np.ndarray, sigma: np.ndarray | None, intercept: bool) -> dict:
    """(Weighted) least squares for Y = a X (+ b) with standard errors.

    Without sigma the residual scatter estimates the noise (s² = Σr²/(n − p)).
    With sigma the absolute weights 1/σ² are used (no rescaling).
    """
    n = len(X)
    w = np.ones(n) if sigma is None else 1 / sigma ** 2
    A = np.column_stack([X, np.ones(n)]) if intercept else X[:, None]
    W = np.diag(w)
    cov = np.linalg.inv(A.T @ W @ A)
    p = cov @ A.T @ W @ Y
    res = Y - A @ p
    dof = n - A.shape[1]
    chi2 = float(np.sum(w * res ** 2))
    if sigma is None:
        cov = cov * (chi2 / dof)
    ss_tot = float(np.sum((Y - Y.mean()) ** 2))
    r2 = 1 - float(np.sum(res ** 2)) / ss_tot if ss_tot else 1.0
    a, da = float(p[0]), float(math.sqrt(cov[0, 0]))
    b, db = (float(p[1]), float(math.sqrt(cov[1, 1]))) if intercept else (0.0, 0.0)
    return {"a": a, "da": da, "b": b, "db": db, "chi2": chi2, "dof": dof, "r2": r2, "cov": cov}


def _derived(expr_text: str, fit: dict) -> tuple[float, float, sp.Expr]:
    """Evaluate a derived quantity f(a, b) and propagate the fit covariance."""
    a, b = sp.symbols("a b")
    f = parse_symbolic(expr_text, {"a": a, "b": b})
    subs = {a: fit["a"], b: fit["b"]}
    val = float(f.evalf(subs=subs))
    ga, gb = float(sp.diff(f, a).evalf(subs=subs)), float(sp.diff(f, b).evalf(subs=subs))
    cov = fit["cov"]
    var = ga * ga * cov[0, 0]
    if cov.shape[0] > 1:
        var += gb * gb * cov[1, 1] + 2 * ga * gb * cov[0, 1]
    return val, math.sqrt(var), f


@solver(
    "data.regression", "data", "Regression with uncertainty (linear, linearized, power law, nonlinear)",
    [
        Input("x", "x data", "", "0.2, 0.4, 0.6, 0.8, 1.0", kind="list"),
        Input("y", "y data", "", "0.90, 1.27, 1.55, 1.80, 2.01", kind="list"),
        Input("sigma_y", "Uncertainty on y (optional: one value or a list)", "", optional=True, kind="list"),
        Input("model", "Model", "", "linearized", kind="choice",
              choices=["linear y = a x + b", "proportional y = a x", "power law y = c x^alpha", "linearized", "nonlinear"]),
        Input("X_expr", "Linearized: X as function of x, y", "", "x", kind="expr"),
        Input("Y_expr", "Linearized: Y as function of x, y", "", "y^2", kind="expr"),
        Input("derived", "Derived quantity from slope a and intercept b", "", "4*pi^2/a", kind="expr"),
        Input("nl_model", "Nonlinear: y = f(x, params)", "", "2*pi*sqrt(x/g)", kind="expr"),
        Input("nl_params", "Nonlinear: parameter names (comma separated)", "", "g", kind="text"),
    ],
    description="""
Least squares fit with standard errors of the parameters. For "linearized" the data are transformed
to X, Y (e.g. pendulum: X = l, Y = T², slope a = 4π²/g) and the derived quantity is computed from a, b
with propagated uncertainty. All variants (with/without intercept, nonlinear fit) are compared in a table,
because exam options often differ only by the method.
""",
    refs=["2026-06/q6", "2025-06/q3"],
)
def regression(x, y, sigma_y, model, X_expr, Y_expr, derived, nl_model, nl_params):
    xs, ys = np.array(x, float), np.array(y, float)
    if len(xs) != len(ys):
        raise ValueError("x and y need the same length")
    sig = None
    if sigma_y:
        sig = np.full(len(ys), sigma_y[0]) if len(sigma_y) == 1 else np.array(sigma_y, float)
    r = Result()

    if model in ("linear y = a x + b", "proportional y = a x"):
        icpt = model.startswith("linear")
        fit = _ols(xs, ys, sig, icpt)
        r.step("Least squares", rf"a = {L(fit['a'])} \pm {L(fit['da'], 2)}" + (rf",\quad b = {L(fit['b'])} \pm {L(fit['db'], 2)}" if icpt else "") + rf",\quad R^2 = {L(fit['r2'])}")
        r.value("a", "slope a", fit["a"], uncertainty=fit["da"])
        if icpt:
            r.value("b", "intercept b", fit["b"], uncertainty=fit["db"])
        _chi(r, fit, sig)
        return r

    if model == "power law y = c x^alpha":
        X, Y = np.log(xs), np.log(ys)
        sY = None if sig is None else sig / ys
        fit = _ols(X, Y, sY, True)
        c, dc = math.exp(fit["b"]), math.exp(fit["b"]) * fit["db"]
        r.step("Take logarithms", r"\ln y = \alpha\ln x + \ln c")
        r.step("Fit ln y vs ln x", rf"\alpha = {L(fit['a'])} \pm {L(fit['da'], 2)},\quad c = {L(c)} \pm {L(dc, 2)}")
        r.value("alpha", "exponent α", fit["a"], uncertainty=fit["da"])
        r.value("c", "prefactor c", c, uncertainty=dc)
        try:
            popt, pcov = curve_fit(lambda t, cc, al: cc * t ** al, xs, ys, p0=[c, fit["a"]], sigma=sig, absolute_sigma=sig is not None)
            r.step("Direct nonlinear fit for comparison", rf"\alpha = {L(popt[1])} \pm {L(math.sqrt(pcov[1, 1]), 2)},\quad c = {L(popt[0])}")
            r.value("alpha_nl", "α (direct nonlinear fit)", float(popt[1]), uncertainty=float(math.sqrt(pcov[1, 1])))
        except RuntimeError:
            r.warn("Direct nonlinear fit did not converge.")
        return r

    if model == "linearized":
        xx, yy = sp.symbols("x y")
        fX = sp.lambdify((xx, yy), parse_symbolic(X_expr, {"x": xx, "y": yy}), "numpy")
        fY = sp.lambdify((xx, yy), parse_symbolic(Y_expr, {"x": xx, "y": yy}), "numpy")
        X = np.broadcast_to(np.asarray(fX(xs, ys), float), xs.shape).astype(float)
        Y = np.broadcast_to(np.asarray(fY(xs, ys), float), xs.shape).astype(float)
        sY = None
        if sig is not None:
            dYdy = sp.lambdify((xx, yy), sp.diff(parse_symbolic(Y_expr, {"x": xx, "y": yy}), yy), "numpy")
            sY = np.abs(np.broadcast_to(np.asarray(dYdy(xs, ys), float), xs.shape)) * sig
        r.step("Transform data", rf"X = {sp.latex(parse_symbolic(X_expr, {'x': xx, 'y': yy}))},\quad Y = {sp.latex(parse_symbolic(Y_expr, {'x': xx, 'y': yy}))}")
        r.table("Transformed data", ["x", "y", "X", "Y"], [[float(a), float(b), float(c), float(d)] for a, b, c, d in zip(xs, ys, X, Y)])
        rows = []
        for icpt in (True, False):
            fit = _ols(X, Y, sY, icpt)
            val, dval, f = _derived(derived, fit)
            label = "Y = aX + b" if icpt else "Y = aX"
            rows.append([label, fit["a"], fit["da"], fit["b"] if icpt else "—", val, dval])
            if icpt:
                r.step(f"Fit {label}", rf"a = {L(fit['a'])} \pm {L(fit['da'], 2)},\; b = {L(fit['b'])} \pm {L(fit['db'], 2)},\; R^2 = {L(fit['r2'])}")
                r.step("Derived quantity with propagated uncertainty", rf"{sp.latex(f)} = {L(val)} \pm {L(dval, 2)}")
                r.value("a", "slope a", fit["a"], uncertainty=fit["da"])
                r.value("b", "intercept b", fit["b"], uncertainty=fit["db"])
                r.value("derived", "derived quantity (with intercept)", val, uncertainty=dval)
                _chi(r, fit, sY)
            else:
                r.value("derived_origin", "derived quantity (through origin)", val, uncertainty=dval)
        r.table("Method comparison", ["model", "a", "σ_a", "b", "derived", "σ_derived"], rows)
        return r

    # nonlinear
    xx = sp.Symbol("x")
    names = [p.strip() for p in nl_params.split(",") if p.strip()]
    psyms = [sp.Symbol(n) for n in names]
    expr = parse_symbolic(nl_model, {"x": xx, **dict(zip(names, psyms))})
    f = sp.lambdify((xx, *psyms), expr, "numpy")
    popt, pcov = curve_fit(lambda t, *p: f(t, *p), xs, ys, p0=[1.0] * len(names), sigma=sig,
                           absolute_sigma=sig is not None, maxfev=20000)
    r.step("Nonlinear least squares", rf"y = {sp.latex(expr)}")
    for i, n in enumerate(names):
        r.value(n, n, float(popt[i]), uncertainty=float(math.sqrt(pcov[i, i])))
        r.step(f"Parameter {n}", rf"{sp.latex(psyms[i])} = {L(popt[i])} \pm {L(math.sqrt(pcov[i, i]), 2)}")
    return r


def _chi(r: Result, fit: dict, sig) -> None:
    if sig is not None:
        r.step("Goodness of fit", rf"\chi^2 = {L(fit['chi2'])},\; \text{{dof}} = {fit['dof']},\; \chi^2/\text{{dof}} = {L(fit['chi2'] / fit['dof'])}")
        r.value("chi2_red", "reduced chi²", fit["chi2"] / fit["dof"])


VAR_COLUMNS = [
    {"name": "name", "label": "Symbol", "kind": "text"},
    {"name": "value", "label": "Value", "kind": "number"},
    {"name": "unc", "label": "Uncertainty", "kind": "number"},
]


@solver(
    "data.error_propagation", "data", "Error propagation for any formula",
    [
        Input("expr", "Formula f(…)", "", "(v0 + sqrt(v0^2 + 2*g*h))/g", kind="expr"),
        Input("variables", "Variables", kind="table", columns=VAR_COLUMNS, default=[
            {"name": "h", "value": 1.60, "unc": 0.05},
            {"name": "v0", "value": 4.20, "unc": 0.05},
            {"name": "g", "value": 9.82, "unc": 0.01},
        ]),
    ],
    description="""
Independent uncertainties: δf = √Σ(∂f/∂xᵢ · δxᵢ)². Shows each contribution δf(xᵢ) so you can
compare them. Use consistent units (SI) for values and uncertainties.
""",
    refs=["2024-05/q1", "2024-05/q2"],
)
def error_propagation(expr, variables):
    syms = {v["name"]: sp.Symbol(v["name"]) for v in variables if v.get("name")}
    f = parse_symbolic(expr, syms)
    subs = {syms[v["name"]]: v["value"] for v in variables if v.get("name")}
    val = float(f.evalf(subs=subs))
    r = Result()
    r.step("Value", rf"f = {sp.latex(f)} = {L(val)}")
    rows, tot = [], 0.0
    for v in variables:
        if not v.get("name"):
            continue
        s = syms[v["name"]]
        d = sp.diff(f, s)
        dv = float(d.evalf(subs=subs))
        c = abs(dv * (v["unc"] or 0))
        tot += c * c
        rows.append([v["name"], v["value"], v["unc"] or 0, dv, c])
        r.step(f"Contribution from {v['name']}", rf"\delta f({sp.latex(s)}) = \left|{sp.latex(d)}\right|\delta {sp.latex(s)} = {L(c, 3)}")
        r.value(f"df_{v['name']}", f"contribution δf({v['name']})", c)
    df = math.sqrt(tot)
    r.table("Contributions", ["variable", "value", "uncertainty", "∂f/∂x", "δf(x)"], rows)
    r.step("Combine in quadrature", rf"\delta f = \sqrt{{\sum \delta f(x_i)^2}} = {L(df, 3)}")
    r.value("f", "result", val, uncertainty=df)
    return r


@solver(
    "data.compatibility", "data", "Is a new measurement compatible with earlier ones?",
    [
        Input("samples", "Earlier measurements", "", "20.1, 20.2, 20.5, 19.8", kind="list"),
        Input("new", "New measurement", "", 20.6),
        Input("k", "Significance level (number of standard deviations)", "", 2),
    ],
    description="""
Mean x̄, sample standard deviation s (n − 1). A single new measurement is compared with the
spread of single measurements: z = |x − x̄|/s (and with s√(1 + 1/n) for prediction).
Rule of thumb: z < 2 compatible, 2–3 maybe, > 3 not compatible.
""",
    refs=["2025-06/q2"],
)
def compatibility(samples, new, k):
    a = np.array(samples, float)
    n = len(a)
    mean, s = float(a.mean()), float(a.std(ddof=1))
    se = s / math.sqrt(n)
    sp_ = s * math.sqrt(1 + 1 / n)
    z = abs(new - mean) / s
    zp = abs(new - mean) / sp_
    r = Result()
    r.step("Mean and standard deviation", rf"\bar x = {L(mean)},\quad s = {L(s)},\quad s/\sqrt n = {L(se)}")
    r.step("Deviation in units of s", rf"z = \frac{{|x - \bar x|}}{{s}} = {L(z)},\qquad z_{{pred}} = \frac{{|x-\bar x|}}{{s\sqrt{{1+1/n}}}} = {L(zp)}")
    verdict = "compatible (yes)" if z < k else ("maybe" if z < k + 1 else "not compatible (no)")
    r.step(f"Verdict with {k:g}σ rule: {verdict}")
    r.value("mean", "mean", mean)
    r.value("s", "standard deviation", s)
    r.value("z", "z-score", z)
    r.value("verdict", "verdict", verdict)
    return r


DIM_COLUMNS = [
    {"name": "name", "label": "Symbol", "kind": "text"},
    {"name": "unit", "label": "Unit (e.g. m/s, kg, N)", "kind": "text"},
]


@solver(
    "data.dimensional_analysis", "data", "Natural scales (dimensional analysis)",
    [
        Input("variables", "Variables", kind="table", columns=DIM_COLUMNS, default=[
            {"name": "m", "unit": "kg"}, {"name": "v", "unit": "m/s"}, {"name": "L", "unit": "m"},
            {"name": "g", "unit": "m/s^2"}, {"name": "F", "unit": "N"},
        ]),
        Input("target", "Target dimension", "", "length and time", kind="choice", choices=["length and time", "length", "time", "mass", "velocity", "force", "dimensionless"]),
        Input("max_vars", "Max variables per combination", "", 3),
    ],
    description="Enumerates products xᵃyᵇ… (exponents in ±½, ±1, ±2) with the requested dimension.",
    refs=["2024-05/q6"],
)
def dimensional_analysis(variables, target, max_vars):
    r = Result()
    for t in (["length", "time"] if target == "length and time" else [target]):
        _scales(r, variables, t, int(max_vars))
    return r


def _scales(r: Result, variables, target, max_vars):
    tgt = {"length": "m", "time": "s", "mass": "kg", "velocity": "m/s", "force": "N", "dimensionless": "1"}[target]
    tdim = ureg.Quantity(1, tgt).dimensionality
    dims = {v["name"]: ureg.Quantity(1, v["unit"]).dimensionality for v in variables if v.get("name")}
    names = list(dims)
    exps = [sp.Rational(e) for e in ("-2", "-1", "-1/2", "1/2", "1", "2")]
    found: list[sp.Expr] = []
    for k in range(1, max_vars + 1):
        for combo in itertools.combinations(names, k):
            for es in itertools.product(exps, repeat=k):
                d = ureg.Quantity(1, "").dimensionality
                for nme, e in zip(combo, es):
                    d = d * dims[nme] ** float(e)
                if d == tdim:
                    found.append(sp.Mul(*[sp.Symbol(n, positive=True) ** e for n, e in zip(combo, es)]))
    uniq = []
    for f in found:
        if not any(sp.simplify(f / u).is_number for u in uniq):
            uniq.append(f)
    r.step(f"Combinations with dimension of {target}", r",\quad ".join(sp.latex(u) for u in uniq) or r"\text{none}")
    for i, u in enumerate(uniq):
        r.value(f"{target}{i}", f"{target} scale", u)
