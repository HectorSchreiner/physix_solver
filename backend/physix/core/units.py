"""Unit handling and physical constants.

All calculations work in SI internally. User input such as "6,00 m/s", "10 km",
"120 °C", "2.5 L" or "1 atm" is converted to the SI unit a formula variable declares.
A temperature *difference* (``delta=True``) treats °C as a step of one kelvin.
"""

from __future__ import annotations

import math
import re

import pint

ureg = pint.UnitRegistry(autoconvert_offset_to_baseunit=True)
ureg.define("rpm_ = revolution / minute")

# DTU courses use g = 9.82 m/s^2 unless stated otherwise.
G_ACCEL = 9.82
G_GRAV = 6.674e-11
R_GAS = 8.314
K_B = 1.380649e-23
N_A = 6.02214076e23
EV = 1.602e-19
ATM = 101325.0
C_LIGHT = 2.998e8
SIGMA_SB = 5.67e-8

CONSTANTS = {
    "g": (G_ACCEL, "m/s^2", "Gravitational acceleration (DTU convention)"),
    "G": (G_GRAV, "N*m^2/kg^2", "Gravitational constant"),
    "R": (R_GAS, "J/(mol*K)", "Gas constant"),
    "k_B": (K_B, "J/K", "Boltzmann constant"),
    "N_A": (N_A, "1/mol", "Avogadro constant"),
    "eV": (EV, "J", "Electron volt"),
    "atm": (ATM, "Pa", "Standard atmosphere"),
    "c": (C_LIGHT, "m/s", "Speed of light"),
    "sigma": (SIGMA_SB, "W/(m^2*K^4)", "Stefan–Boltzmann constant"),
}

_REPLACEMENTS = [
    ("·", "*"), ("⋅", "*"), ("×", "*"), ("−", "-"), ("–", "-"),
    ("²", "^2"), ("³", "^3"), ("⁴", "^4"), ("⁻¹", "^-1"), ("⁻²", "^-2"),
    ("℃", "degC"), ("°C", "degC"), ("° C", "degC"), ("℉", "degF"), ("°F", "degF"), ("°", "deg"),
    ("Ωm", "ohm*m"), ("Ω", "ohm"), ("µ", "u"), ("μ", "u"),
]


def _normalize(text: str) -> str:
    s = str(text).strip()
    for a, b in _REPLACEMENTS:
        s = s.replace(a, b)
    # Danish speed shorthand: km/t, m/t -> km/h, m/h (before pint interprets 't' as metric ton)
    s = re.sub(r"\b(km|m|cm|mm)\s*/\s*t\b", r"\1/h", s)
    # Plain-digit exponents from PDF/keyboard: m/s2 -> m/s^2, rad/s2 -> rad/s^2, m2 -> m^2, s-2 -> s^-2
    s = re.sub(r"\b(m|cm|mm|km|rad|s|K)([23])\b", r"\1^\2", s)
    s = re.sub(r"\b(s|m|K)(-[123])\b", r"\1^\2", s)
    # astronomy: AU is the astronomical unit here, not pint's absorbance unit; Danish time and angle words
    for word, unit in (("AU", "au"), ("døgn", "day"), ("dage", "day"), ("dag", "day"), ("år", "year"),
                       ("timer", "hour"), ("time", "hour"), ("minutter", "min"), ("minut", "min"),
                       ("sekunder", "s"), ("sekund", "s"), ("sek", "s"), ("grader", "deg"), ("grad", "deg")):
        s = re.sub(rf"(?<![A-Za-zæøåÆØÅ]){word}(?![A-Za-zæøåÆØÅ])", unit, s)
    s = re.sub(r"(\d),(\d)", r"\1.\2", s)                          # Danish decimal comma
    s = re.sub(r"(\d)\s*\*\s*10\s*\^\s*([+-]?\d+)", r"\1e\2", s)   # 1.07*10^24 -> 1.07e24
    # forgiving unit spelling, as students write it
    s = re.sub(r"([A-Za-z])\s*\(", r"\1/(", s)                     # kJ(kg*K) -> kJ/(kg*K): a missing "/"
    s = re.sub(r"/\s*(kg|g|mol)\s*[*]?\s*(K|degC)\b", r"/(\1*\2)", s)  # J/kgK, J/kg K -> J/(kg*K)
    s = re.sub(r"\b(kg|g|mol)(K|degC)\b", r"\1*\2", s)             # J/(kgK), J/(kg°C) -> J/(kg*K)
    s = re.sub(r"(?<=[A-Za-z])\s+(?=[A-Za-z])", "*", s)            # J/(kg K) -> J/(kg*K)
    if "degC" in s and re.search(r"[*/]", s.replace("e-", "")):
        s = s.replace("degC", "K")  # °C inside a compound unit is a temperature step = K
    return s


def _quantity(text: str | float | int, delta: bool = False):
    """Parse to a pint Quantity (or a plain float when no unit is given)."""
    if isinstance(text, (int, float)):
        return float(text)
    s = _normalize(text)
    if not s:
        raise ValueError("tom værdi")
    try:
        return float(s)
    except ValueError:
        pass
    if delta:  # a temperature step: 35 °C means 35 K
        s = re.sub(r"\bdeg([CF])\b", r"delta_deg\1", s)
    q = ureg.Quantity(s)
    return float(q) if isinstance(q, (int, float)) else q


_BARE_C = re.compile(r"(\d|\s)\s*[cC]\s*$")
_PM_RE = re.compile(r"\s*(?:±|\+/-|\+-)\s*")
_LEADING_NUM_RE = re.compile(r"^\s*[+-]?(?:\d+(?:[.,]\d*)?|\.\d+)(?:[eE][+-]?\d+)?\s*")


def _celsius(text, unit: str):
    """'20 C' or '20 c' in a temperature field means 20 °C (C alone would be coulomb)."""
    if isinstance(text, str) and _normalize(unit) in ("K", "degC") and _BARE_C.search(text):
        return _BARE_C.sub(lambda m: m.group(1) + " degC", text)
    return text


def _split_num_unit(text: str) -> tuple[str, str]:
    """Split '1,4 s' -> ('1,4', 's') or '1,4' -> ('1,4', '')."""
    m = _LEADING_NUM_RE.match(text.strip())
    if not m:
        return text.strip(), ""
    return m.group(0).strip(), text.strip()[m.end():].strip()


def _parse_single(text: str | float | int, unit: str = "", delta: bool = False) -> float:
    q = _quantity(_celsius(text, unit), delta)
    if isinstance(q, float):
        return q
    if not unit:
        return float(q.to_base_units().magnitude)
    target = _normalize(unit)
    if delta:
        target = re.sub(r"^deg([CF])$", r"delta_deg\1", target)
    return float(q.to(target).magnitude)


_PAREN_SCI_PM_RE = re.compile(
    r"^\s*\(\s*([^()]+?)\s*(?:±|\+/-|\+-)\s*([^()]+?)\s*\)\s*(?:[·⋅×*x]\s*10\s*\^?\s*([+-]?\d+)|e([+-]?\d+))\s*(.*)$"
)


def parse_quantity_with_uncertainty(
    text: str | float | int, unit: str = "", delta: bool = False
) -> tuple[float, float | None]:
    """Parse a value with optional uncertainty and unit into (magnitude, unc) in ``unit``.

    Accepts:
      - '1,4 +- 0,001 s' / '1,4 ± 0,001 s' (unit on uncertainty applies to both)
      - '1,4 s +- 0,01 s' (units on both; even mixed like '1,60 m +- 5 cm')
      - '1,4 s +- 0,01' (uncertainty inherits value's unit)
      - '1,4 s +- 2 %' (relative percent uncertainty)
      - '(1,7 ± 0,1) · 10^3 kg' (parenthesized scientific notation)
      - '1,4 +- 0,01' (bare numbers in ``unit``)
    """
    if isinstance(text, str):
        mp = _PAREN_SCI_PM_RE.match(text.strip())
        if mp:
            exp = mp.group(3) or mp.group(4)
            u_tail = mp.group(5).strip()
            text = f"{mp.group(1).strip()}e{exp} ± {mp.group(2).strip()}e{exp} {u_tail}".strip()
    if not isinstance(text, str) or not _PM_RE.search(text):
        return _parse_single(text, unit, delta), None

    parts = _PM_RE.split(text.strip(), maxsplit=1)
    if len(parts) != 2 or not parts[0].strip() or not parts[1].strip():
        raise ValueError(f"ugyldig usikkerhed: '{text}'")
    left, right = parts[0].strip(), parts[1].strip()
    l_num, l_unit = _split_num_unit(left)
    r_num, r_unit = _split_num_unit(right)

    # Relative percentage uncertainty: '1,4 s +- 2 %'
    if r_unit == "%":
        val = _parse_single(left, unit, delta)
        pct = float(r_num.replace(",", "."))
        if pct < 0:
            raise ValueError("usikkerheden skal være positiv")
        return val, abs(val) * (pct / 100.0)

    # Share unit when only one side carries it
    if not l_unit and r_unit:
        left_eff = f"{l_num} {r_unit}"
        right_eff = right
    elif l_unit and not r_unit:
        left_eff = left
        right_eff = f"{r_num} {l_unit}"
    else:
        left_eff = left
        right_eff = right

    val = _parse_single(left_eff, unit, delta)
    # Uncertainty is always a difference (so 20 °C ± 0.5 °C -> unc = 0.5 K, not 273.65 K)
    unc = abs(_parse_single(right_eff, unit, delta=True))
    return val, unc


def parse_quantity(text: str | float | int, unit: str = "", delta: bool = False) -> float:
    """Parse a value with optional unit (and optional ± uncertainty) and return its magnitude in ``unit``.

    A bare number is assumed to already be in ``unit``.
    """
    return parse_quantity_with_uncertainty(text, unit, delta)[0]


def convert(text: str, to: str, delta: bool = False) -> float:
    """Convert "36 km/h" to "m/s" (or any compatible unit)."""
    q = _quantity(_celsius(text, to), delta)
    if isinstance(q, float):
        raise ValueError("skriv en enhed efter tallet, fx '20 °C'")
    target = _normalize(to)
    if delta:
        target = re.sub(r"^deg([CF])$", r"delta_deg\1", target)
    return float(q.to(target).magnitude)


def to_si(text: str) -> tuple[float, str]:
    """Parse a quantity and return (magnitude in SI base units, SI unit string)."""
    q = _quantity(text)
    if isinstance(q, float):
        return q, ""
    base = q.to_base_units()
    return float(base.magnitude), f"{base.units:~P}"


def dimensionality(unit: str) -> str:
    if not unit:
        return "[]"
    return str(ureg.Quantity(1, _normalize(unit)).dimensionality)


def dimension_of(text: str) -> tuple[str | None, bool]:
    """Physical dimension of what the user typed ("1,5 kW", "1,4 +- 0,01 s", "kW", "°C") and whether it has a number.

    A bare number has no unit, so its dimension is unknown (None) rather than dimensionless.
    """
    if text and _PM_RE.search(text):
        left, right = _PM_RE.split(text.strip(), maxsplit=1)
        d1, n1 = dimension_of(left)
        if d1 is not None:
            return d1, n1
        d2, _ = dimension_of(right)
        return d2, n1
    if _BARE_C.search(text or "") and re.search(r"\d", text or ""):  # "20 C": a temperature here
        return str(ureg.Quantity(1, "degC").dimensionality), True
    s = _normalize(text)
    has_number = bool(re.match(r"^\s*[-+]?(\d|\.\d)", s)) and not re.match(r"^\s*1\s*/", s)  # "1/K" is a unit
    try:
        q = ureg.Quantity(s)
    except Exception:  # noqa: BLE001 - not a unit expression
        return None, has_number
    if isinstance(q, (int, float)) or q.dimensionless:
        return None, has_number
    return str(q.dimensionality), has_number


def pretty_unit(unit: str) -> str:
    """'m^2' -> 'm²', 'degC' -> '°C' for display."""
    if not unit:
        return ""
    try:
        u = f"{ureg.Unit(_normalize(unit)):~P}"
    except Exception:  # noqa: BLE001 - fall back to what the user typed
        return unit
    return u.replace("degC", "°C").replace("degF", "°F").replace("Δ°C", "°C").replace("Δ°F", "°F")


def fmt(x: float, sig: int = 4) -> str:
    """Format a number with ``sig`` significant digits; scientific notation outside 1e-3..1e5."""
    if x is None:
        return "—"
    if x == 0 or not math.isfinite(x):
        return str(x)
    exp = math.floor(math.log10(abs(x)))
    if -3 <= exp < 5:
        decimals = max(sig - 1 - exp, 0)
        return f"{x:.{decimals}f}"
    mant = x / 10**exp
    if round(abs(mant), sig - 1) >= 10:  # 9.9996 -> 10.00 rounds up a decade
        mant, exp = mant / 10, exp + 1
    return f"{mant:.{sig - 1}f}e{exp}"


def fmt_latex(x: float, sig: int = 4) -> str:
    """Format a number as LaTeX (scientific notation as ``a \\cdot 10^{b}``)."""
    s = fmt(x, sig)
    if "e" in s:
        m, e = s.split("e")
        return rf"{m}\cdot 10^{{{int(e)}}}"
    return s
