### Task 1: Backend scaffold, data folder, settings API

**Files:**
- Create: `backend/pyproject.toml`, `backend/roombuilder/{__init__,main}.py`, `backend/roombuilder/storage/{__init__,db}.py`, `backend/roombuilder/api/{__init__,settings}.py`
- Test: `backend/tests/conftest.py`, `backend/tests/test_settings_api.py`

**Interfaces:**
- Produces:
  - `create_app(data_dir: Path | None = None) -> FastAPI`. If `data_dir` is `None`, it uses `ROOMBUILDER_DATA_DIR` or `~/RoomBuilder`, and creates the folder plus `projects/`.
  - `app.state.data_dir: Path`.
  - `storage.db.connect(data_dir: Path) -> sqlite3.Connection`, which creates the `settings(key TEXT PRIMARY KEY, value TEXT)` and `provider_profiles` tables.
  - `get_setting(conn, key: str, default: str | None = None) -> str | None`.
  - `set_setting(conn, key: str, value: str) -> None`.
  - `GET /api/health -> {"ok": true, "version": "0.1.0"}`.
  - `GET /api/settings -> {"units": "cm" | "in"}` (default `"cm"`).
  - `PUT /api/settings` with body `{"units": ...}`. An invalid value returns 422.
  - conftest fixture `client(tmp_path) -> TestClient` built from `create_app(tmp_path)`.

- [ ] **Step 1: Create `backend/pyproject.toml`.**
  - Package `roombuilder`, version 0.1.0, `requires-python = ">=3.14"`.
  - Dependencies: fastapi, uvicorn[standard], pydantic>=2, httpx, shapely, numpy, scipy, keyring.
  - `[project.optional-dependencies] dev`: pytest.
- [ ] **Step 2: Install into the existing venv.**
  - Run: `cd "/Users/pigeon/Project Heather" && venv/bin/python -m pip install -e "backend[dev]"`
  - Expected: installs successfully. If a package has no 3.14 wheel and fails to build, STOP and report it (Global Constraints).
- [ ] **Step 3: Write failing tests** in `tests/test_settings_api.py`:
  - `test_health` asserts `client.get("/api/health").json() == {"ok": True, "version": "0.1.0"}`.
  - `test_settings_default_units` asserts `units == "cm"`.
  - `test_settings_roundtrip` PUTs `{"units": "in"}`, then GET returns `"in"`.
  - `test_settings_invalid_units` PUT `{"units": "furlong"}` → 422.
  - `test_data_dir_created` asserts that `(tmp_path / "projects").is_dir()` and that `catalog.db` exists.
- [ ] **Step 4: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_settings_api.py -v`. Expected: FAIL (import error).
- [ ] **Step 5: Implement** `create_app`, `storage/db.py` and `api/settings.py` with the interfaces above. Open one connection per request through a FastAPI dependency (`check_same_thread=False` is unnecessary then).
- [ ] **Step 6: Run and confirm they pass.** Same command. Expected: 5 passed.

