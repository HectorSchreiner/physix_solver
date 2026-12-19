---
name: desktop-build
description: >-
  Use this skill when building, packaging, installing, or debugging the Physix
  Tauri + PyInstaller desktop application on Linux.
---

# Physix Desktop Build (Tauri + PyInstaller)

The desktop app bundles three layers via `scripts/build_desktop.sh`:
1. **Frontend** (`frontend/dist` via Vite)
2. **Backend sidecar** (`physix-server-<target-triple>` via PyInstaller from
   `scripts/desktop_server_entry.py`)
3. **Desktop shell** (`desktop/src-tauri` via `cargo tauri build`)

## Commands

Run inside the Nix dev shell so Rust, Tauri, Node, and Python tooling match:

```bash
# Build binary + .deb bundle in desktop/src-tauri/target/release/bundle/
nix develop --command scripts/build_desktop.sh

# Build and install for the current user (~/.local/bin/physix-desktop + app menu)
nix develop --command scripts/build_desktop.sh --install
```

Override bundle formats with `BUNDLES` if needed (default: `deb`).

## Privacy & Packaging Checks

- `backend/physix/content/topics/local/` is **excluded** from the PyInstaller
  staging directory (`build/desktop-stage`) so copyrighted exam exercises are
  never bundled into release artifacts.
- At runtime, the desktop app reads user-local exercises from
  `~/.local/share/physix/exercises/` (Linux) or `%APPDATA%\physix\exercises`
  (Windows). `--install` copies local exercises there automatically.
- Never commit build outputs under `build/` or `desktop/src-tauri/target/` or
  `desktop/src-tauri/binaries/`.

## Troubleshooting

- **Missing hidden imports in PyInstaller**: check `--collect-data` /
  `--collect-submodules` flags in `scripts/build_desktop.sh` and test the
  generated sidecar binary directly before packaging Tauri.
- **Stale frontend**: ensure `frontend/dist` was rebuilt before PyInstaller
  packs it.
- **Smoke test**: run `uv run pytest -q` and `uv run python scripts/ui_check.py`
  against the web build before cutting a desktop build.
