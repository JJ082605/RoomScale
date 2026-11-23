# Global context for every task (read with your brief)

Project root: /Users/pigeon/Project Heather  (path contains a space: always quote it)
Environment: macOS, Python 3.14 venv at ./venv (use venv/bin/python), Node 26, pnpm. NOT a git repository.

## HARD RULE: no git
Never run git init, git add, git commit or git push. There are no commit steps. Ignore any template text about committing.

## Global Constraints

- **NEVER run `git commit` or `git push`**, and don't `git init`. This is a standing user rule; the plan has no commit steps.
- **Units:** all lengths in the backend and in stored data are **integer millimeters**. The display switches between cm and inches.
- **Polygon:** stored counter-clockwise. Wall `i` runs from `walls[i].start` to `walls[(i+1) % n].start`. The polygon is the **interior** face, which is what a tape measures; thickness extrudes outward.
- **API keys:** stored only in the OS keyring (service name `room-builder`), never in SQLite, JSON or logs.
- **Data folder:** `ROOMBUILDER_DATA_DIR` env var, defaulting to `~/RoomBuilder`. It contains `catalog.db` and `projects/`. (A settings UI for the data folder location is deferred to Phase 5.)
- **Project files:** carry `schema_version`; the current version is `1`.
- **Spec values to use exactly:**
  - Default ceiling height **2500 mm**.
  - Default wall thickness **100 mm**.
  - Snapping to **90°/45°** on by default.
  - Closure gap shown to 0.1 cm.
  - Model scale flag threshold 2% (not used until Phase 3).
- **Provider types:** `ollama`, `openai`, `anthropic`, `google`, `openrouter`, `openai_compatible`.
- **Commands:** run backend tests from `backend/` with `../venv/bin/python -m pytest`, and frontend tests from `frontend/` with `pnpm vitest run`.
- **Python version check:** if a dependency has no Python 3.14 wheel, stop and report it. Don't silently switch Python versions.


## Controller rulings that may affect you
Ruling: T1 creates only the `settings` table; T3 creates `provider_profiles` (idempotent CREATE IF NOT EXISTS in ProfileStore or db.connect extended in T3). — Why: T3 owns the schema. — Cost if wrong: trivial.
Ruling: `/api/rooms/derived` and `/api/rooms/reconcile` call `normalize_orientation` on input before computing. — Why: T8/T9 assume CCW; the API must not trust the client. — Cost if wrong: one extra pass per call.
Ruling: the frontend store order is reconcile first, then validate + derived on the reconciled room. — Why: reconcile moves geometry; validating the pre-reconcile room would show stale issues. — Cost if wrong: an extra round trip.
Ruling: the Playwright webServer command uses the venv interpreter (`../venv/bin/python ../scripts/dev.py` from frontend/) with `reuseExistingServer: false`. — Why: system `python` on macOS isn't the venv. — Cost if wrong: Windows users run e2e differently (README notes it).
Ruling: T7 normalize test must assert the door's physical x-range is [500,1400] and the physical hinge point stays at x=500 (hinge flag swaps start→end). — Why: removes "or mirrored equivalent" ambiguity. — Cost if wrong: none.
Ruling: Sketch is the source of truth. project.room = the room as drawn plus its measurements (saved). The reconciled room (`exact`) is display-only, recomputed on every change, and never saved or fed back. CW→CCW normalization is adopted back into the sketch. Editors render `exact` (falling back to the sketch); edits modify the sketch.
