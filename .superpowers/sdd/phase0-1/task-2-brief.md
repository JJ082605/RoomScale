### Task 2: Frontend scaffold and one-command dev runner

**Files:**
- Create: `frontend/` (Vite React-TS template), `frontend/src/api/client.ts`, `frontend/src/App.tsx`, `scripts/dev.py`
- Test: `frontend/src/api/client.test.ts`

**Interfaces:**
- Consumes: `GET /api/health`, `GET/PUT /api/settings` (Task 1).
- Produces:
  - `api.get<T>(path: string): Promise<T>`, `api.put<T>(path, body)`, `api.post<T>(path, body)`, `api.del(path)`. All throw `ApiError {status: number, detail: string}` on a non-2xx response.
  - Routes: `/` → `ProjectList` (placeholder), `/settings` → `SettingsPage` (placeholder), `/project/:id` → `ProjectPage` (placeholder).
  - A header with nav links and a health dot (green when `/api/health` is ok).
- Setup: `vite.config.ts` proxies `/api` to `http://127.0.0.1:8000`.
- `scripts/dev.py`:
  - Starts `uvicorn roombuilder.main:create_app --factory --reload --port 8000` from `backend/` using the current interpreter (`sys.executable`).
  - Starts `pnpm dev` in `frontend/`.
  - Forwards Ctrl-C to both. Works on macOS and Windows: use `subprocess.Popen`, no shell-specific syntax.

- [ ] **Step 1: Scaffold the frontend.** Run `pnpm create vite frontend --template react-ts`, then in `frontend/` run `pnpm add react-router-dom zustand three @react-three/fiber @react-three/drei` and `pnpm add -D vitest @types/three @playwright/test jsdom`. Add the script `"test": "vitest run"`.
- [ ] **Step 2: Write a failing test** in `client.test.ts`:
  - `throws ApiError with status and detail on 404`: mock `fetch` to return 404 with `{"detail":"nope"}`, then expect a rejection matching `{status: 404, detail: "nope"}`.
  - `parses JSON on 200`.
- [ ] **Step 3: Run and confirm it fails.** Run: `cd frontend && pnpm vitest run src/api/client.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** `client.ts`, `App.tsx` (routes, header, health dot) and `scripts/dev.py`.
- [ ] **Step 5: Run and confirm it passes.** Same command. Expected: 2 passed.
- [ ] **Step 6: Manual smoke test.** Run `venv/bin/python scripts/dev.py` and open `http://localhost:5173`. Expected: the header shows a green health dot. Ctrl-C stops both processes, and `lsof -i :8000` shows nothing left running.

