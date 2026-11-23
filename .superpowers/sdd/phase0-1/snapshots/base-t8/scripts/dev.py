"""Start backend (uvicorn) and frontend (vite) together; Ctrl-C stops both."""
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IS_WINDOWS = sys.platform == "win32"


def _stop(*_args):
    raise KeyboardInterrupt


def _kill_tree(p: subprocess.Popen) -> None:
    if p.poll() is not None:
        return
    if IS_WINDOWS:
        # terminate() on pnpm.cmd would kill only the wrapper and orphan node/vite.
        subprocess.run(
            ["taskkill", "/T", "/F", "/PID", str(p.pid)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        p.terminate()


def _teardown(procs: list) -> None:
    # Ignore further Ctrl-C / SIGTERM so cleanup always completes.
    signal.signal(signal.SIGINT, signal.SIG_IGN)
    signal.signal(signal.SIGTERM, signal.SIG_IGN)
    for p in procs:
        _kill_tree(p)
    for p in procs:
        try:
            p.wait(timeout=10)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()


def main() -> int:
    pnpm = shutil.which("pnpm.cmd" if IS_WINDOWS else "pnpm")
    if pnpm is None:
        print("error: pnpm not found on PATH; install it first (https://pnpm.io)", file=sys.stderr)
        return 1
    signal.signal(signal.SIGTERM, _stop)
    procs: list = []
    code = 0
    try:
        procs.append(subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "roombuilder.main:create_app",
             "--factory", "--reload", "--port", "8000"],
            cwd=ROOT / "backend",
        ))
        procs.append(subprocess.Popen([pnpm, "dev"], cwd=ROOT / "frontend"))
        while True:
            for p in procs:
                rc = p.poll()
                if rc is not None:
                    print(f"error: a child process exited (code {rc}); shutting down", file=sys.stderr)
                    code = rc or 1
                    return code
            time.sleep(0.5)
    except KeyboardInterrupt:
        return 0
    finally:
        _teardown(procs)


if __name__ == "__main__":
    sys.exit(main())
