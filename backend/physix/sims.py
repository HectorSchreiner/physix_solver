"""Catalogue of interactive simulations and visual guides (rendered in frontend/src/sims/).

The backend only keeps the catalogue: ids, titles and starting scenarios.
"""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Preset:
    id: str
    title: str


@dataclass
class Sim:
    id: str
    category: str
    title: str
    summary: str
    kind: str  # "simulation" | "guide" | "diagram"
    presets: list[Preset]
    solvers: list[str] = field(default_factory=list)  # related step-by-step solvers

    def to_dict(self) -> dict:
        raise NotImplementedError


SIMS: list[Sim] = []


def sims_for(category: str | None = None) -> list[dict]:
    raise NotImplementedError
