#!/usr/bin/env bash
# Build the Physix desktop app (Tauri) on this machine.
#   nix develop --command scripts/build_desktop.sh            # build + installers in desktop/src-tauri/target/release/bundle
#   nix develop --command scripts/build_desktop.sh --install  # …and install for this user (~/.local, app menu entry)
#
# 1. the frontend (Vite), 2. the server frozen into one program (PyInstaller, the Tauri "sidecar"),
# 3. the Tauri window. Exam exercises in content/topics/local are NOT bundled (copyright): the app reads
# them from your data folder, ~/.local/share/physix/exercises/ (Windows: %APPDATA%\physix\exercises).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD

echo "== frontend"
(cd frontend && npm ci --silent && npm run build)

echo "== server (PyInstaller)"
TRIPLE=$(rustc -vV | sed -n 's/^host: //p')
STAGE=build/desktop-stage
rm -rf "$STAGE" && mkdir -p "$STAGE"
rsync -a --exclude 'topics/local' --exclude '__pycache__' backend/physix/content/ "$STAGE/content/"
uv run --group dev pyinstaller --noconfirm --clean --onefile --log-level WARN \
  --name "physix-server-$TRIPLE" \
  --distpath desktop/src-tauri/binaries --workpath build/pyinstaller --specpath build/pyinstaller \
  --paths backend \
  --add-data "$ROOT/frontend/dist:frontend/dist" \
  --add-data "$ROOT/$STAGE/content:physix/content" \
  --collect-data pint --collect-submodules uvicorn --collect-submodules physix \
  scripts/desktop_server_entry.py

echo "== window (Tauri)"
BUNDLES=${BUNDLES:-deb}
(cd desktop/src-tauri && cargo tauri build --bundles "$BUNDLES")

REL=desktop/src-tauri/target/release
echo "built: $REL/physix-desktop (+ physix-server) and $REL/bundle/"

if [[ "${1:-}" == "--install" ]]; then
  DEST=$HOME/.local/lib/physix-desktop
  mkdir -p "$DEST" "$HOME/.local/bin" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/128x128/apps"
  install -m755 "$REL/physix-desktop" "$REL/physix-server" "$DEST/"
  ln -sf "$DEST/physix-desktop" "$HOME/.local/bin/physix-desktop"
  install -m644 desktop/src-tauri/icons/128x128.png "$HOME/.local/share/icons/hicolor/128x128/apps/physix.png"
  cat > "$HOME/.local/share/applications/physix.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Physix
Comment=Formler, opgave-solver og eksamenssæt til 10060 Fysik (offline)
Exec=$DEST/physix-desktop
Icon=physix
Categories=Education;Science;
Terminal=false
DESKTOP
  # your own exam exercises (git-ignored, never bundled) go to your data folder, where the app reads them
  EX="${XDG_DATA_HOME:-$HOME/.local/share}/physix/exercises"
  if ls backend/physix/content/topics/local/*.exercises.yaml > /dev/null 2>&1; then
    mkdir -p "$EX" && cp backend/physix/content/topics/local/*.exercises.yaml "$EX/"
    echo "copied your local exam exercises to $EX"
  fi
  echo "installed: $DEST, ~/.local/bin/physix-desktop and an app menu entry (Physix)"
fi
