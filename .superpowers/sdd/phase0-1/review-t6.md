# Review package: base-t6 -> head-t6 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Only in backend/roombuilder/api: projects.py
Only in backend/roombuilder: geometry
Files backend/roombuilder/main.py and backend/roombuilder/main.py differ
Only in backend/roombuilder/storage: projects.py
Only in backend/tests: test_projects.py
Only in backend/tests: test_room_models.py

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t6/backend/roombuilder/api/projects.py head-t6/backend/roombuilder/api/projects.py
--- base-t6/backend/roombuilder/api/projects.py	1969-12-31 19:00:00
+++ head-t6/backend/roombuilder/api/projects.py	2026-11-22 20:16:18
@@ -0,0 +1,82 @@
+import re
+import uuid
+from datetime import datetime, timezone
+from pathlib import Path
+
+from fastapi import APIRouter, HTTPException, Request, Response
+from pydantic import BaseModel
+
+from roombuilder.geometry.room import Point, Project, Room, Wall
+from roombuilder.storage import projects as store
+
+router = APIRouter()
+
+_ID_RE = re.compile(r"^[0-9a-f]{32}$")
+
+
+class CreateBody(BaseModel):
+    name: str
+
+
+class UpdateBody(BaseModel):
+    name: str | None = None
+    room: Room | None = None
+
+
+def _data_dir(request: Request) -> Path:
+    return request.app.state.data_dir
+
+
+def _checked_id(id: str) -> str:
+    if not _ID_RE.match(id):
+        raise HTTPException(404, "Project not found")
+    return id
+
+
+def _load(request: Request, id: str) -> Project:
+    _checked_id(id)
+    try:
+        return store.load_project(_data_dir(request), id)
+    except FileNotFoundError:
+        raise HTTPException(404, "Project not found")
+    except store.ProjectLoadError as e:
+        raise HTTPException(409, e.message)
+
+
+@router.get("/projects")
+def list_projects(request: Request) -> list[store.ProjectSummary]:
+    return store.list_projects(_data_dir(request))
+
+
+@router.post("/projects")
+def create_project(body: CreateBody, request: Request) -> Project:
+    now = datetime.now(timezone.utc)
+    corners = [(0, 0), (4000, 0), (4000, 3000), (0, 3000)]
+    room = Room(walls=[Wall(id=f"w{i + 1}", start=Point(x=x, y=y)) for i, (x, y) in enumerate(corners)])
+    project = Project(id=uuid.uuid4().hex, name=body.name, room=room, created_at=now, updated_at=now)
+    store.save_project(_data_dir(request), project)
+    return project
+
+
+@router.get("/projects/{id}")
+def get_project(id: str, request: Request) -> Project:
+    return _load(request, id)
+
+
+@router.put("/projects/{id}")
+def update_project(id: str, body: UpdateBody, request: Request) -> Project:
+    project = _load(request, id)
+    if body.name is not None:
+        project.name = body.name
+    if body.room is not None:
+        project.room = body.room
+    project.updated_at = datetime.now(timezone.utc)
+    store.save_project(_data_dir(request), project)
+    return project
+
+
+@router.delete("/projects/{id}", status_code=204)
+def delete_project(id: str, request: Request) -> Response:
+    _checked_id(id)
+    store.project_path(_data_dir(request), id).unlink(missing_ok=True)
+    return Response(status_code=204)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t6/backend/roombuilder/geometry/room.py head-t6/backend/roombuilder/geometry/room.py
--- base-t6/backend/roombuilder/geometry/room.py	1969-12-31 19:00:00
+++ head-t6/backend/roombuilder/geometry/room.py	2026-11-22 20:16:18
@@ -0,0 +1,87 @@
+from datetime import datetime
+from typing import Annotated, Literal
+
+from pydantic import BaseModel, Field, StringConstraints
+
+HexColor = Annotated[str, StringConstraints(pattern=r"^#[0-9A-Fa-f]{6}$")]
+
+
+class Point(BaseModel):
+    x: int
+    y: int
+
+
+class Wall(BaseModel):
+    id: str
+    start: Point
+    thickness: int = 100
+
+
+class Door(BaseModel):
+    id: str
+    wall_id: str
+    offset: int
+    width: int
+    height: int = 2000
+    hinge: Literal["start", "end"] = "start"
+    swing: Literal["in", "out"] = "in"
+
+
+class Window(BaseModel):
+    id: str
+    wall_id: str
+    offset: int
+    width: int
+    sill_height: int = 900
+    height: int = 1200
+
+
+class CeilingSlope(BaseModel):
+    id: str
+    wall_id: str
+    knee_height: int
+    angle_deg: float = Field(gt=0, lt=90)
+
+
+class Beam(BaseModel):
+    id: str
+    start: Point
+    end: Point
+    width: int
+    drop: int
+
+
+class Surfaces(BaseModel):
+    wall_color: HexColor = "#F2F0EB"
+    floor_material: Literal["wood", "tile", "carpet", "concrete", "other"] = "wood"
+    floor_color: HexColor = "#B08B5E"
+    ceiling_color: HexColor = "#FFFFFF"
+
+
+class Diagonal(BaseModel):
+    id: str
+    a: str
+    b: str
+    length: int
+
+
+class Room(BaseModel):
+    walls: list[Wall]
+    ceiling_height: int = 2500
+    doors: list[Door] = Field(default_factory=list)
+    windows: list[Window] = Field(default_factory=list)
+    slopes: list[CeilingSlope] = Field(default_factory=list)
+    beams: list[Beam] = Field(default_factory=list)
+    surfaces: Surfaces = Field(default_factory=Surfaces)
+    wall_measurements: dict[str, int] = Field(default_factory=dict)
+    diagonals: list[Diagonal] = Field(default_factory=list)
+    closure_wall_id: str | None = None
+
+
+class Project(BaseModel):
+    schema_version: Literal[1] = 1
+    id: str
+    name: str
+    room: Room
+    created_at: datetime
+    updated_at: datetime
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t6/backend/roombuilder/main.py head-t6/backend/roombuilder/main.py
--- base-t6/backend/roombuilder/main.py	2026-11-22 20:11:31
+++ head-t6/backend/roombuilder/main.py	2026-11-22 20:16:18
@@ -1,16 +1,16 @@
 import os
 from pathlib import Path
 
 from fastapi import FastAPI
 
-from roombuilder.api import providers, settings
+from roombuilder.api import projects, providers, settings
 from roombuilder.storage import db
 
 VERSION = "0.1.0"
 
 
 def create_app(data_dir: Path | None = None) -> FastAPI:
     if data_dir is None:
         data_dir = Path(os.environ.get("ROOMBUILDER_DATA_DIR") or "~/RoomBuilder").expanduser()
     data_dir = Path(data_dir)
     (data_dir / "projects").mkdir(parents=True, exist_ok=True)
@@ -18,11 +18,12 @@
 
     app = FastAPI(title="Room Builder", version=VERSION)
     app.state.data_dir = data_dir
 
     @app.get("/api/health")
     def health() -> dict:
         return {"ok": True, "version": VERSION}
 
     app.include_router(settings.router, prefix="/api")
     app.include_router(providers.router, prefix="/api")
+    app.include_router(projects.router, prefix="/api")
     return app
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t6/backend/roombuilder/storage/projects.py head-t6/backend/roombuilder/storage/projects.py
--- base-t6/backend/roombuilder/storage/projects.py	1969-12-31 19:00:00
+++ head-t6/backend/roombuilder/storage/projects.py	2026-11-22 20:16:18
@@ -0,0 +1,87 @@
+import json
+import os
+import tempfile
+from collections.abc import Callable
+from datetime import datetime
+from pathlib import Path
+
+from pydantic import BaseModel, ValidationError
+
+from roombuilder.geometry.room import Project
+
+CURRENT_SCHEMA_VERSION = 1
+MIGRATIONS: dict[int, Callable[[dict], dict]] = {}
+
+
+class ProjectLoadError(Exception):
+    def __init__(self, message: str):
+        super().__init__(message)
+        self.message = message
+
+
+class ProjectSummary(BaseModel):
+    id: str
+    name: str
+    updated_at: datetime | None
+    error: str | None = None
+
+
+def project_path(data_dir: Path, id: str) -> Path:
+    return Path(data_dir) / "projects" / f"{id}.json"
+
+
+def save_project(data_dir: Path, project: Project) -> None:
+    path = project_path(data_dir, project.id)
+    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{project.id}.", suffix=".tmp")
+    try:
+        with os.fdopen(fd, "w", encoding="utf-8") as f:
+            f.write(project.model_dump_json(indent=2))
+        os.replace(tmp, path)
+    except BaseException:
+        Path(tmp).unlink(missing_ok=True)
+        raise
+
+
+def load_project(data_dir: Path, id: str) -> Project:
+    path = project_path(data_dir, id)
+    unreadable = f"This project file could not be read ({path.name})."
+    try:
+        data = json.loads(path.read_text(encoding="utf-8"))
+    except (json.JSONDecodeError, UnicodeDecodeError, OSError) as e:
+        if isinstance(e, FileNotFoundError):
+            raise
+        raise ProjectLoadError(f"{unreadable} It is not valid JSON.") from e
+    if not isinstance(data, dict):
+        raise ProjectLoadError(f"{unreadable} Unexpected contents.")
+    version = data.get("schema_version", 1)
+    if not isinstance(version, int) or isinstance(version, bool):
+        raise ProjectLoadError(f"{unreadable} Invalid schema version.")
+    if version > CURRENT_SCHEMA_VERSION:
+        raise ProjectLoadError(
+            "This project was made by a newer version of Room Builder "
+            f"(file version {version}, this app supports {CURRENT_SCHEMA_VERSION}). "
+            "Update Room Builder to open it."
+        )
+    while version < CURRENT_SCHEMA_VERSION:
+        migrate = MIGRATIONS.get(version)
+        if migrate is None:
+            raise ProjectLoadError(f"{unreadable} No migration from version {version}.")
+        data = migrate(data)
+        version += 1
+        data["schema_version"] = version
+    try:
+        return Project.model_validate(data)
+    except ValidationError as e:
+        raise ProjectLoadError(f"{unreadable} It has invalid contents: {e.error_count()} error(s).") from e
+
+
+def list_projects(data_dir: Path) -> list[ProjectSummary]:
+    items: list[ProjectSummary] = []
+    for path in sorted((Path(data_dir) / "projects").glob("*.json")):
+        try:
+            p = load_project(data_dir, path.stem)
+            items.append(ProjectSummary(id=p.id, name=p.name, updated_at=p.updated_at))
+        except ProjectLoadError as e:
+            items.append(ProjectSummary(id=path.stem, name=path.stem, updated_at=None, error=e.message))
+    items.sort(key=lambda s: s.updated_at.timestamp() if s.updated_at else 0, reverse=True)
+    return items
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t6/backend/tests/test_projects.py head-t6/backend/tests/test_projects.py
--- base-t6/backend/tests/test_projects.py	1969-12-31 19:00:00
+++ head-t6/backend/tests/test_projects.py	2026-11-22 20:16:02
@@ -0,0 +1,81 @@
+import json
+
+from roombuilder.geometry.room import Point, Room, Wall
+from roombuilder.storage.projects import load_project, save_project
+from datetime import datetime, timezone
+
+from roombuilder.geometry.room import Project
+
+
+def _create(client, name="Attic"):
+    r = client.post("/api/projects", json={"name": name})
+    assert r.status_code in (200, 201)
+    return r.json()
+
+
+def test_create_project_default_rectangle(client):
+    p = _create(client)
+    walls = p["room"]["walls"]
+    assert [w["id"] for w in walls] == ["w1", "w2", "w3", "w4"]
+    assert [(w["start"]["x"], w["start"]["y"]) for w in walls] == [
+        (0, 0), (4000, 0), (4000, 3000), (0, 3000)
+    ]
+    assert client.get(f"/api/projects/{p['id']}").json()["name"] == "Attic"
+
+
+def test_roundtrip_save_load(tmp_path):
+    (tmp_path / "projects").mkdir()
+    now = datetime.now(timezone.utc)
+    proj = Project(
+        id="a" * 32,
+        name="X",
+        room=Room(walls=[Wall(id="w1", start=Point(x=1, y=2))]),
+        created_at=now,
+        updated_at=now,
+    )
+    save_project(tmp_path, proj)
+    assert load_project(tmp_path, proj.id) == proj
+
+
+def test_corrupt_file_returns_409(client, tmp_path):
+    pid = "b" * 32
+    (tmp_path / "projects" / f"{pid}.json").write_text("{not json")
+    r = client.get(f"/api/projects/{pid}")
+    assert r.status_code == 409
+    assert "could not be read" in r.json()["detail"]
+
+
+def test_newer_schema_returns_409_and_put_does_not_overwrite(client, tmp_path):
+    p = _create(client)
+    path = tmp_path / "projects" / f"{p['id']}.json"
+    data = json.loads(path.read_text())
+    data["schema_version"] = 2
+    path.write_text(json.dumps(data))
+    before = path.read_bytes()
+    r = client.get(f"/api/projects/{p['id']}")
+    assert r.status_code == 409
+    assert "newer version of Room Builder" in r.json()["detail"]
+    assert client.put(f"/api/projects/{p['id']}", json={"name": "New"}).status_code == 409
+    assert path.read_bytes() == before
+
+
+def test_list_includes_broken_files_with_error(client, tmp_path):
+    good = _create(client)
+    bad = "c" * 32
+    (tmp_path / "projects" / f"{bad}.json").write_text("{not json")
+    items = {i["id"]: i for i in client.get("/api/projects").json()}
+    assert items[good["id"]]["error"] is None
+    assert items[bad]["error"]
+
+
+def test_put_and_delete(client):
+    p = _create(client)
+    r = client.put(f"/api/projects/{p['id']}", json={"name": "Renamed"})
+    assert r.status_code == 200 and r.json()["name"] == "Renamed"
+    assert client.delete(f"/api/projects/{p['id']}").status_code == 204
+    assert client.get(f"/api/projects/{p['id']}").status_code == 404
+
+
+def test_invalid_id_404(client):
+    assert client.get("/api/projects/..%2Fx").status_code == 404
+    assert client.get("/api/projects/nothex").status_code == 404
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t6/backend/tests/test_room_models.py head-t6/backend/tests/test_room_models.py
--- base-t6/backend/tests/test_room_models.py	1969-12-31 19:00:00
+++ head-t6/backend/tests/test_room_models.py	2026-11-22 20:16:02
@@ -0,0 +1,18 @@
+import pytest
+from pydantic import ValidationError
+
+from roombuilder.geometry.room import Point, Room, Surfaces, Wall
+
+
+def test_room_defaults():
+    room = Room(walls=[Wall(id="w1", start=Point(x=0, y=0))])
+    assert room.ceiling_height == 2500
+    assert room.walls[0].thickness == 100
+
+
+def test_invalid_hex_rejected():
+    with pytest.raises(ValidationError):
+        Surfaces(wall_color="red")
+    with pytest.raises(ValidationError):
+        Surfaces(floor_color="#12345")
+    assert Surfaces(ceiling_color="#abCDef").ceiling_color == "#abCDef"
