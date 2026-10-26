"""Unit handling and physical constants.

All solvers work in SI internally. User input such as "6.00 m/s", "10 km",
"120 °C" or "1 atm" is converted to the SI unit declared by the solver input.
"""

from __future__ import annotations

import math
import re

import pint

ureg = pint.UnitRegistry(autoconvert_offset_to_baseunit=True)
ureg.define("rpm_ = revolution / minute")
Q_ = ureg.Quantity

# DTU courses use g = 9.82 m/s^2 unless stated otherwise.
G_ACCEL = 9.82
G_GRAV = 6.674e-11
R_GAS = 8.314
K_B = 1.380649e-23
N_A = 6.02214076e23
EV = 1.602e-19
ATM = 101325.0
C_LIGHT = 2.998e8

CONSTANTS = {
    "g": (G_ACCEL, "m/s^2", "Gravitational acceleration (DTU convention)"),
    "G": (G_GRAV, "N*m^2/kg^2", "Gravitational constant"),
    "R": (R_GAS, "J/(mol*K)", "Gas constant"),
    "k_B": (K_B, "J/K", "Boltzmann constant"),
    "N_A": (N_A, "1/mol", "Avogadro constant"),
    "eV": (EV, "J", "Electron volt"),
    "atm": (ATM, "Pa", "Standard atmosphere"),
    "c": (C_LIGHT, "m/s", "Speed of light"),
}

_REPLACEMENTS = [
    ("·", "*"), ("⋅", "*"), ("×", "*"), ("−", "-"), ("²", "^2"), ("³", "^3"),
    ("℃", "degC"), ("°C", "degC"), ("° C", "degC"), ("°", "deg"), ("Ω", "ohm"),
    ("µ", "u"), ("μ", "u"),
]


def _normalize(text: str) -> str:
    s = text.strip()
    for a, b in _REPLACEMENTS:
        s = s.replace(a, b)
    # "1.07e24", "1.07*10^24", "1.07 · 10^24"
    s = re.sub(r"(\d)\s*\*\s*10\s*\^\s*([+-]?\d+)", r"\1e\2", s)
    s = s.replace(",", ".") if re.fullmatch(r"[-+]?\d+,\d+.*", s) else s
    return s


def parse_quantity(text: str | float | int, unit: str = "") -> float:
    """Parse a value with optional unit and return its magnitude in `unit`.

    A bare number is assumed to already be in `unit`.
    """
    if isinstance(text, (int, float)):
        return float(text)
    s = _normalize(text)
    if not s:
        raise ValueError("empty value")
    try:
        return float(s)
    except ValueError:
        pass
    q = ureg.Quantity(s)
    if not unit:
        if isinstance(q, (int, float)):
            return float(q)
        return float(q.to_base_units().magnitude)
    if isinstance(q, (int, float)):
        return float(q)
    if q.dimensionless and unit in ("", "1"):
        return float(q.to("dimensionless").magnitude)
    return float(q.to(unit).magnitude)


def to_si(text: str) -> tuple[float, str]:
    """Parse a quantity and return (SI magnitude, SI unit string)."""
    s = _normalize(text)
    try:
        return float(s), ""
    except ValueError:
        pass
    q = ureg.Quantity(s)
    if isinstance(q, (int, float)):
        return float(q), ""
    base = q.to_base_units()
    return float(base.magnitude), f"{base.units:~}"


def dimensionality(unit: str) -> str:
    if not unit:
        return "[]"
    return str(ureg.Quantity(1, _normalize(unit)).dimensionality)


def fmt(x: float, sig: int = 4) -> str:
    """Format a number with `sig` significant digits, using scientific notation when needed."""
    if x is None:
        return "—"
    if isinstance(x, complex):
        return f"{fmt(x.real, sig)} + {fmt(x.imag, sig)}i"
    if x == 0 or not math.isfinite(x):
        return str(x)
    exp = math.floor(math.log10(abs(x)))
    if -3 <= exp < 5:
        decimals = max(sig - 1 - exp, 0)
        return f"{x:.{decimals}f}"
    mant = x / 10**exp
    return f"{mant:.{sig - 1}f}e{exp}"


def fmt_latex(x: float, sig: int = 4) -> str:
    s = fmt(x, sig)
    if "e" in s:
        m, e = s.split("e")
        return rf"{m}\cdot 10^{{{int(e)}}}"
    return s
