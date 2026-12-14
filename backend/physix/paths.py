"""Project paths (overridable with PHYSIX_ROOT)."""

import os
from pathlib import Path

ROOT = Path(os.environ.get("PHYSIX_ROOT", Path(__file__).resolve().parents[2]))
DATA_DIR = ROOT / "data"
CONTENT_DIR = Path(__file__).resolve().parent / "content"
FRONTEND_DIST = ROOT / "frontend" / "dist"
