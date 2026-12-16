"""The server inside the desktop app: the same FastAPI app on 127.0.0.1, on the port the window gives it.

Frozen with PyInstaller into one program (see scripts/build_desktop.sh); the Tauri window starts it as a
sidecar and stops it when the window closes.
"""

from __future__ import annotations

import argparse
import os
import threading
import time


def _exit_with(pid: int) -> None:
    """Stop the server when the window's process `pid` is gone (also after a crash)."""
    if os.name == "nt":
        import ctypes

        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(0x00100000, False, pid)  # SYNCHRONIZE
        if handle:
            kernel32.WaitForSingleObject(handle, 0xFFFFFFFF)
        os._exit(0)
    while True:
        try:
            os.kill(pid, 0)  # POSIX: signal 0 only checks that the process exists
        except ProcessLookupError:
            os._exit(0)
        except PermissionError:
            pass
        time.sleep(1)


def main() -> None:
    import uvicorn

    from .app import app

    ap = argparse.ArgumentParser(description="Physix server for the desktop app")
    ap.add_argument("--port", type=int, required=True)
    ap.add_argument("--parent-pid", type=int, help="stop when this process (the window) exits")
    a = ap.parse_args()
    if a.parent_pid:
        threading.Thread(target=_exit_with, args=(a.parent_pid,), daemon=True).start()
    uvicorn.run(app, host="127.0.0.1", port=a.port, log_level="warning")


if __name__ == "__main__":
    main()
