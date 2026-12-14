"""Formula sheet used by the equation solver and the theory pages.

Each formula is a SymPy-parsable equation string. Symbols use plain ASCII
names; ``g``, ``G``, ``R`` etc. are filled from :data:`units.CONSTANTS`.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass
class Formula:
    id: str
    category: str
    name: str
    equation: str
    latex: str
    symbols: dict[str, str]  # symbol -> description (with SI unit)
    use: str = ""  # when to reach for this formula (shown on the formula sheet)


FORMULAS: list[Formula] = []


def formulas_for(category: str | None = None) -> list[dict]:
    raise NotImplementedError
