"""Project paths (overridable with PHYSIX_ROOT).

In the desktop app the server is one frozen program (PyInstaller): its files sit under sys._MEIPASS.
"""

import os
import sys
from pathlib import Path

_FROZEN = getattr(sys, "_MEIPASS", None)
ROOT = Path(os.environ.get("PHYSIX_ROOT", _FROZEN or Path(__file__).resolve().parents[2]))
DATA_DIR = ROOT / "data"
CONTENT_DIR = (Path(_FROZEN) / "physix" / "content") if _FROZEN else Path(__file__).resolve().parent / "content"
FRONTEND_DIST = ROOT / "frontend" / "dist"
