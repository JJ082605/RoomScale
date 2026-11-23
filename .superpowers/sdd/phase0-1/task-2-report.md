# Task 2 report

Status: DONE (no git used)

## Implemented
- frontend/: Vite 8 react-ts scaffold (non-interactive: `pnpm create vite frontend --template react-ts --no-immediate --no-interactive`), deps added per brief, `"test": "vitest run"`. Demo content (assets, counter, logos) removed.
- frontend/vite.config.ts: proxy `/api` -> http://127.0.0.1:8000, port 5173, vitest jsdom env.
- frontend/src/api/client.ts: `api.get/put/post/del`, `ApiError {status, detail}` (erasableSyntaxOnly-compatible, no param properties).
- frontend/src/App.tsx: routes `/`, `/settings`, `/project/:id` (placeholders in src/pages/), header with nav links and health dot (polls /api/health every 5s; green when `ok === true`).
- scripts/dev.py: Popen uvicorn (sys.executable, cwd backend/) + `pnpm dev` (`pnpm.cmd` on Windows); Ctrl-C and SIGTERM terminate both.

## TDD
- RED: `pnpm vitest run src/api/client.test.ts` -> "Test Files 1 failed, no tests" (import of ./client unresolved).
- GREEN: same command -> 2 passed. Full `pnpm vitest run`: 2 passed, no warnings. `pnpm build` and `pnpm lint` clean.

## Smoke
Ran dev.py in background; `curl http://localhost:5173/api/health` -> `{"ok":true,"version":"0.1.0"} [200]` (proxy works); index served. Sent SIGTERM; both processes shut down cleanly; `lsof -i :8000 -i :5173` empty. (Ctrl-C not tested interactively; same code path via KeyboardInterrupt.)

## Notes / concerns
- Actual health payload is `{"ok":true,...}` (not `status`); the dot checks `ok`. Initial draft used `status` and was fixed after the smoke test.
- Browser rendering of the green dot not visually verified (no browser).
- Windows path untested.

## Fix round 1
Changes (scripts/dev.py): pnpm resolved up front via shutil.which (clear error, exit 1); both Popens inside the try with cleanup in finally; exit code is the failed child's non-zero code (or 1), 0 only on interrupt; teardown ignores SIGINT/SIGTERM and always terminate/wait/kill; on Windows teardown uses `taskkill /T /F /PID` (POSIX unchanged, untested on Windows). Removed frontend/README.md, public/ (icons.svg, favicon.svg) and the favicon link in index.html.
Verification: `pnpm vitest run` 2 passed; build clean. Smoke: health via proxy `{"ok":true,"version":"0.1.0"} [200]`, after SIGTERM ports 8000/5173 free. Port 8000 occupied by http.server: dev.py exit code 3 (uvicorn's), vite stopped, helper killed, ports free afterwards.
