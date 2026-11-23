# Phase 0–1: Skeleton, Provider Settings and Room Drawer — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local web app that starts with one command. The user can configure AI providers (and test each connection), create a project, draw an exact room (any polygon, typed lengths, closure-gap handling, doors, windows, slopes, beams, surfaces), and see it live in 3D. Projects are saved to disk.

**Architecture:**
- **Frontend:** React + TypeScript with a 2D SVG plan editor and a React Three Fiber 3D view.
- **Backend:** local FastAPI. It owns persistence (SQLite plus project JSON files), API-key storage (OS keyring), provider connectivity, and the authoritative room geometry: validation, closure/diagonal reconciliation, height field and keep-out zones.
- **Division of work:** the frontend does interactive drawing and snapping, and calls the backend to validate and reconcile.

**Tech Stack:**
- **Backend:** Python 3.14 (existing `venv/`), FastAPI, Pydantic v2, httpx, Shapely, NumPy, SciPy, keyring, pytest.
- **Frontend:** Node 26, pnpm, Vite, React, TypeScript, react-router-dom, zustand, three, @react-three/fiber, @react-three/drei, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-22-room-builder-design.md` (§3, §4, §10 profiles only, §11, §12, §13 Phases 0–1)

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

## Review Focus

1. **A clockwise-drawn polygon** must be normalized to counter-clockwise. Opening `wall_id`s and offsets must be remapped so doors and windows stay where they physically are (Task 7 test `test_normalize_cw_preserves_openings`).
2. **Length input in any reasonable form** parses to the right mm, or gives a clear error. Inputs: bare numbers in the current unit, `3,5 m` with a comma decimal, `11' 6"`, `138in` (Task 10 tests).
3. **An unreachable provider, a timeout or a 401** gives `{ok: false, error: "<readable>"}` and never an HTTP 500 (Task 4 tests).
4. **A corrupt project file, or one with a newer `schema_version`,** gives a clear error and is never overwritten by autosave (Task 6 tests).
5. **A missing or broken keyring backend** (e.g. a headless Windows service) makes saving a key fail with a clear message, while the profile itself still saves (Task 3 test).

---

## File Structure

```
scripts/dev.py                      # cross-platform: starts uvicorn + vite together
shared/fixtures/height_cases.json   # height-field cases used by BOTH pytest and vitest
backend/
  pyproject.toml
  roombuilder/
    main.py                         # create_app(data_dir) -> FastAPI; mounts routers
    storage/db.py                   # SQLite connect + schema + settings key/value
    storage/projects.py             # project JSON save/load/list, migrations
    api/settings.py                 # /api/health, /api/settings
    api/providers.py                # /api/providers CRUD + test
    api/projects.py                 # /api/projects CRUD
    api/rooms.py                    # /api/rooms/validate, /api/rooms/reconcile, /api/rooms/derived
    ai/models.py                    # ProviderType, ProviderProfile, ModelInfo, TestResult
    ai/secrets.py                   # keyring wrapper
    ai/profiles.py                  # ProfileStore (SQLite CRUD)
    ai/providers/base.py            # Provider protocol + make_provider()
    ai/providers/openai_compat.py   # openai, google, openrouter, openai_compatible
    ai/providers/anthropic.py
    ai/providers/ollama.py
    geometry/room.py                # Pydantic room models
    geometry/validate.py            # normalize_orientation, validate_room, wall_descriptors
    geometry/derived.py             # height_at, keepout_zones, keeplow_zones
    geometry/reconcile.py           # reconcile(): closure traverse + diagonal least squares
  tests/ (mirrors the modules above)
frontend/
  package.json, vite.config.ts, tsconfig.json, index.html, playwright.config.ts
  src/main.tsx, src/App.tsx         # router: / (projects), /settings, /project/:id
  src/api/client.ts, src/api/types.ts
  src/settings/SettingsPage.tsx, ProviderForm.tsx
  src/projects/ProjectList.tsx
  src/room/units.ts                 # parseLength / formatLength
  src/room/store.ts                 # zustand editor store
  src/room/geometry.ts              # wallLength, snapPoint, rectangleRoom, heightAt (TS port)
  src/room/PlanEditor.tsx           # 2D SVG editor
  src/room/ClosureBanner.tsx
  src/room/panels/{OpeningsPanel,CeilingPanel,SurfacesPanel,WallPanel}.tsx
  src/room/buildRoomMesh.ts         # pure: Room -> mesh descriptors
  src/room/Room3D.tsx
  src/room/ProjectPage.tsx          # layout: plan | 3D | panels; autosave
  e2e/room.spec.ts
README.md
```

---

## Phase 0 — Skeleton and provider settings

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

### Task 3: Provider profiles and keyring secrets

**Files:**
- Create: `backend/roombuilder/ai/{__init__,models,secrets,profiles}.py`, `backend/roombuilder/api/providers.py`
- Test: `backend/tests/test_profiles.py`, plus an in-memory keyring fixture in `backend/tests/conftest.py`

**Interfaces:**
- Produces:
  - `ProviderType = Literal["ollama","openai","anthropic","google","openrouter","openai_compatible"]`.
  - `DEFAULT_BASE_URLS: dict[ProviderType, str | None]`:

    | Type | Default base URL |
    |---|---|
    | ollama | `http://localhost:11434` |
    | openai | `https://api.openai.com/v1` |
    | anthropic | `https://api.anthropic.com` |
    | google | `https://generativelanguage.googleapis.com/v1beta/openai` |
    | openrouter | `https://openrouter.ai/api/v1` |
    | openai_compatible | `None` (the user must supply one) |

  - `ProviderProfile(BaseModel)`: `id: str` (uuid4 hex), `name: str` (1–60 chars), `type: ProviderType`, `base_url: str`, `has_api_key: bool` (computed from the keyring on read).
  - `secrets.set_api_key(profile_id: str, key: str) -> None`, `get_api_key(profile_id) -> str | None`, `delete_api_key(profile_id) -> None`. A keyring failure raises `SecretStoreError(str)`.
  - `ProfileStore(conn)` with `list() -> list[ProviderProfile]`, `get(id) -> ProviderProfile` (raises `KeyError`), `create(name, type, base_url: str | None, api_key: str | None) -> tuple[ProviderProfile, str | None]` (the second element is a warning), `update(id, name?, base_url?, api_key?) -> tuple[ProviderProfile, str | None]`, and `delete(id)`, which also deletes the key.
  - Endpoints:
    - `GET /api/providers`.
    - `POST /api/providers` with body `{name, type, base_url?, api_key?}` → `{profile, warning}`.
    - `PUT /api/providers/{id}`.
    - `DELETE /api/providers/{id}` → 204.
    - An unknown id returns 404. `openai_compatible` without a `base_url` returns 422.
    - API keys never appear in any response.

- [ ] **Step 1: Write failing tests:**
  - `test_create_uses_default_base_url`: an ollama profile gets base_url `http://localhost:11434`.
  - `test_openai_compatible_requires_base_url` → 422.
  - `test_api_key_stored_in_keyring_not_db`: after creating with `api_key="sk-test"`, the response has `has_api_key is True`; `"sk-test"` is not in the response text; and `"sk-test"` is not in `catalog.db`'s bytes.
  - `test_delete_removes_key`.
  - `test_unknown_id_404`.
  - `test_keyring_failure_saves_profile_with_warning` (**Review Focus 5**): monkeypatch the keyring to raise. POST with a key → 200, `has_api_key is False`, and `warning` contains `"keyring"`.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_profiles.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** the modules above. The conftest provides an autouse in-memory `keyring.backend.KeyringBackend` subclass so tests never touch the real OS keychain.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 6 passed.

### Task 4: Provider adapters and test connection

**Files:**
- Create: `backend/roombuilder/ai/providers/{__init__,base,openai_compat,anthropic,ollama}.py`
- Modify: `backend/roombuilder/api/providers.py` (add the test endpoint)
- Test: `backend/tests/test_providers.py`

**Interfaces:**
- Consumes: `ProviderProfile`, `secrets.get_api_key` (Task 3).
- Produces:
  - `ModelInfo(BaseModel)`: `id: str`, `vision: bool | None` (None means unknown).
  - `TestResult(BaseModel)`: `ok: bool`, `models: list[ModelInfo] = []`, `error: str | None = None`.
  - `class Provider(Protocol)`: `def list_models(self) -> list[ModelInfo]`. Raises `ProviderError(message: str)` on any failure.
  - `make_provider(profile: ProviderProfile, api_key: str | None, client: httpx.Client | None = None) -> Provider`.
  - `POST /api/providers/{id}/test -> TestResult`. It always returns HTTP 200 for a known id. Failures go in `error`.
- Behavior per adapter (use a 10 s timeout):
  - **OpenAI-compatible** (`openai`, `google`, `openrouter`, `openai_compatible`): `GET {base_url}/models` with `Authorization: Bearer <key>` when a key exists → `data[].id`, with `vision=None`.
  - **Anthropic:** `GET {base_url}/v1/models` with headers `x-api-key` and `anthropic-version: 2023-06-01` → `data[].id`, with `vision=True`.
  - **Ollama:** `GET {base_url}/api/tags` → `models[].name`. For each model, `POST {base_url}/api/show {"model": name}`: `vision = "vision" in capabilities` if the `capabilities` key exists, otherwise `None`.
  - Error messages:

    | Failure | Message |
    |---|---|
    | Connection error | `Can't reach {base_url}. Is the server running and reachable on your network?` |
    | Timeout | `{base_url} didn't respond within 10 s.` |
    | 401 or 403 | `The server rejected the API key (HTTP {code}).` |
    | Other non-2xx | `HTTP {code}: {first 200 chars of body}` |
    | Unexpected JSON shape | `Unexpected response from server.` |

- [ ] **Step 1: Write failing tests** using `httpx.MockTransport`:
  - `test_openai_compat_lists_models`: `{"data":[{"id":"gpt-x"}]}` → `[ModelInfo(id="gpt-x", vision=None)]`, and the bearer header is sent.
  - `test_anthropic_headers_and_models`.
  - `test_ollama_tags_and_vision`: tags `[llava, llama3]`, with show returning `capabilities` `["completion","vision"]` and `["completion"]` respectively → vision `True` and `False`.
  - `test_ollama_show_without_capabilities_is_unknown` → `None`.
  - **Review Focus 3:** `test_connect_error_readable`, `test_timeout_readable`, `test_401_readable`, and `test_endpoint_returns_200_with_error` (the API endpoint with a failing transport → status 200, `ok` False, `error` non-empty).
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_providers.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** the adapters and the endpoint. The endpoint builds the provider through `make_provider` and catches `ProviderError` into `TestResult`. Allow injecting the transport into the app (e.g. `app.state.http_transport`) for testing.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 8 passed.

### Task 5: Settings page UI

**Files:**
- Create: `frontend/src/settings/SettingsPage.tsx`, `frontend/src/settings/ProviderForm.tsx`, `frontend/src/api/types.ts` (provider types)
- Test: `frontend/src/settings/ProviderForm.test.tsx`

**Interfaces:**
- Consumes: the `/api/settings` and `/api/providers*` endpoints (Tasks 1, 3 and 4).
- Produces:
  - TS types `ProviderType`, `ProviderProfile`, `ModelInfo`, `TestResult` that mirror the backend exactly.
  - SettingsPage sections:
    - **Units:** a cm/in toggle that PUTs to `/api/settings`.
    - **AI providers:** a list of profiles showing name, type, base_url and a "key saved" badge, with Edit, Delete (with confirm) and **Test** buttons. Test shows either the model list with 👁 marked on vision models, or the error text.
  - ProviderForm:
    - **Type selector:** pre-fills `base_url` from `DEFAULT_BASE_URLS` (mirrored in TS).
    - **API key field:** a password input. It's hidden for `ollama` but can be shown via an "uses a key" checkbox.
    - **Saving:** a server warning is shown inline.
- [ ] **Step 1: Write failing tests** with Vitest + jsdom + @testing-library/react (add it as a dev dependency):
  - `prefills base url when type changes`: select `openrouter`, expect the input value `https://openrouter.ai/api/v1`.
  - `requires base url for openai_compatible`: submitting an empty value shows "Base URL is required".
  - `hides key field for ollama by default`.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd frontend && pnpm vitest run src/settings`. Expected: FAIL.
- [ ] **Step 3: Implement** both components.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 3 passed.
- [ ] **Step 5: Manual check.** With `scripts/dev.py` running, add an Ollama profile at `http://localhost:11434` and press Test. Expected: either models listed or the readable "Can't reach…" error, with no blank screen and no console errors.

---

## Phase 1 — Room drawer

### Task 6: Room models and project storage

**Files:**
- Create: `backend/roombuilder/geometry/{__init__,room}.py`, `backend/roombuilder/storage/projects.py`, `backend/roombuilder/api/projects.py`
- Test: `backend/tests/test_room_models.py`, `backend/tests/test_projects.py`

**Interfaces:**
- Produces, in `geometry/room.py` (all lengths `int` mm, ids are short strings):
  - `Point(x: int, y: int)`.
  - `Wall(id: str, start: Point, thickness: int = 100)`.
  - `Door(id, wall_id: str, offset: int, width: int, height: int = 2000, hinge: Literal["start","end"] = "start", swing: Literal["in","out"] = "in")`. `hinge` is relative to the wall's direction. The UI labels it "hinge left/right as seen from inside".
  - `Window(id, wall_id, offset: int, width: int, sill_height: int = 900, height: int = 1200)`.
  - `CeilingSlope(id, wall_id, knee_height: int, angle_deg: float)` with angle in (0, 90).
  - `Beam(id, start: Point, end: Point, width: int, drop: int)`.
  - `Surfaces(wall_color: str = "#F2F0EB", floor_material: Literal["wood","tile","carpet","concrete","other"] = "wood", floor_color: str = "#B08B5E", ceiling_color: str = "#FFFFFF")`, with hex colors validated by `^#[0-9A-Fa-f]{6}$`.
  - `Diagonal(id, a: str, b: str, length: int)`, where `a` and `b` are wall ids whose `start` corners are measured.
  - `Room(walls: list[Wall], ceiling_height: int = 2500, doors: list[Door] = [], windows: list[Window] = [], slopes: list[CeilingSlope] = [], beams: list[Beam] = [], surfaces: Surfaces = Surfaces(), wall_measurements: dict[str, int] = {}, diagonals: list[Diagonal] = [], closure_wall_id: str | None = None)`.
  - `Project(schema_version: Literal[1] = 1, id: str, name: str, room: Room, created_at: datetime, updated_at: datetime)`.
- Produces, in `storage/projects.py`:
  - `CURRENT_SCHEMA_VERSION = 1`.
  - `MIGRATIONS: dict[int, Callable[[dict], dict]] = {}` (empty for now, keyed by from-version).
  - `save_project(data_dir, project) -> None`: an atomic write (temp file + `os.replace`) to `projects/<id>.json`.
  - `load_project(data_dir, id) -> Project`: applies migrations and raises `ProjectLoadError(message)` on bad JSON, a validation failure, or `schema_version > CURRENT_SCHEMA_VERSION`.
  - `list_projects(data_dir) -> list[ProjectSummary(id, name, updated_at, error: str | None)]`. Unreadable files are listed with `error` set, not skipped.
- Endpoints:
  - `GET /api/projects`.
  - `POST /api/projects {name}`: creates a project with a default 4000×3000 rectangular room. Walls `w1..w4` start at (0,0), (4000,0), (4000,3000), (0,3000).
  - `GET /api/projects/{id}`: 404 if missing; **409** with the `ProjectLoadError` message if unreadable.
  - `PUT /api/projects/{id} {name?, room?}`: **409 and the file is not modified** if the existing file is unreadable or newer.
  - `DELETE /api/projects/{id}`.
- [ ] **Step 1: Write failing tests:**
  - `test_room_defaults`: ceiling 2500, thickness 100.
  - `test_invalid_hex_rejected`.
  - `test_create_project_default_rectangle`: 4 walls with the coordinates above.
  - `test_roundtrip_save_load`.
  - **Review Focus 4:**
    - `test_corrupt_file_returns_409`: write `{not json` → GET 409, and the message contains "could not be read".
    - `test_newer_schema_returns_409_and_put_does_not_overwrite`: write a valid file with `schema_version: 2` → GET 409; PUT 409; the file bytes are unchanged.
    - `test_list_includes_broken_files_with_error`.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_room_models.py tests/test_projects.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement.** Note that `Project.schema_version: Literal[1]` alone would reject version 2 with a generic error. Check the version explicitly before validating so the message says "made by a newer version of Room Builder".
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 7 passed.

### Task 7: Room validation, orientation and wall descriptors

**Files:**
- Create: `backend/roombuilder/geometry/validate.py`, `backend/roombuilder/api/rooms.py`
- Test: `backend/tests/test_validate.py`

**Interfaces:**
- Consumes: `Room` and friends (Task 6).
- Produces:
  - `wall_length(room, wall_id) -> float`.
  - `normalize_orientation(room) -> Room`. If the polygon is clockwise (signed area < 0), it reverses the wall order and remaps every element attached to a wall:
    - The reversed wall from old `v[i+1]` to old `v[i]` takes old wall `i+1`'s id and start point.
    - Door/window offset becomes `L - offset - width`.
    - Door hinge `start` and `end` swap.
    - Slopes keep their physical wall.
    - Wall measurements move with their physical wall.
  - `RoomIssue(code: str, message: str, element_id: str | None)`. Codes:
    - `too_few_walls` (< 3)
    - `zero_length_wall` (< 10 mm)
    - `self_intersection` (Shapely `is_valid` on the polygon)
    - `opening_wall_missing`
    - `opening_out_of_wall` (offset < 0 or offset + width > wall length)
    - `openings_overlap` (on the same wall)
    - `slope_wall_missing`
    - `beam_outside_room`
    - `ceiling_too_low` (< 1500 mm)
  - `validate_room(room) -> list[RoomIssue]`.
  - `WallDescriptor(wall_id, length: int, has_door: bool, has_window: bool, is_longest: bool)`; `wall_descriptors(room) -> list[WallDescriptor]`.
  - `POST /api/rooms/validate {room}` → `{room: <normalized>, issues: [...], walls: [WallDescriptor]}`.
- [ ] **Step 1: Write failing tests:**
  - `test_valid_rectangle_no_issues`.
  - `test_bowtie_self_intersection`.
  - `test_door_past_wall_end`: a 900 mm door at offset 3500 on a 4000 mm wall → `opening_out_of_wall`.
  - `test_overlapping_window_and_door`.
  - `test_orphan_opening` → `opening_wall_missing`.
  - `test_descriptors_longest_and_flags`.
  - **Review Focus 1:** `test_normalize_cw_preserves_openings`. Build the same 4000×3000 room clockwise, with a door at offset 500, width 900 on the bottom wall (y=0) and hinge `start`. After normalizing: the polygon is counter-clockwise; the door sits on the wall whose segment spans y=0; the door's physical x-range is still [500, 1400] (or the mirrored equivalent with the hinge swapped so the hinge's physical position is unchanged); and the wall measurement for that physical wall is preserved.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_validate.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement.** Use Shapely `Polygon` for validity and area sign. Check overlaps with interval intersection per wall.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 7 passed.

### Task 8: Derived geometry (height field, keep-out and keep-low zones)

**Files:**
- Create: `backend/roombuilder/geometry/derived.py`, `shared/fixtures/height_cases.json`
- Modify: `backend/roombuilder/api/rooms.py` (add `POST /api/rooms/derived`)
- Test: `backend/tests/test_derived.py`

**Interfaces:**
- Consumes: `Room` (Task 6); a room already normalized by Task 7.
- Produces:
  - `height_at(room, x: float, y: float) -> float`: the minimum of
    - the ceiling height;
    - for each slope: `knee_height + d * tan(angle)`, where `d` is the perpendicular distance from the slope's wall line toward the inside, applying only where that value is below the ceiling;
    - for each beam: `ceiling_height - drop`, wherever the distance from the point to the beam segment is ≤ `width / 2`.
  - `keepout_zones(room) -> list[Zone(kind="door_swing", element_id, polygon: list[Point])]`: for in-swinging doors, the quarter-circle polygon (16 segments) of radius `width` centered at the hinge point, inside the room. Out-swinging doors produce nothing.
  - `keeplow_zones(room) -> list[Zone(kind="window", element_id, polygon, max_height=sill_height)]`: a rectangle `width × 500 mm` in front of each window. Define the constant `WINDOW_KEEP_LOW_DEPTH_MM = 500`.
  - `POST /api/rooms/derived {room}` → `{keepout: [...], keeplow: [...]}`.
  - Shared fixture `height_cases.json`: `[{room: Room, x, y, expected: float}]`, at least 6 cases:
    - a flat ceiling;
    - points under a slope at d = 0, 500 and 2000 (the last one capped at the ceiling);
    - on a beam's center line;
    - just outside a beam's width.
- [ ] **Step 1: Write the fixture and failing tests:**
  - `test_height_cases_fixture` (parametrized over the JSON, `abs=0.5`).
  - `test_slope_45deg`: knee 1000, 45°, d=500 → 1500.
  - `test_door_swing_quarter_circle`: an in-swinging door, width 800 → polygon area ≈ π·800²/4 within 2%, with every point inside the room.
  - `test_out_swing_no_keepout`.
  - `test_window_keeplow_rect`: area = width × 500, `max_height` = sill.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_derived.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement.** The inward normal of wall `i` on a counter-clockwise polygon is the wall direction rotated +90°.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: all pass.

### Task 9: Measurement reconciliation (closure gap and diagonals)

**Files:**
- Create: `backend/roombuilder/geometry/reconcile.py`
- Modify: `backend/roombuilder/api/rooms.py` (add `POST /api/rooms/reconcile`)
- Test: `backend/tests/test_reconcile.py`

**Interfaces:**
- Consumes: `Room`, `wall_length` (Tasks 6 and 7).
- Produces:
  - `Residual(ref_id: str, kind: Literal["wall","diagonal"], measured: int, actual: float, delta: float)`.
  - `ReconcileResult(room: Room, gap_mm: float, residuals: list[Residual])`.
  - `reconcile(room: Room) -> ReconcileResult`.
  - `POST /api/rooms/reconcile {room}` → `ReconcileResult`.
- Algorithm (the tests don't fully determine it, so it's spelled out here):
  - **No diagonals (traverse):**
    1. Let `k` be the index of `closure_wall_id`, or the last wall if it's None.
    2. Each wall keeps its current direction unit vector.
    3. Starting from `walls[k+1].start` (fixed in place), walk walls `k+1, …, k-1` (mod n). Each wall's length is `wall_measurements.get(id, current length)`.
    4. The final point is the new `walls[k].start`; wall `k` closes the polygon back to `walls[k+1].start`.
    5. `gap_mm` is the distance between where wall `k` *would* end if it, too, had its measured length and direction, and `walls[k+1].start`. It is 0 if wall `k` has no measurement.
    6. Residuals: one per measured wall, with `delta = actual - measured`.
  - **Diagonals present (least squares):**
    - Use `scipy.optimize.least_squares` over all vertex coordinates. Fix `walls[0].start` and the direction of wall 0 to remove rigid motion.
    - Residual terms:
      - each measured wall: `(len - measured)`;
      - each diagonal: `(dist - length)`;
      - each corner angle relative to its current angle: `0.05 * 1000 * Δangle_rad` (a weak prior that keeps the shape near what was drawn).
    - Start from the current vertices. Round the output to whole mm.
    - `gap_mm` = the RMS of the wall and diagonal residuals.
- [ ] **Step 1: Write failing tests:**
  - `test_rectangle_closes_no_gap`: measurements 4000/3000/4000/3000 → `gap_mm == 0`.
  - `test_gap_reported_on_closure_wall`: measurements [4000, 3000, 4000, 3032] with closure wall w4 → `gap_mm == pytest.approx(32, abs=0.5)`, the vertices are an unchanged 4000×3000 rectangle, and the w4 residual `delta ≈ -32`.
  - `test_choose_different_closure_wall`: the same measurements with closure wall w2 → w2's length becomes 3032 ± 0.5. Walls w1, w3 and w4 have the right lengths and directions; the shape remains a 4000-wide room.
  - `test_diagonal_fixes_skewed_quad`: true shape (0,0), (4000,0), (4300,3000), (0,2800), drawn roughly as a rectangle. Given all 4 side lengths plus the diagonal w1→w3 → every vertex is within 5 mm of the true shape after a rigid alignment.
  - `test_inconsistent_measurements_report_residuals`: an impossible triangle 1000/1000/3000 → it does not crash and residuals are non-zero.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_reconcile.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** `reconcile` per the algorithm above.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 5 passed.
- [ ] **Step 5: Run the whole backend suite.** Run: `cd backend && ../venv/bin/python -m pytest -v`. Expected: all pass.

### Task 10: Frontend room types, units, store and project list

**Files:**
- Create: `frontend/src/room/units.ts`, `frontend/src/room/store.ts`, `frontend/src/room/geometry.ts`, `frontend/src/projects/ProjectList.tsx`
- Modify: `frontend/src/api/types.ts` (add room types)
- Test: `frontend/src/room/units.test.ts`, `frontend/src/room/geometry.test.ts`

**Interfaces:**
- Consumes: the `/api/projects*` and `/api/rooms/*` endpoints (Tasks 6–9).
- Produces:
  - TS types mirroring Task 6 exactly: `Point`, `Wall`, `Door`, `Window`, `CeilingSlope`, `Beam`, `Surfaces`, `Diagonal`, `Room`, `Project`, `RoomIssue`, `WallDescriptor`, `Residual`, `ReconcileResult`, `Zone`.
  - `parseLength(text: string, unit: "cm" | "in"): number`. It returns integer mm and throws `LengthParseError(message)`.
  - `formatLength(mm: number, unit): string`. cm shows 1 decimal (e.g. `350.0 cm`); inches show feet and inches to the nearest 1/8″ (e.g. `11′ 5⅞″`).
  - `geometry.ts`:
    - `wallLength(room, wallId): number`
    - `wallSegment(room, wallId): [Point, Point]`
    - `rectangleRoom(widthMm, lengthMm): Room` (same ids and order as the backend default)
    - `snapPoint(prev: Point, raw: Point, opts: {angleSnap: boolean, gridMm: number}): Point`
    - `heightAt(room, x, y): number` (a port of Task 8)
  - `useRoomStore` (zustand) with state `{project, issues, wallInfo: WallDescriptor[], residuals, gapMm, keepout, keeplow, selected: {kind, id} | null, unit, blockedReason: string | null}` and actions:
    - `load(id)`
    - `setRoom(room)`: optimistic; then calls validate + reconcile + derived and stores the results
    - `select(sel)`
    - `save()`: PUT; on a 409 it sets a `blockedReason` and stops autosaving
  - `ProjectList`: lists projects (broken ones show their error and can't be opened), a "New project" button (prompts for a name, then POSTs and navigates), and delete with confirm.
- [ ] **Step 1: Write failing tests:**
  - `units.test.ts` (**Review Focus 2**):
    - `parseLength("350","cm") === 3500`
    - `parseLength("3,5 m","cm") === 3500`
    - `parseLength("3.5m","in") === 3500` (an explicit unit overrides the current one)
    - `parseLength("138in","cm") === 3505`
    - `parseLength("11' 6\"","cm") === 3505`
    - `parseLength("abc","cm")` throws `LengthParseError`
    - `parseLength("-5","cm")` throws
    - `formatLength(3505,"in") === "11′ 6″"`
    - `formatLength(3503,"cm") === "350.3 cm"`
  - `geometry.test.ts`:
    - `rectangleRoom(4000,3000)` has 4 walls at the backend default coordinates.
    - With angle snap on, snapping (1000,0)→(2000,30) gives y=0.
    - Snapping (0,0)→(1000,980) gives 45° (x == y).
    - With angle snap off, the point is unchanged apart from rounding to `gridMm`.
    - `heightAt` passes every case in `../../../shared/fixtures/height_cases.json` within 0.5.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd frontend && pnpm vitest run src/room`. Expected: FAIL.
- [ ] **Step 3: Implement** the modules above. Debounce the store's backend calls by 150 ms and autosave by 500 ms.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: all pass.

### Task 11: 2D plan editor with exact lengths and the closure gap

**Files:**
- Create: `frontend/src/room/PlanEditor.tsx`, `frontend/src/room/ClosureBanner.tsx`, `frontend/src/room/panels/WallPanel.tsx`, `frontend/src/room/ProjectPage.tsx`
- Test: `frontend/src/room/ClosureBanner.test.tsx`

**Interfaces:**
- Consumes: `useRoomStore`, `geometry.ts`, `units.ts` (Task 10).
- Produces UI behavior:
  - **PlanEditor:** an SVG with pan (drag on empty space) and zoom (wheel), scaled to fit the room on load.
    - Walls are drawn with their thickness (outward). Length labels use `formatLength`, with an "M" badge when the wall has a measurement.
    - Doors are drawn with swing arcs, windows as double lines, slopes as hatched bands, and beams as dashed rectangles.
    - Keep-out zones are drawn faint red, keep-low zones faint blue.
    - Issues highlight the offending element in red.
  - **Two ways to start:**
    - **Rectangle:** a width × length form → `rectangleRoom`.
    - **Draw:** click corners using `snapPoint`, with angle snap on by default and Shift to disable it. Clicking the first corner closes the shape. Esc cancels.
  - **Editing:** drag a corner to move it (snapped). Double-click a wall to insert a corner at its midpoint. Delete removes the selected corner (minimum 3 walls).
  - **WallPanel** (when a wall is selected):
    - A length input that parses with `parseLength` and sets `wall_measurements[id]`; reconcile then moves the geometry.
    - Thickness input.
    - "Use this wall to absorb the gap" (sets `closure_wall_id`).
    - "Clear measurement".
  - **Diagonal tool:** pick two corners, type a length → added to `room.diagonals`. Diagonals are listed with their residuals and can be deleted.
  - **ClosureBanner:**
    - Hidden when `gapMm < 0.5`.
    - Otherwise shows `The walls don't meet by {formatLength(gap)}.` plus buttons: "Choose which wall absorbs it" (enters a wall-pick mode) and "Add a diagonal measurement".
    - When residuals exist, it lists any whose `|delta| ≥ 5 mm` as `Wall {n}: tape {measured}, drawing {actual}`.
  - **ProjectPage layout:** toolbar | PlanEditor (left) | 3D view placeholder (right) | side panels. It shows a red banner when `blockedReason` is set (autosave stopped).
- [ ] **Step 1: Write failing tests** in `ClosureBanner.test.tsx`:
  - `hidden when gap below 0.5mm`.
  - `shows gap formatted in cm`: gap 32 → text contains `3.2 cm`.
  - `shows gap in inches when unit is in`.
  - `lists residuals at or above 5mm only`.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd frontend && pnpm vitest run src/room/ClosureBanner.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** the components above.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 4 passed.
- [ ] **Step 5: Manual check.**
  - Create a project and type 4000/3000/4000/3032 into the four walls. Expected: the banner says 3.2 cm.
  - Choose wall 2 to absorb. Expected: the shape updates.
  - Draw an L-shape with the Draw tool. Expected: right angles snap.

### Task 12: Openings, ceiling and surfaces panels

**Files:**
- Create: `frontend/src/room/panels/OpeningsPanel.tsx`, `CeilingPanel.tsx`, `SurfacesPanel.tsx`
- Modify: `frontend/src/room/PlanEditor.tsx` (drag doors/windows along walls, select them), `frontend/src/room/ProjectPage.tsx`
- Test: `frontend/src/room/panels/OpeningsPanel.test.tsx`

**Interfaces:**
- Consumes: `useRoomStore` (Task 10) and the `Door`/`Window`/`CeilingSlope`/`Beam`/`Surfaces` types.
- Produces UI behavior:
  - **OpeningsPanel:**
    - "Add door" and "Add window" add one to the selected wall (centered; defaults per Task 6, door width 800, window width 1000).
    - Fields: offset (from the wall start, with a label showing which corner), width, height, plus sill for windows. Every length field uses `parseLength`.
    - Doors also get a hinge left/right toggle and a swing in/out toggle.
  - **Dragging:** dragging an opening in the plan slides it along its wall, clamped to `[0, L - width]`.
  - **CeilingPanel:**
    - Ceiling height.
    - Slopes: pick a wall, then knee height and angle. A "rise over depth" helper converts to an angle: `atan(rise/depth)` in degrees, rounded to 0.1.
    - Beams: click two points in the plan, then enter width and drop.
  - **SurfacesPanel:** color pickers for walls, floor and ceiling, plus a floor material select.
- [ ] **Step 1: Write failing tests:**
  - `adds door centered on selected wall`: on a 4000 mm wall, a door width 800 → offset 1600.
  - `rejects offset that pushes door past wall end` shows an inline error and doesn't change the store.
  - `rise over depth converts to angle`: rise 1000, depth 1000 → 45.0.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd frontend && pnpm vitest run src/room/panels`. Expected: FAIL.
- [ ] **Step 3: Implement** the panels and the plan dragging.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 3 passed.

### Task 13: Live 3D view

**Files:**
- Create: `frontend/src/room/buildRoomMesh.ts`, `frontend/src/room/Room3D.tsx`
- Modify: `frontend/src/room/ProjectPage.tsx` (replace the 3D placeholder)
- Test: `frontend/src/room/buildRoomMesh.test.ts`

**Interfaces:**
- Consumes: `Room`, `heightAt` (Task 10).
- Produces:
  - `buildRoomMesh(room: Room, opts?: {ceilingGridMm?: number}) -> RoomMesh`, where
    `RoomMesh = { floor: {positions: Float32Array, indices: Uint32Array}, walls: WallMesh[], ceiling: {positions, indices}, beams: {center: [x,y,z], size: [w,d,h], rotationY: number}[] }`.
    Coordinates are in **meters**, with y up (three.js convention): plan `(x, y)` maps to three `(x/1000, *, -y/1000)`.
  - `WallMesh = {wallId, positions, indices}`:
    - The wall is a vertical slab from the interior face extruded outward by its thickness.
    - Its top edge follows `heightAt` sampled every `ceilingGridMm` (default 250) along the wall.
    - Rectangular holes are cut for doors (0 → height) and windows (sill → sill + height).
  - Ceiling: the floor polygon triangulated with `THREE.ShapeUtils.triangulateShape`, subdivided on a `ceilingGridMm` grid, with each vertex's height set from `heightAt`. This gives correct slopes.
  - `Room3D`: a React Three Fiber `<Canvas>` with OrbitControls and soft ambient plus directional light.
    - Walls use `side: FrontSide` facing inward, so walls nearest the camera disappear (dollhouse view).
    - The ceiling is hidden by default, with a "show ceiling" toggle.
    - Materials use the `surfaces` colors.
    - The view re-renders on every store change.
- [ ] **Step 1: Write failing tests:**
  - `floor area matches polygon`: for a 4000×3000 room, the sum of triangle areas = 12.0 m² ± 0.001.
  - `wall count equals walls`.
  - `door makes a hole`: the wall's face area is reduced by width × height (0.8 × 2.0 m) within 1%.
  - `wall top follows slope`: knee 1000, 45° slope on w1 → the w1 wall top height is 1.0 m everywhere; the opposite wall's top height is min(2.5, ...) per `heightAt`.
  - `ceiling vertices match heightAt`: every ceiling vertex's y equals `heightAt(...)/1000` within 0.001.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd frontend && pnpm vitest run src/room/buildRoomMesh.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `buildRoomMesh` and `Room3D`. Wall holes: build each wall face as a `THREE.Shape` in wall-local 2D coordinates, with hole `Path`s and the top edge following the sampled heights, then triangulate and extrude by the thickness.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 5 passed.
- [ ] **Step 5: Manual check.** Add a slope and a door in the plan. Expected: the 3D view updates within about 200 ms; the sloped ceiling is visible with "show ceiling" on; the door appears as a hole.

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
