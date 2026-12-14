"""Run every exam question that has a linked solver and compare with the stored answer.

Usage: uv run physix-verify [--verbose] [exam-id ...]
"""

from __future__ import annotations

import sys


def check_question(q: dict) -> tuple[str, list[str], str]:
    """Return (status, selected, detail). status: ok | mismatch | error | unlinked | noanswer."""
    raise NotImplementedError


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    raise NotImplementedError


if __name__ == "__main__":
    raise SystemExit(main())
