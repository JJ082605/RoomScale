# Review package: base-finalfix -> head-finalfix (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files backend/roombuilder/ai/providers/base.py and backend/roombuilder/ai/providers/base.py differ
Files backend/roombuilder/ai/providers/ollama.py and backend/roombuilder/ai/providers/ollama.py differ
Files backend/roombuilder/api/providers.py and backend/roombuilder/api/providers.py differ
Files backend/roombuilder/main.py and backend/roombuilder/main.py differ
Files backend/roombuilder/storage/projects.py and backend/roombuilder/storage/projects.py differ
Files backend/tests/test_profiles.py and backend/tests/test_profiles.py differ
Files backend/tests/test_projects.py and backend/tests/test_projects.py differ
Files backend/tests/test_providers.py and backend/tests/test_providers.py differ
Files backend/tests/test_settings_api.py and backend/tests/test_settings_api.py differ
Files frontend/src/room/buildRoomMesh.test.ts and frontend/src/room/buildRoomMesh.test.ts differ
Files frontend/src/room/buildRoomMesh.ts and frontend/src/room/buildRoomMesh.ts differ
Files frontend/src/room/geometry.ts and frontend/src/room/geometry.ts differ
Files frontend/src/room/openings.ts and frontend/src/room/openings.ts differ
Files frontend/src/room/panels/OpeningsPanel.test.tsx and frontend/src/room/panels/OpeningsPanel.test.tsx differ
Files frontend/src/room/panels/OpeningsPanel.tsx and frontend/src/room/panels/OpeningsPanel.tsx differ
Files frontend/src/room/panels/WallPanel.test.tsx and frontend/src/room/panels/WallPanel.test.tsx differ
Files frontend/src/room/panels/WallPanel.tsx and frontend/src/room/panels/WallPanel.tsx differ
Files frontend/src/room/roomEdit.test.ts and frontend/src/room/roomEdit.test.ts differ
Files frontend/src/room/roomEdit.ts and frontend/src/room/roomEdit.ts differ
Files frontend/src/room/store.test.ts and frontend/src/room/store.test.ts differ
Files frontend/src/room/store.ts and frontend/src/room/store.ts differ
Files frontend/src/room/units.test.ts and frontend/src/room/units.test.ts differ
Files frontend/src/room/units.ts and frontend/src/room/units.ts differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/backend/roombuilder/ai/providers/base.py head-finalfix/backend/roombuilder/ai/providers/base.py
--- base-finalfix/backend/roombuilder/ai/providers/base.py	2026-11-22 20:13:35
+++ head-finalfix/backend/roombuilder/ai/providers/base.py	2026-11-22 22:31:05
@@ -32,20 +32,24 @@
                 headers=self.headers,
                 json=json,
                 timeout=TIMEOUT_SECONDS,
             )
         except httpx.TimeoutException:
             raise ProviderError(f"{self.base_url} didn't respond within {TIMEOUT_SECONDS} s.") from None
         except httpx.TransportError:
             raise ProviderError(
                 f"Can't reach {self.base_url}. Is the server running and reachable on your network?"
             ) from None
+        except httpx.InvalidURL:
+            raise ProviderError(f"The base URL isn't valid: {self.base_url}") from None
+        except httpx.HTTPError:
+            raise ProviderError(f"Request to {self.base_url} failed.") from None
         if resp.status_code in (401, 403):
             raise ProviderError(f"The server rejected the API key (HTTP {resp.status_code}).")
         if not resp.is_success:
             raise ProviderError(f"HTTP {resp.status_code}: {resp.text[:200]}")
         try:
             return resp.json()
         except ValueError:
             raise ProviderError(BAD_SHAPE) from None
 
 
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/backend/roombuilder/ai/providers/ollama.py head-finalfix/backend/roombuilder/ai/providers/ollama.py
--- base-finalfix/backend/roombuilder/ai/providers/ollama.py	2026-11-22 20:13:35
+++ head-finalfix/backend/roombuilder/ai/providers/ollama.py	2026-11-22 22:31:05
@@ -1,17 +1,18 @@
 from roombuilder.ai.models import ModelInfo
 from roombuilder.ai.providers.base import HttpProvider, shape_error
 
 
 class OllamaProvider(HttpProvider):
     def __init__(self, base_url, api_key=None, client=None):
-        super().__init__(base_url, {}, client)
+        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
+        super().__init__(base_url, headers, client)
 
     def list_models(self) -> list[ModelInfo]:
         tags = self.request("GET", "/api/tags")
         try:
             names = [m["name"] for m in tags["models"]]
             return [ModelInfo(id=n, vision=self._vision(n)) for n in names]
         except (KeyError, TypeError):
             raise shape_error() from None
 
     def _vision(self, name: str) -> bool | None:
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/backend/roombuilder/api/providers.py head-finalfix/backend/roombuilder/api/providers.py
--- base-finalfix/backend/roombuilder/api/providers.py	2026-11-22 20:13:35
+++ head-finalfix/backend/roombuilder/api/providers.py	2026-11-22 22:31:05
@@ -1,39 +1,31 @@
 import sqlite3
-from typing import Self
-
 import httpx
 from fastapi import APIRouter, Depends, HTTPException, Request, Response
-from pydantic import BaseModel, Field, model_validator
+from pydantic import BaseModel, Field
 
 from roombuilder.ai.models import DEFAULT_BASE_URLS, ProviderProfile, ProviderType, TestResult
 from roombuilder.ai.profiles import ProfileStore
 from roombuilder.ai.providers import ProviderError, make_provider
 from roombuilder.ai.secrets import SecretStoreError, get_api_key
 from roombuilder.api.settings import get_conn
 
 router = APIRouter()
 
 
 class ProfileCreate(BaseModel):
     name: str = Field(min_length=1, max_length=60)
     type: ProviderType
     base_url: str | None = None
     api_key: str | None = None
 
-    @model_validator(mode="after")
-    def _need_base_url(self) -> Self:
-        if not (self.base_url or DEFAULT_BASE_URLS[self.type]):
-            raise ValueError("base_url is required for this provider type")
-        return self
 
-
 class ProfileUpdate(BaseModel):
     name: str | None = Field(default=None, min_length=1, max_length=60)
     base_url: str | None = None
     api_key: str | None = None
 
 
 class ProfileResult(BaseModel):
     profile: ProviderProfile
     warning: str | None
 
@@ -42,20 +34,22 @@
     return ProfileStore(conn)
 
 
 @router.get("/providers")
 def list_providers(store: ProfileStore = Depends(get_store)) -> list[ProviderProfile]:
     return store.list()
 
 
 @router.post("/providers")
 def create_provider(body: ProfileCreate, store: ProfileStore = Depends(get_store)) -> ProfileResult:
+    if not (body.base_url or DEFAULT_BASE_URLS[body.type]):
+        raise HTTPException(422, detail="Base URL is required for OpenAI-compatible providers.")
     profile, warning = store.create(body.name, body.type, body.base_url, body.api_key)
     return ProfileResult(profile=profile, warning=warning)
 
 
 @router.put("/providers/{id}")
 def update_provider(
     id: str, body: ProfileUpdate, store: ProfileStore = Depends(get_store)
 ) -> ProfileResult:
     try:
         profile, warning = store.update(id, body.name, body.base_url, body.api_key)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/backend/roombuilder/main.py head-finalfix/backend/roombuilder/main.py
--- base-finalfix/backend/roombuilder/main.py	2026-11-22 20:18:47
+++ head-finalfix/backend/roombuilder/main.py	2026-11-22 22:31:05
@@ -1,30 +1,34 @@
 import os
 from pathlib import Path
 
 from fastapi import FastAPI
+from starlette.middleware.trustedhost import TrustedHostMiddleware
 
 from roombuilder.api import projects, providers, rooms, settings
 from roombuilder.storage import db
 
 VERSION = "0.1.0"
 
 
 def create_app(data_dir: Path | None = None) -> FastAPI:
     if data_dir is None:
         data_dir = Path(os.environ.get("ROOMBUILDER_DATA_DIR") or "~/RoomBuilder").expanduser()
     data_dir = Path(data_dir)
     (data_dir / "projects").mkdir(parents=True, exist_ok=True)
     db.connect(data_dir).close()
 
     app = FastAPI(title="Room Builder", version=VERSION)
     app.state.data_dir = data_dir
+    app.add_middleware(
+        TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
+    )
 
     @app.get("/api/health")
     def health() -> dict:
         return {"ok": True, "version": VERSION}
 
     app.include_router(settings.router, prefix="/api")
     app.include_router(providers.router, prefix="/api")
     app.include_router(projects.router, prefix="/api")
     app.include_router(rooms.router, prefix="/api")
     return app
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/backend/roombuilder/storage/projects.py head-finalfix/backend/roombuilder/storage/projects.py
--- base-finalfix/backend/roombuilder/storage/projects.py	2026-11-22 20:19:50
+++ head-finalfix/backend/roombuilder/storage/projects.py	2026-11-22 22:31:05
@@ -1,22 +1,24 @@
 import json
 import os
+import re
 import tempfile
 from collections.abc import Callable
 from datetime import datetime
 from pathlib import Path
 
 from pydantic import BaseModel, ValidationError
 
 from roombuilder.geometry.room import Project
 
 CURRENT_SCHEMA_VERSION = 1
+_ID_RE = re.compile(r"^[0-9a-f]{32}$")
 MIGRATIONS: dict[int, Callable[[dict], dict]] = {}
 
 
 class ProjectLoadError(Exception):
     def __init__(self, message: str):
         super().__init__(message)
         self.message = message
 
 
 class ProjectSummary(BaseModel):
@@ -70,26 +72,37 @@
             f"(file version {version}, this app supports {CURRENT_SCHEMA_VERSION}). "
             "Update Room Builder to open it."
         )
     while version < CURRENT_SCHEMA_VERSION:
         migrate = MIGRATIONS.get(version)
         if migrate is None:
             raise ProjectLoadError(f"{unreadable} No migration from version {version}.")
         data = migrate(data)
         version += 1
         data["schema_version"] = version
+    data["id"] = id  # the file name is authoritative
     try:
         return Project.model_validate(data)
     except ValidationError as e:
         raise ProjectLoadError(f"{unreadable} It has invalid contents: {e.error_count()} error(s).") from e
 
 
 def list_projects(data_dir: Path) -> list[ProjectSummary]:
     items: list[ProjectSummary] = []
     for path in sorted((Path(data_dir) / "projects").glob("*.json")):
+        if not _ID_RE.match(path.stem):
+            items.append(
+                ProjectSummary(
+                    id=path.stem,
+                    name=path.stem,
+                    updated_at=None,
+                    error="File name isn't a valid project id — rename it to a new 32-character id.",
+                )
+            )
+            continue
         try:
             p = load_project(data_dir, path.stem)
             items.append(ProjectSummary(id=p.id, name=p.name, updated_at=p.updated_at))
         except ProjectLoadError as e:
             items.append(ProjectSummary(id=path.stem, name=path.stem, updated_at=None, error=e.message))
     items.sort(key=lambda s: s.updated_at.timestamp() if s.updated_at else 0, reverse=True)
     return items
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/backend/tests/test_profiles.py head-finalfix/backend/tests/test_profiles.py
--- base-finalfix/backend/tests/test_profiles.py	2026-11-22 20:11:15
+++ head-finalfix/backend/tests/test_profiles.py	2026-11-22 22:30:54
@@ -56,10 +56,19 @@
     def boom(*a, **k):
         raise keyring.errors.KeyringError("no backend")
 
     monkeypatch.setattr(keyring, "set_password", boom)
     monkeypatch.setattr(keyring, "get_password", boom)
     r = create(client, api_key="sk-test")
     assert r.status_code == 200
     assert r.json()["profile"]["has_api_key"] is False
     assert "keyring" in r.json()["warning"]
     assert "sk-test" not in r.text
+
+
+def test_openai_compatible_422_does_not_echo_api_key(client):
+    r = client.post(
+        "/api/providers", json={"name": "x", "type": "openai_compatible", "api_key": "sk-secret"}
+    )
+    assert r.status_code == 422
+    assert "sk-secret" not in r.text
+    assert "Base URL is required" in r.text
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/backend/tests/test_projects.py head-finalfix/backend/tests/test_projects.py
--- base-finalfix/backend/tests/test_projects.py	2026-11-22 20:19:49
+++ head-finalfix/backend/tests/test_projects.py	2026-11-22 22:30:54
@@ -82,10 +82,37 @@
 
 
 def test_io_error_returns_409_distinct_from_invalid_json(client, tmp_path):
     pid = "d" * 32
     (tmp_path / "projects" / f"{pid}.json").mkdir()
     r = client.get(f"/api/projects/{pid}")
     assert r.status_code == 409
     detail = r.json()["detail"]
     assert "could not be read" in detail
     assert "not valid JSON" not in detail
+
+
+def test_copy_file_not_listed_as_duplicate_and_not_openable(client, tmp_path):
+    p = _create(client)
+    src = tmp_path / "projects" / f"{p['id']}.json"
+    (tmp_path / "projects" / f"{p['id']} copy.json").write_bytes(src.read_bytes())
+    items = client.get("/api/projects").json()
+    ids = [i["id"] for i in items]
+    assert ids.count(p["id"]) == 1
+    copy = next(i for i in items if i["id"] == f"{p['id']} copy")
+    assert "valid project id" in copy["error"]
+    assert client.get(f"/api/projects/{p['id']} copy").status_code == 404
+
+
+def test_hex_named_file_with_other_internal_id_loads_as_stem(client, tmp_path):
+    p = _create(client)
+    other = "c" * 32
+    src = tmp_path / "projects" / f"{p['id']}.json"
+    (tmp_path / "projects" / f"{other}.json").write_bytes(src.read_bytes())
+    assert client.get(f"/api/projects/{other}").json()["id"] == other
+    assert other in [i["id"] for i in client.get("/api/projects").json()]
+    before = src.read_bytes()
+    assert client.put(f"/api/projects/{other}", json={"name": "Renamed"}).json()["id"] == other
+    assert src.read_bytes() == before
+    assert client.delete(f"/api/projects/{other}").status_code == 204
+    assert src.exists()
+    assert client.get(f"/api/projects/{p['id']}").status_code == 200
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/backend/tests/test_providers.py head-finalfix/backend/tests/test_providers.py
--- base-finalfix/backend/tests/test_providers.py	2026-11-22 20:13:20
+++ head-finalfix/backend/tests/test_providers.py	2026-11-22 22:30:54
@@ -117,10 +117,41 @@
 
 
 def test_endpoint_success_and_unknown_id(client):
     client.app.state.http_transport = httpx.MockTransport(
         lambda request: httpx.Response(200, json={"data": [{"id": "m"}]})
     )
     created = client.post("/api/providers", json={"name": "a", "type": "openai"}).json()["profile"]
     r = client.post(f"/api/providers/{created['id']}/test")
     assert r.json() == {"ok": True, "models": [{"id": "m", "vision": None}], "error": None}
     assert client.post("/api/providers/nope/test").status_code == 404
+
+
+def test_ollama_sends_bearer_key_on_tags_and_show():
+    seen = []
+
+    def handler(request: httpx.Request) -> httpx.Response:
+        seen.append((request.url.path, request.headers.get("authorization")))
+        if request.url.path == "/api/tags":
+            return httpx.Response(200, json={"models": [{"name": "m"}]})
+        return httpx.Response(200, json={"capabilities": ["vision"]})
+
+    p = make_provider(profile("ollama"), "ok-key", client_for(handler))
+    assert p.list_models() == [ModelInfo(id="m", vision=True)]
+    assert seen == [("/api/tags", "Bearer ok-key"), ("/api/show", "Bearer ok-key")]
+
+
+def test_ollama_without_key_sends_no_auth():
+    seen = []
+
+    def handler(request: httpx.Request) -> httpx.Response:
+        seen.append(request.headers.get("authorization"))
+        return httpx.Response(200, json={"models": []})
+
+    make_provider(profile("ollama"), None, client_for(handler)).list_models()
+    assert seen == [None]
+
+
+def test_invalid_base_url_maps_to_provider_error():
+    p = make_provider(profile("openai", "http://[::1"), "k", httpx.Client())
+    with pytest.raises(ProviderError, match="base URL isn't valid"):
+        p.list_models()
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/backend/tests/test_settings_api.py head-finalfix/backend/tests/test_settings_api.py
--- base-finalfix/backend/tests/test_settings_api.py	2026-11-22 20:06:55
+++ head-finalfix/backend/tests/test_settings_api.py	2026-11-22 22:30:54
@@ -12,10 +12,15 @@
     assert client.get("/api/settings").json()["units"] == "in"
 
 
 def test_settings_invalid_units(client):
     assert client.put("/api/settings", json={"units": "furlong"}).status_code == 422
 
 
 def test_data_dir_created(client, tmp_path):
     assert (tmp_path / "projects").is_dir()
     assert (tmp_path / "catalog.db").exists()
+
+
+def test_unknown_host_header_rejected(client):
+    assert client.get("/api/health", headers={"Host": "evil.example"}).status_code == 400
+    assert client.get("/api/health", headers={"Host": "localhost:8000"}).status_code == 200
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/buildRoomMesh.test.ts head-finalfix/frontend/src/room/buildRoomMesh.test.ts
--- base-finalfix/frontend/src/room/buildRoomMesh.test.ts	2026-11-22 22:12:41
+++ head-finalfix/frontend/src/room/buildRoomMesh.test.ts	2026-11-22 22:31:26
@@ -1,14 +1,14 @@
 import { describe, expect, it } from 'vitest'
 import type { Room } from '../api/types'
 import { buildRoomMesh } from './buildRoomMesh'
-import { heightAt, rectangleRoom } from './geometry'
+import { heightAt, heightAtSlopesOnly, rectangleRoom } from './geometry'
 
 type Tri = [number, number, number][]
 
 function triangles(positions: Float32Array, indices: Uint32Array): Tri[] {
   const out: Tri[] = []
   const v = (i: number): [number, number, number] => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]]
   for (let k = 0; k < indices.length; k += 3) out.push([v(indices[k]), v(indices[k + 1]), v(indices[k + 2])])
   return out
 }
 
@@ -72,27 +72,49 @@
         if (dist > 0.01 || y < 1e-6) continue // only the top edge of the interior face
         expect(y).toBeCloseTo(heightAt(r, x, py) / 1000, 3)
         tops.push(y)
       }
       expect(tops.length).toBeGreaterThan(0)
       if (wm.wallId === 'w1') tops.forEach((y) => expect(y).toBeCloseTo(1.0, 3))
       if (wm.wallId === 'w3') tops.forEach((y) => expect(y).toBeCloseTo(Math.min(2.5, 1.0 + 3.0), 3))
     }
   })
 
-  it('ceiling vertices match heightAt', () => {
+  it('ceiling vertices match the slopes-only height (beams hang below)', () => {
     const r = sloped()
     r.beams = [{ id: 'b1', start: { x: 0, y: 2000 }, end: { x: 4000, y: 2000 }, width: 200, drop: 300 }]
     const { ceiling } = buildRoomMesh(r)
     const count = ceiling.positions.length / 3
     expect(count).toBeGreaterThanOrEqual(17 * 13) // subdivided on the 250 mm grid
     for (let k = 0; k < ceiling.positions.length; k += 3) {
       const x = ceiling.positions[k] * 1000
       const py = -ceiling.positions[k + 2] * 1000
-      expect(Math.abs(ceiling.positions[k + 1] - heightAt(r, x, py) / 1000)).toBeLessThan(0.001)
+      expect(Math.abs(ceiling.positions[k + 1] - heightAtSlopesOnly(r, x, py) / 1000)).toBeLessThan(0.001)
     }
     const projected = triangles(ceiling.positions, ceiling.indices)
       .map((t) => t.map((p) => [p[0], 0, p[2]] as [number, number, number]) as Tri)
       .reduce((s, t) => s + area(t), 0)
     expect(Math.abs(projected - 12.0)).toBeLessThan(0.001)
+  })
+
+  it('a beam does not change any wall-top vertex height', () => {
+    const plain = sloped()
+    const beamed = sloped()
+    beamed.beams = [{ id: 'b1', start: { x: 2000, y: 0 }, end: { x: 2000, y: 3000 }, width: 200, drop: 300 }]
+    const ys = (r: Room) =>
+      buildRoomMesh(r).walls.map((w) => Array.from(w.positions).filter((_, k) => k % 3 === 1))
+    expect(ys(beamed)).toEqual(ys(plain))
+  })
+
+  it('beam top never exceeds the slopes-only ceiling at its midpoint', () => {
+    const r = sloped()
+    r.beams = [{ id: 'b1', start: { x: 0, y: 500 }, end: { x: 4000, y: 500 }, width: 200, drop: 300 }]
+    const [box] = buildRoomMesh(r).beams
+    const top = box.center[1] + box.size[1] / 2
+    expect(top).toBeLessThanOrEqual(heightAtSlopesOnly(r, 2000, 500) / 1000 + 1e-9)
+    const flat = rectangleRoom(4000, 3000)
+    flat.beams = r.beams
+    const [fb] = buildRoomMesh(flat).beams
+    expect(fb.center[1] + fb.size[1] / 2).toBeCloseTo(2.5, 6)
+    expect(fb.size[1]).toBeCloseTo(0.3, 6)
   })
 })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/buildRoomMesh.ts head-finalfix/frontend/src/room/buildRoomMesh.ts
--- base-finalfix/frontend/src/room/buildRoomMesh.ts	2026-11-22 22:13:52
+++ head-finalfix/frontend/src/room/buildRoomMesh.ts	2026-11-22 22:31:19
@@ -1,13 +1,13 @@
 import { ShapeUtils, Vector2 } from 'three'
 import type { Point, Room } from '../api/types'
-import { heightAt } from './geometry'
+import { heightAtSlopesOnly } from './geometry'
 
 /**
  * Pure (no WebGL) mesh data for the 3D view. Meters, y up: plan (x, y) at height h
  * maps to three (x/1000, h/1000, -y/1000).
  */
 export interface MeshData {
   positions: Float32Array
   indices: Uint32Array
 }
 export interface WallMesh extends MeshData {
@@ -94,21 +94,21 @@
   const len = Math.hypot(end.x - a.x, end.y - a.y)
   if (len < 2) return null
   const dx = (end.x - a.x) / len
   const dy = (end.y - a.y) / len
   const [ox, oy] = [dy, -dx] // outward = right-hand side of travel (CCW polygon)
   const t = Math.max(1, wall.thickness)
 
   const us: number[] = []
   for (let u = 0; u < len - 0.5; u += grid) us.push(u)
   us.push(len)
-  const tops = us.map((u) => Math.max(1, heightAt(room, a.x + u * dx, a.y + u * dy)))
+  const tops = us.map((u) => Math.max(1, heightAtSlopesOnly(room, a.x + u * dx, a.y + u * dy)))
   const topAt = (u: number) => {
     const k = Math.min(us.length - 2, Math.max(0, us.findIndex((x) => x > u) - 1))
     const f = (u - us[k]) / (us[k + 1] - us[k])
     return tops[k] + f * (tops[k + 1] - tops[k])
   }
   const minTop = (u0: number, u1: number) =>
     Math.min(topAt(u0), topAt(u1), ...tops.filter((_, k) => us[k] > u0 && us[k] < u1))
 
   // Openings, clamped inside the wall; anything invalid or overlapping is skipped.
   const accepted: Rect[] = []
@@ -178,29 +178,29 @@
     if (inside(p)) out.push(p)
     if (inside(p) !== inside(q)) {
       const f = (limit - p[axis]) / (q[axis] - p[axis])
       out.push({ x: p.x + f * (q.x - p.x), y: p.y + f * (q.y - p.y) })
     }
   }
   return out
 }
 
 /**
- * The floor polygon cut into grid cells, each piece triangulated, every vertex at heightAt.
+ * The floor polygon cut into grid cells, each piece triangulated, every vertex at the slopes-only height.
  * Pieces in neighbouring cells share their boundary vertices, so the surface has no cracks.
  */
 function buildCeiling(room: Room, poly: Point[], grid: number): MeshData {
   const b = new Builder()
   const xs = poly.map((p) => p.x)
   const ys = poly.map((p) => p.y)
   const vertex = (p: Point) =>
-    b.shared(`${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`, () => toThree(p.x, p.y, heightAt(room, p.x, p.y)))
+    b.shared(`${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`, () => toThree(p.x, p.y, heightAtSlopesOnly(room, p.x, p.y)))
   for (let x0 = Math.floor(Math.min(...xs) / grid) * grid; x0 < Math.max(...xs); x0 += grid) {
     for (let y0 = Math.floor(Math.min(...ys) / grid) * grid; y0 < Math.max(...ys); y0 += grid) {
       let piece = clip(poly, 'x', x0, false)
       piece = clip(piece, 'x', x0 + grid, true)
       piece = clip(piece, 'y', y0, false)
       piece = clip(piece, 'y', y0 + grid, true)
       piece = piece.filter((p, k) => {
         const q = piece[(k + 1) % piece.length]
         return Math.abs(p.x - q.x) > 1e-6 || Math.abs(p.y - q.y) > 1e-6
       })
@@ -208,30 +208,39 @@
       const pts = piece.map((p) => new Vector2(p.x, p.y))
       if (Math.abs(ShapeUtils.area(pts)) < 1e-3) continue
       const ids = piece.map(vertex)
       for (const [i, j, k] of ShapeUtils.triangulateShape(pts, [])) b.tri(ids[i], ids[j], ids[k], DOWN)
     }
   }
   return b.done()
 }
 
 function buildBeams(room: Room): BeamBox[] {
-  return room.beams
-    .filter((bm) => bm.drop > 0 && bm.width > 0 && Math.hypot(bm.end.x - bm.start.x, bm.end.y - bm.start.y) > 0)
-    .map((bm) => {
-      const dx = bm.end.x - bm.start.x
-      const dy = bm.end.y - bm.start.y
-      return {
-        center: toThree((bm.start.x + bm.end.x) / 2, (bm.start.y + bm.end.y) / 2, room.ceiling_height - bm.drop / 2),
-        size: [Math.hypot(dx, dy) / 1000, bm.drop / 1000, bm.width / 1000],
-        rotationY: Math.atan2(dy, dx),
-      }
+  const out: BeamBox[] = []
+  for (const bm of room.beams) {
+    const dx = bm.end.x - bm.start.x
+    const dy = bm.end.y - bm.start.y
+    const length = Math.hypot(dx, dy)
+    if (bm.drop <= 0 || bm.width <= 0 || length <= 0) continue
+    const mx = (bm.start.x + bm.end.x) / 2
+    const my = (bm.start.y + bm.end.y) / 2
+    // Hang under the slope-aware ceiling so the box never pokes through it.
+    const top = heightAtSlopesOnly(room, mx, my)
+    const bottom = top - bm.drop
+    const lo = Math.max(0, bottom)
+    if (top - lo < 1) continue
+    out.push({
+      center: toThree(mx, my, (top + lo) / 2),
+      size: [length / 1000, (top - lo) / 1000, bm.width / 1000],
+      rotationY: Math.atan2(dy, dx),
     })
+  }
+  return out
 }
 
 export function buildRoomMesh(room: Room, opts: { ceilingGridMm?: number } = {}): RoomMesh {
   const grid = opts.ceilingGridMm && opts.ceilingGridMm > 0 ? opts.ceilingGridMm : DEFAULT_GRID_MM
   const poly = room.walls.map((w) => w.start)
   if (poly.length < 3) return { floor: empty(), walls: [], ceiling: empty(), beams: [] }
   const walls = room.walls.map((_, i) => buildWall(room, i, grid)).filter((w): w is WallMesh => w !== null)
   return { floor: buildFloor(poly), walls, ceiling: buildCeiling(room, poly, grid), beams: buildBeams(room) }
 }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/geometry.ts head-finalfix/frontend/src/room/geometry.ts
--- base-finalfix/frontend/src/room/geometry.ts	2026-11-22 22:05:44
+++ head-finalfix/frontend/src/room/geometry.ts	2026-11-22 22:31:46
@@ -10,20 +10,25 @@
 export function wallSegment(room: Room, wallId: string): [Point, Point] {
   const i = wallIndex(room, wallId)
   return [room.walls[i].start, room.walls[(i + 1) % room.walls.length].start]
 }
 
 export function wallLength(room: Room, wallId: string): number {
   const [a, b] = wallSegment(room, wallId)
   return Math.hypot(b.x - a.x, b.y - a.y)
 }
 
+/** Wall length from `primary` (e.g. the reconciled room), falling back to `fallback` when it lacks the wall. */
+export function wallLengthIn(primary: Room, fallback: Room, wallId: string): number {
+  return wallLength(primary.walls.some((w) => w.id === wallId) ? primary : fallback, wallId)
+}
+
 /** Same ids, order and defaults as the backend's new-project room. */
 export function rectangleRoom(widthMm: number, lengthMm: number): Room {
   const corners: [number, number][] = [
     [0, 0],
     [widthMm, 0],
     [widthMm, lengthMm],
     [0, lengthMm],
   ]
   return {
     walls: corners.map(([x, y], i) => ({ id: `w${i + 1}`, start: { x, y }, thickness: 100 })),
@@ -76,35 +81,41 @@
 
 export function distToSegment(px: number, py: number, a: Point, b: Point): number {
   const dx = b.x - a.x
   const dy = b.y - a.y
   const len2 = dx * dx + dy * dy
   const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2))
   return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
 }
 
 /** Port of backend height_at (counter-clockwise room). */
-export function heightAt(room: Room, x: number, y: number): number {
+export function heightAt(room: Room, x: number, y: number, withBeams = true): number {
   let h = room.ceiling_height
   const n = room.walls.length
   for (const s of room.slopes) {
     const i = room.walls.findIndex((w) => w.id === s.wall_id)
     if (i < 0) continue
     const a = room.walls[i].start
     const b = room.walls[(i + 1) % n].start
     const length = Math.hypot(b.x - a.x, b.y - a.y)
     if (length === 0) continue
     const ux = (b.x - a.x) / length
     const uy = (b.y - a.y) / length
     const t = (x - a.x) * ux + (y - a.y) * uy
     let d = (x - a.x) * -uy + (y - a.y) * ux
     if (t < 0 || t > length || d < -1) continue
     d = Math.max(0, d)
     h = Math.min(h, s.knee_height + d * Math.tan((s.angle_deg * Math.PI) / 180))
   }
+  if (!withBeams) return h
   for (const b of room.beams) {
     if (distToSegment(x, y, b.start, b.end) <= b.width / 2) {
       h = Math.min(h, room.ceiling_height - b.drop)
     }
   }
   return h
+}
+
+/** heightAt without beams: the roof/ceiling surface itself. Beams hang below it. */
+export function heightAtSlopesOnly(room: Room, x: number, y: number): number {
+  return heightAt(room, x, y, false)
 }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/openings.ts head-finalfix/frontend/src/room/openings.ts
--- base-finalfix/frontend/src/room/openings.ts	2026-11-22 22:17:15
+++ head-finalfix/frontend/src/room/openings.ts	2026-11-22 22:32:27
@@ -1,21 +1,21 @@
 import type { Beam, CeilingSlope, Door, Point, Room, Window } from '../api/types'
 import { wallLength } from './geometry'
 
 export type OpeningKind = 'door' | 'window'
 
-const freshId = (taken: string[], prefix: string) => {
+export const freshId = (taken: string[], prefix: string) => {
   let n = taken.length + 1
   while (taken.includes(`${prefix}${n}`)) n++
   return `${prefix}${n}`
 }
-const allIds = (r: Room) => [...r.doors, ...r.windows, ...r.slopes, ...r.beams, ...r.diagonals].map((x) => x.id)
+export const allIds = (r: Room) => [...r.doors, ...r.windows, ...r.slopes, ...r.beams, ...r.diagonals].map((x) => x.id)
 
 /** Add a door (width 800) or window (width 1000) centered on a wall of the given length. Returns the room and new id. */
 export function addOpening(room: Room, kind: OpeningKind, wallId: string, wallLen: number): { room: Room; id: string } | null {
   const id = freshId(allIds(room), kind === 'door' ? 'd' : 'win')
   const width = kind === 'door' ? 800 : 1000
   if (wallLen < width) return null
   const offset = Math.round((wallLen - width) / 2)
   if (kind === 'door') {
     const d: Door = { id, wall_id: wallId, offset, width, height: 2000, hinge: 'start', swing: 'in' }
     return { room: { ...room, doors: [...room.doors, d] }, id }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/panels/OpeningsPanel.test.tsx head-finalfix/frontend/src/room/panels/OpeningsPanel.test.tsx
--- base-finalfix/frontend/src/room/panels/OpeningsPanel.test.tsx	2026-11-22 22:18:15
+++ head-finalfix/frontend/src/room/panels/OpeningsPanel.test.tsx	2026-11-22 22:32:57
@@ -5,20 +5,28 @@
 import { useRoomStore } from '../store'
 import CeilingPanel from './CeilingPanel'
 import OpeningsPanel from './OpeningsPanel'
 
 const project = (): Project => ({
   schema_version: 1, id: 'p1', name: 'P', created_at: 'x', updated_at: 'x', room: rectangleRoom(4000, 3000),
 })
 afterEach(() => { cleanup(); useRoomStore.getState().reset() })
 
 describe('OpeningsPanel', () => {
+  it('does not throw when the selected wall is missing from exact', () => {
+    const exact = { ...rectangleRoom(4000, 3000) }
+    exact.walls = exact.walls.filter((w) => w.id !== 'w1')
+    useRoomStore.setState({ project: project(), exact, unit: 'cm', selected: { kind: 'wall', id: 'w1' } })
+    expect(() => render(<OpeningsPanel />)).not.toThrow()
+    expect(screen.getByText('Add door')).toBeTruthy()
+  })
+
   it('adds door centered on selected wall', () => {
     useRoomStore.setState({ project: project(), exact: null, unit: 'cm', selected: { kind: 'wall', id: 'w1' } })
     render(<OpeningsPanel />)
     fireEvent.click(screen.getByText('Add door'))
     const doors = useRoomStore.getState().project!.room.doors
     expect(doors).toHaveLength(1)
     expect(doors[0].width).toBe(800)
     expect(doors[0].offset).toBe(1600)
   })
 
@@ -102,15 +110,15 @@
       { id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 },
       { id: 's2', wall_id: 'w3', knee_height: 1000, angle_deg: 20 },
     ]
     useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'slope', id: 's1' } })
     render(<CeilingPanel onBeamTool={() => {}} />)
     fireEvent.change(screen.getByLabelText(/Angle \(degrees\)/), { target: { value: '45' } })
     act(() => useRoomStore.getState().select({ kind: 'slope', id: 's2' }))
     fireEvent.blur(screen.getByLabelText(/Angle \(degrees\)/))
     const slopes = useRoomStore.getState().project!.room.slopes
     expect(slopes.map((s) => s.angle_deg)).toEqual([30, 20])
-    fireEvent.change(screen.getByLabelText('Rise'), { target: { value: '1000000' } })
-    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '1' } })
+    fireEvent.change(screen.getByLabelText('Rise'), { target: { value: '10000' } })
+    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '0.1' } })
     expect((screen.getByText('Use this angle') as HTMLButtonElement).disabled).toBe(true)
   })
 })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/panels/OpeningsPanel.tsx head-finalfix/frontend/src/room/panels/OpeningsPanel.tsx
--- base-finalfix/frontend/src/room/panels/OpeningsPanel.tsx	2026-11-22 22:18:15
+++ head-finalfix/frontend/src/room/panels/OpeningsPanel.tsx	2026-11-22 22:31:46
@@ -1,12 +1,12 @@
 import { useState } from 'react'
-import { wallLength } from '../geometry'
+import { wallLengthIn } from '../geometry'
 import { addOpening, removeOpening, updateOpening, type OpeningKind } from '../openings'
 import { useRoomStore } from '../store'
 import { formatLength } from '../units'
 import LengthField from './LengthField'
 
 export default function OpeningsPanel() {
   const project = useRoomStore((s) => s.project)
   const exact = useRoomStore((s) => s.exact)
   const selected = useRoomStore((s) => s.selected)
   const unit = useRoomStore((s) => s.unit)
@@ -16,21 +16,21 @@
   const sketch = project?.room ?? null
   if (!sketch) return null
   const room = exact ?? sketch
 
   const kind: OpeningKind | null = selected?.kind === 'door' || selected?.kind === 'window' ? selected.kind : null
   const opening = kind
     ? (kind === 'door' ? sketch.doors : sketch.windows).find((o) => o.id === selected!.id)
     : undefined
   const wallId = opening ? opening.wall_id : selected?.kind === 'wall' ? selected.id : null
   if (!wallId || !sketch.walls.some((w) => w.id === wallId)) return null
-  const len = wallLength(room, wallId)
+  const len = wallLengthIn(room, sketch, wallId)
   const corner = sketch.walls.findIndex((w) => w.id === wallId) + 1
 
   const add = (k: OpeningKind) => {
     const r = addOpening(sketch, k, wallId, len)
     if (!r) return setAddErr(`This wall (${formatLength(len, unit)}) is too short for a ${k}.`)
     setAddErr(null)
     setRoom(r.room)
     select({ kind: k, id: r.id })
   }
   const patch = (p: Record<string, unknown>) => setRoom(updateOpening(sketch, kind!, opening!.id, p))
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/panels/WallPanel.test.tsx head-finalfix/frontend/src/room/panels/WallPanel.test.tsx
--- base-finalfix/frontend/src/room/panels/WallPanel.test.tsx	2026-11-22 22:22:41
+++ head-finalfix/frontend/src/room/panels/WallPanel.test.tsx	2026-11-22 22:32:03
@@ -14,20 +14,28 @@
 function setup(unit: 'cm' | 'in', measure: Record<string, number>) {
   const setRoom = vi.fn()
   useRoomStore.setState({ project: project(measure), exact: null, unit, selected: { kind: 'wall', id: 'w1' }, setRoom })
   render(<WallPanel />)
   return { setRoom, input: screen.getByLabelText(/Length \(tape measure\)/) as HTMLInputElement }
 }
 
 afterEach(() => { cleanup(); useRoomStore.getState().reset() })
 
 describe('WallPanel', () => {
+  it('does not throw when the selected wall is missing from exact', () => {
+    const setRoom = vi.fn()
+    const exact = { ...base, walls: base.walls.filter((w) => w.id !== 'w1') }
+    useRoomStore.setState({ project: project({}), exact, unit: 'cm', selected: { kind: 'wall', id: 'w1' }, setRoom })
+    expect(() => render(<WallPanel />)).not.toThrow()
+    expect((screen.getByLabelText(/Length \(tape measure\)/) as HTMLInputElement).value).toMatch(/400/)
+  })
+
   it('focus + blur without typing does not commit (no measurement created)', () => {
     const { setRoom, input } = setup('cm', {})
     fireEvent.focus(input)
     fireEvent.blur(input)
     expect(setRoom).not.toHaveBeenCalled()
   })
 
   it('in inches, focus + blur on a 3032 measurement leaves 3032', () => {
     const { setRoom, input } = setup('in', { w1: 3032 })
     fireEvent.focus(input)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/panels/WallPanel.tsx head-finalfix/frontend/src/room/panels/WallPanel.tsx
--- base-finalfix/frontend/src/room/panels/WallPanel.tsx	2026-11-22 22:22:41
+++ head-finalfix/frontend/src/room/panels/WallPanel.tsx	2026-11-22 22:31:46
@@ -1,11 +1,11 @@
-import { wallLength } from '../geometry'
+import { wallLengthIn } from '../geometry'
 import { useRoomStore } from '../store'
 import LengthField from './LengthField'
 
 export default function WallPanel() {
   const project = useRoomStore((s) => s.project)
   const exact = useRoomStore((s) => s.exact)
   const selected = useRoomStore((s) => s.selected)
   const unit = useRoomStore((s) => s.unit)
   const setRoom = useRoomStore((s) => s.setRoom)
   const sketch = project?.room ?? null
@@ -17,21 +17,21 @@
   const stored = sketch.wall_measurements[id]
 
   const clear = () => {
     const { [id]: _gone, ...rest } = sketch.wall_measurements
     setRoom({ ...sketch, wall_measurements: rest })
   }
 
   return (
     <section className="wall-panel">
       <h3>Wall {n}</h3>
-      <LengthField label="Length (tape measure)" valueMm={stored ?? wallLength(room, id)} unit={unit} resetKey={id} storedMm={stored ?? null}
+      <LengthField label="Length (tape measure)" valueMm={stored ?? wallLengthIn(room, sketch, id)} unit={unit} resetKey={id} storedMm={stored ?? null}
         onCommit={(mm) => (setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } }), null)} />
       <LengthField label="Thickness" valueMm={wall.thickness} unit={unit} resetKey={id}
         onCommit={(mm) => (setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) }), null)} />
       <div className="form-actions">
         <button onClick={() => setRoom({ ...sketch, closure_wall_id: id })} disabled={sketch.closure_wall_id === id}>
           {sketch.closure_wall_id === id ? 'This wall absorbs the gap' : 'Use this wall to absorb the gap'}
         </button>
         <button onClick={clear} disabled={stored === undefined}>Clear measurement</button>
       </div>
     </section>
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/roomEdit.test.ts head-finalfix/frontend/src/room/roomEdit.test.ts
--- base-finalfix/frontend/src/room/roomEdit.test.ts	2026-11-22 22:06:26
+++ head-finalfix/frontend/src/room/roomEdit.test.ts	2026-11-22 22:32:27
@@ -28,20 +28,28 @@
     const base = { ...r, ceiling_height: 2700 }
     const out = roomFromCorners(base, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }])
     expect(out.ceiling_height).toBe(2700)
     expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w2', 'w3'])
   })
 
   it('addDiagonal gives unique ids', () => {
     const out = addDiagonal(addDiagonal(r, 'w1', 'w3', 5000), 'w2', 'w4', 5000)
     expect(out.diagonals.map((d) => d.id)).toEqual(['d1', 'd2'])
   })
+
+  it('addDiagonal ids never collide with doors, windows, slopes or beams', () => {
+    const withDoor = { ...r, doors: [{ id: 'd1', wall_id: 'w1', offset: 100, width: 800, height: 2000, hinge: 'start' as const, swing: 'in' as const }] }
+    const out = addDiagonal(withDoor, 'w1', 'w3', 5000)
+    expect(out.diagonals[0].id).not.toBe('d1')
+    const ids = [...out.doors, ...out.windows, ...out.slopes, ...out.beams, ...out.diagonals].map((x) => x.id)
+    expect(new Set(ids).size).toBe(ids.length)
+  })
 })
 
 const door = (id: string, wall_id: string, offset: number): Door => ({
   id, wall_id, offset, width: 900, height: 2000, hinge: 'start', swing: 'in',
 })
 const win = (id: string, wall_id: string, offset: number): Win => ({
   id, wall_id, offset, width: 800, sill_height: 900, height: 1200,
 })
 
 describe('openings on corner edits', () => {
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/roomEdit.ts head-finalfix/frontend/src/room/roomEdit.ts
--- base-finalfix/frontend/src/room/roomEdit.ts	2026-11-22 22:05:44
+++ head-finalfix/frontend/src/room/roomEdit.ts	2026-11-22 22:31:46
@@ -1,12 +1,13 @@
 import type { Point, Room } from '../api/types'
 import { rectangleRoom } from './geometry'
+import { allIds, freshId } from './openings'
 
 function nextWallId(room: Room): string {
   let n = room.walls.length + 1
   while (room.walls.some((w) => w.id === `w${n}`)) n++
   return `w${n}`
 }
 
 const uniqueId = (taken: Set<string>, base: string) => {
   let id = base
   for (let k = 2; taken.has(id); k++) id = `${base}-${k}`
@@ -137,14 +138,13 @@
   const j = room.walls.findIndex((w) => w.id === b)
   if (i < 0 || j < 0) return false
   return (i + 1) % n === j || (j + 1) % n === i
 }
 
 export function moveCorner(room: Room, wallId: string, to: Point): Room {
   return { ...room, walls: room.walls.map((w) => (w.id === wallId ? { ...w, start: to } : w)) }
 }
 
 export function addDiagonal(room: Room, a: string, b: string, length: number): Room {
-  let n = room.diagonals.length + 1
-  while (room.diagonals.some((d) => d.id === `d${n}`)) n++
-  return { ...room, diagonals: [...room.diagonals, { id: `d${n}`, a, b, length }] }
+  const id = freshId(allIds(room), 'd')
+  return { ...room, diagonals: [...room.diagonals, { id, a, b, length }] }
 }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/store.test.ts head-finalfix/frontend/src/room/store.test.ts
--- base-finalfix/frontend/src/room/store.test.ts	2026-11-22 20:33:42
+++ head-finalfix/frontend/src/room/store.test.ts	2026-11-22 22:32:03
@@ -216,11 +216,45 @@
     expect(h.put.mock.calls[0][1].room.ceiling_height).toBe(2600)
   })
 
   it('flush() saves a pending edit now', async () => {
     wireBackend()
     await st().load('p1')
     st().setRoom(withH(2600))
     await st().flush()
     expect(h.put).toHaveBeenCalledTimes(1)
   })
+
+  it('pagehide with a pending edit sends a keepalive PUT, and only once', async () => {
+    wireBackend()
+    await st().load('p1')
+    const f = vi.fn().mockResolvedValue(new Response('{}'))
+    vi.stubGlobal('fetch', f)
+    try {
+      st().setRoom(withH(2700))
+      window.dispatchEvent(new Event('pagehide'))
+      expect(f).toHaveBeenCalledTimes(1)
+      const [url, init] = f.mock.calls[0]
+      expect(url).toBe('/api/projects/p1')
+      expect(init.method).toBe('PUT')
+      expect(init.keepalive).toBe(true)
+      expect(JSON.parse(init.body).room.ceiling_height).toBe(2700)
+      window.dispatchEvent(new Event('pagehide'))
+      expect(f).toHaveBeenCalledTimes(1)
+    } finally {
+      vi.unstubAllGlobals()
+    }
+  })
+
+  it('pagehide with nothing pending sends nothing', async () => {
+    wireBackend()
+    await st().load('p1')
+    const f = vi.fn()
+    vi.stubGlobal('fetch', f)
+    try {
+      window.dispatchEvent(new Event('pagehide'))
+      expect(f).not.toHaveBeenCalled()
+    } finally {
+      vi.unstubAllGlobals()
+    }
+  })
 })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/store.ts head-finalfix/frontend/src/room/store.ts
--- base-finalfix/frontend/src/room/store.ts	2026-11-22 20:33:48
+++ head-finalfix/frontend/src/room/store.ts	2026-11-22 22:32:03
@@ -48,20 +48,34 @@
 
 // Module-level plumbing (timers, sequence numbers) so stale work can be discarded.
 let computeSeq = 0
 let loadSeq = 0
 let computeTimer: ReturnType<typeof setTimeout> | undefined
 let saveTimer: ReturnType<typeof setTimeout> | undefined
 let savePending = false
 let inflight: Promise<void> | null = null
 let saveAgain = false
 
+/** Tab closing: a normal async save may never finish, so send the pending edit with a keepalive PUT. */
+function flushKeepalive() {
+  const s = useRoomStore.getState()
+  if (!savePending || !s.project || s.blockedReason !== null || s.loadError !== null) return
+  clearTimeout(saveTimer)
+  savePending = false
+  void fetch(`/api/projects/${s.project.id}`, {
+    method: 'PUT',
+    keepalive: true,
+    headers: { 'Content-Type': 'application/json' },
+    body: JSON.stringify({ room: s.project.room }),
+  }).catch(() => {})
+}
+
 const errMsg = (e: unknown) => (e instanceof ApiError ? e.detail : e instanceof Error ? e.message : String(e))
 
 function clearTimers() {
   clearTimeout(computeTimer)
   clearTimeout(saveTimer)
   savePending = false
 }
 
 export const useRoomStore = create<RoomState>((set, get) => {
   const canSave = () => {
@@ -192,10 +206,17 @@
       })
       return mine
     },
 
     flush: async () => {
       if (savePending || saveAgain) await get().save()
       else if (inflight) await inflight
     },
   }
 })
+
+if (typeof window !== 'undefined') {
+  window.addEventListener('pagehide', flushKeepalive)
+  document.addEventListener('visibilitychange', () => {
+    if (document.visibilityState === 'hidden') flushKeepalive()
+  })
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/units.test.ts head-finalfix/frontend/src/room/units.test.ts
--- base-finalfix/frontend/src/room/units.test.ts	2026-11-22 22:18:15
+++ head-finalfix/frontend/src/room/units.test.ts	2026-11-22 22:32:03
@@ -48,11 +48,17 @@
     expect(formatLength(3657, 'in')).toBe('12′ 0″')
   })
 })
 
 describe('parseLength allowZero', () => {
   it('accepts 0 only when allowed; negatives always rejected', () => {
     expect(parseLength('0', 'cm', { allowZero: true })).toBe(0)
     expect(() => parseLength('0', 'cm')).toThrow()
     expect(() => parseLength('-5', 'cm', { allowZero: true })).toThrow()
   })
+
+  it('rejects lengths over 100 m', () => {
+    expect(parseLength('100 m', 'cm')).toBe(100000)
+    expect(() => parseLength('100.1 m', 'cm')).toThrow(/100 m or less/)
+    expect(() => parseLength('99999999', 'cm')).toThrow(LengthParseError)
+  })
 })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-finalfix/frontend/src/room/units.ts head-finalfix/frontend/src/room/units.ts
--- base-finalfix/frontend/src/room/units.ts	2026-11-22 22:18:15
+++ head-finalfix/frontend/src/room/units.ts	2026-11-22 22:31:46
@@ -1,19 +1,20 @@
 import type { Units } from '../api/types'
 
 export class LengthParseError extends Error {
   constructor(message: string) {
     super(message)
     this.name = 'LengthParseError'
   }
 }
 
+export const MAX_LENGTH_MM = 100_000
 const MM_PER_INCH = 25.4
 const MM_PER_FOOT = 304.8
 const NUM = String.raw`(\d+(?:\.\d+)?|\.\d+)`
 const FEET_INCHES = new RegExp(String.raw`^${NUM}\s*(?:ft|'|′)\s*(?:${NUM}\s*(?:in|"|″)?)?$`)
 const SINGLE = new RegExp(String.raw`^${NUM}\s*(mm|cm|m|in|ft|"|″|'|′)?$`)
 
 const UNIT_MM: Record<string, number> = {
   mm: 1,
   cm: 10,
   m: 1000,
@@ -33,20 +34,21 @@
   let mm: number
   const fi = FEET_INCHES.exec(s)
   if (fi) {
     mm = parseFloat(fi[1]) * MM_PER_FOOT + (fi[2] ? parseFloat(fi[2]) * MM_PER_INCH : 0)
   } else {
     const m = SINGLE.exec(s)
     if (!m) throw new LengthParseError(`Can't read "${text.trim()}" as a length`)
     mm = parseFloat(m[1]) * UNIT_MM[m[2] ?? (unit === 'cm' ? 'cm' : 'in')]
   }
   const out = Math.round(mm)
+  if (out > MAX_LENGTH_MM) throw new LengthParseError('Length must be 100 m or less')
   if (!Number.isFinite(out) || out < 0 || (out === 0 && !opts.allowZero)) throw new LengthParseError(opts.allowZero ? 'Length cannot be negative' : 'Length must be greater than zero')
   return out
 }
 
 const FRACTIONS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞']
 
 export function formatLength(mm: number, unit: Units): string {
   if (unit === 'cm') return `${(mm / 10).toFixed(1)} cm`
   const sign = mm < 0 ? '-' : ''
   const eighths = Math.round((Math.abs(mm) / MM_PER_INCH) * 8)
