"""Start backend (uvicorn) and frontend (vite) together; Ctrl-C stops both."""
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IS_WINDOWS = sys.platform == "win32"


def _stop(*_args):
    raise KeyboardInterrupt


def main() -> int:
    signal.signal(signal.SIGTERM, _stop)
    pnpm = "pnpm.cmd" if IS_WINDOWS else "pnpm"
    backend = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "roombuilder.main:create_app",
         "--factory", "--reload", "--port", "8000"],
        cwd=ROOT / "backend",
    )
    frontend = subprocess.Popen([pnpm, "dev"], cwd=ROOT / "frontend")
    procs = [backend, frontend]
    try:
        while all(p.poll() is None for p in procs):
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        for p in procs:
            if p.poll() is None:
                p.terminate()
        for p in procs:
            try:
                p.wait(timeout=10)
            except subprocess.TimeoutExpired:
                p.kill()
    return 0


if __name__ == "__main__":
    sys.exit(main())
