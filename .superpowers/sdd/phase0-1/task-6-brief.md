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

