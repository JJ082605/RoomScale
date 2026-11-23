### Task 14: End-to-end test and README

**Files:**
- Create: `frontend/playwright.config.ts`, `frontend/e2e/room.spec.ts`, `README.md`

**Interfaces:**
- Consumes: the whole app.
- Produces:
  - **Playwright config:** `webServer` runs `python scripts/dev.py` with `ROOMBUILDER_DATA_DIR` set to a fresh temp directory, and waits for `http://localhost:5173`.
  - **README.md**, for the user as reader:
    - What the app is.
    - Status (Phases 0–1 done, later phases listed).
    - Setup on **Mac** (venv, `pip install -e "backend[dev]"`, `pnpm install`).
    - Setup on **Windows** (`py -3.14 -m venv venv`, `venv\Scripts\python -m pip install -e "backend[dev]"`).
    - Run (`python scripts/dev.py`).
    - Where data lives and how to move a project between machines (copy `projects/<id>.json` until export lands in Phase 5).
    - **Adding AI providers**, including running Ollama on the 5090 PC so the Mac can reach it: set the `OLLAMA_HOST=0.0.0.0` environment variable on the PC, restart Ollama, allow port 11434 through Windows Firewall on the private network, and use `http://<pc-ip>:11434` in the profile.
    - Running the tests.
    - Known limits.
- [ ] **Step 1: Write the failing e2e test** `draw room, add door, save, reopen`:
  1. Create project "E2E".
  2. Rectangle 400 × 300 cm.
  3. Select wall 1 and type `410`. Expect the closure banner to show `10.0 cm`.
  4. Pick wall 3 to absorb. Expect the banner to be hidden.
  5. Select wall 1 and add a door.
  6. Reload the page. Expect wall 1 labeled `410.0 cm`, 1 door present, and the 3D canvas rendered (the `canvas` element is visible).
- [ ] **Step 2: Run it.** Run: `cd frontend && pnpm exec playwright install chromium && pnpm exec playwright test`. Expected: FAIL first if any wiring is missing; fix until it passes.
- [ ] **Step 3: Write `README.md`** per the contents above.
- [ ] **Step 4: Run every test.** Run: `cd backend && ../venv/bin/python -m pytest -q && cd ../frontend && pnpm vitest run && pnpm exec playwright test`. Expected: all pass. Report the exact counts.

---

## Deferred (later plans, per spec §13)

- **Routing and presets:** AI job routing, presets, the vision-capability check and the usage log go in the Phase 4 plan, where the AI jobs exist.
- **Polish:** undo/redo, exports, a settings UI for the data folder location, and project import go in Phase 5.
- **Photo-capture fields:** the `verified` and `confidence` fields on room elements go in Phase 2, as `schema_version` 2 with a migration.
