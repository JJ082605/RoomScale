# Review package: base-t1 -> final (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Only in final: README.md
Only in final: backend
Only in final: frontend
Only in final: scripts
Only in final: shared

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/README.md final/README.md
--- base-t1/README.md	1969-12-31 19:00:00
+++ final/README.md	2026-11-22 22:22:41
@@ -0,0 +1,82 @@
+# Room Builder
+
+A local web app for planning real rooms with **exact dimensions**. You draw a room, enter tape-measure numbers, and the app works out the true geometry (walls, corners, doors, windows, ceiling, beams) and shows it in 2D and 3D. React + TypeScript + Vite frontend, FastAPI backend, everything stored as JSON files on your machine.
+
+## Status
+
+- Done: Phase 0 (project skeleton, storage, launcher) and Phase 1 (room drawer with exact measurements, 3D view, AI provider profiles).
+- Later: photo capture, catalog / IKEA items, AI fill, polish (undo/redo, export/import, data-folder setting).
+
+## Setup
+
+Needs Python 3.14, Node, and pnpm.
+
+**Mac**
+
+```bash
+python3.14 -m venv venv
+venv/bin/python -m pip install -e "backend[dev]"
+cd frontend && pnpm install
+```
+
+**Windows**
+
+```powershell
+py -3.14 -m venv venv
+venv\Scripts\python -m pip install -e "backend[dev]"
+cd frontend; pnpm install
+```
+
+## Run
+
+From the project root, using the venv interpreter:
+
+```bash
+venv/bin/python scripts/dev.py          # Windows: venv\Scripts\python scripts\dev.py
+```
+
+This starts the backend (port 8000) and the frontend (http://localhost:5173). Ctrl-C stops both.
+
+## Where your data lives
+
+Projects are plain JSON in `~/RoomBuilder` (Windows: `C:\Users\<you>\RoomBuilder`). Set `ROOMBUILDER_DATA_DIR` to use another folder.
+
+To move a project between machines (until export arrives in Phase 5): copy `projects/<id>.json` from the data folder on one machine into the same `projects/` folder on the other.
+
+## Adding AI providers
+
+Open **Settings** in the app and add a provider profile.
+
+- API keys are stored in the OS keychain (macOS Keychain / Windows Credential Manager), never in the project files.
+- **Ollama on the 5090 PC, used from the Mac:**
+  1. On the PC, set the environment variable `OLLAMA_HOST=0.0.0.0` and restart Ollama.
+  2. In Windows Firewall, allow inbound TCP 11434 on **Private** networks.
+  3. In the profile on the Mac, use `http://<pc-ip>:11434` as the URL.
+
+## Using the room drawer
+
+- **Rectangle room** makes a quick box from width x length; **Draw room** lets you click corners (click the first corner to close; Shift turns off angle snap; Esc cancels). Double-click a wall to add a corner; drag corners to move them.
+- Think of the drawing as a **sketch** and your tape measurements as the **exact** truth: the app rebuilds the real shape from the numbers you enter.
+- Select a wall and type its tape-measure length. Measured walls show an `M` badge.
+- **Closure gap:** real walls rarely meet perfectly. If your numbers do not close the shape, a banner shows the gap (e.g. "The walls don't meet by 3.2 cm").
+- **Absorbing wall:** pick one wall to take up the gap (banner button, or select a wall and use "Use this wall to absorb the gap"). The banner then reads "Wall N absorbs the X gap".
+- **Diagonals:** measure corner to corner (Add diagonal, pick two non-adjacent corners) to pin down a skewed room.
+- Select a wall to add doors and windows; set ceiling height, slopes and beams in the side panels.
+
+## Running tests
+
+```bash
+cd backend && ../venv/bin/python -m pytest -q       # backend
+cd frontend && pnpm vitest run                       # frontend unit tests
+cd frontend && pnpm exec playwright install chromium # once
+cd frontend && pnpm exec playwright test             # end-to-end (starts its own servers and a temp data folder)
+```
+
+The e2e config picks the venv interpreter for your OS automatically. Playwright starts its own server on port 5173, so stop `dev.py` first.
+
+## Known limits
+
+- No undo/redo yet.
+- The visuals (2D plan, 3D view) are only checked by hand; the automated tests cover behavior, not looks.
+- The 3D view can show cosmetic artifacts at some corners.
+- IKEA/catalog, photo capture, and AI fill are not built yet.
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/pyproject.toml final/backend/pyproject.toml
--- base-t1/backend/pyproject.toml	1969-12-31 19:00:00
+++ final/backend/pyproject.toml	2026-11-22 20:08:40
@@ -0,0 +1,30 @@
+[build-system]
+requires = ["setuptools>=68"]
+build-backend = "setuptools.build_meta"
+
+[project]
+name = "roombuilder"
+version = "0.1.0"
+requires-python = ">=3.14"
+dependencies = [
+  "fastapi",
+  "uvicorn[standard]",
+  "pydantic>=2",
+  "httpx",
+  "shapely",
+  "numpy",
+  "scipy",
+  "keyring",
+]
+
+[project.optional-dependencies]
+dev = ["pytest"]
+
+[tool.setuptools.packages.find]
+include = ["roombuilder*"]
+
+[tool.pytest.ini_options]
+testpaths = ["tests"]
+filterwarnings = [
+  "ignore:Using `httpx` with `starlette.testclient` is deprecated:starlette.exceptions.StarletteDeprecationWarning",
+]
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/ai/models.py final/backend/roombuilder/ai/models.py
--- base-t1/backend/roombuilder/ai/models.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/ai/models.py	2026-11-22 20:13:35
@@ -0,0 +1,35 @@
+from typing import Literal
+
+from pydantic import BaseModel, Field
+
+ProviderType = Literal["ollama", "openai", "anthropic", "google", "openrouter", "openai_compatible"]
+
+DEFAULT_BASE_URLS: dict[ProviderType, str | None] = {
+    "ollama": "http://localhost:11434",
+    "openai": "https://api.openai.com/v1",
+    "anthropic": "https://api.anthropic.com",
+    "google": "https://generativelanguage.googleapis.com/v1beta/openai",
+    "openrouter": "https://openrouter.ai/api/v1",
+    "openai_compatible": None,
+}
+
+
+class ProviderProfile(BaseModel):
+    id: str
+    name: str = Field(min_length=1, max_length=60)
+    type: ProviderType
+    base_url: str
+    has_api_key: bool
+
+
+class ModelInfo(BaseModel):
+    id: str
+    vision: bool | None = None  # None means unknown
+
+
+class TestResult(BaseModel):
+    __test__ = False  # not a pytest class
+
+    ok: bool
+    models: list[ModelInfo] = []
+    error: str | None = None
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/ai/profiles.py final/backend/roombuilder/ai/profiles.py
--- base-t1/backend/roombuilder/ai/profiles.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/ai/profiles.py	2026-11-22 20:11:31
@@ -0,0 +1,91 @@
+import sqlite3
+import uuid
+
+from roombuilder.ai import secrets
+from roombuilder.ai.models import DEFAULT_BASE_URLS, ProviderProfile, ProviderType
+
+
+class ProfileStore:
+    def __init__(self, conn: sqlite3.Connection):
+        self.conn = conn
+        conn.execute(
+            "CREATE TABLE IF NOT EXISTS provider_profiles ("
+            "id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, base_url TEXT NOT NULL)"
+        )
+        conn.commit()
+
+    def _has_key(self, profile_id: str) -> bool:
+        try:
+            return secrets.get_api_key(profile_id) is not None
+        except secrets.SecretStoreError:
+            return False
+
+    def _profile(self, row) -> ProviderProfile:
+        return ProviderProfile(
+            id=row[0], name=row[1], type=row[2], base_url=row[3], has_api_key=self._has_key(row[0])
+        )
+
+    def list(self) -> list[ProviderProfile]:
+        rows = self.conn.execute(
+            "SELECT id, name, type, base_url FROM provider_profiles ORDER BY rowid"
+        ).fetchall()
+        return [self._profile(r) for r in rows]
+
+    def get(self, id: str) -> ProviderProfile:
+        row = self.conn.execute(
+            "SELECT id, name, type, base_url FROM provider_profiles WHERE id = ?", (id,)
+        ).fetchone()
+        if row is None:
+            raise KeyError(id)
+        return self._profile(row)
+
+    def _store_key(self, id: str, api_key: str) -> str | None:
+        try:
+            if api_key:
+                secrets.set_api_key(id, api_key)
+            else:
+                secrets.delete_api_key(id)
+        except secrets.SecretStoreError as exc:
+            return f"Profile saved, but the API key could not be stored in the OS keyring: {exc}"
+        return None
+
+    def create(
+        self, name: str, type: ProviderType, base_url: str | None, api_key: str | None
+    ) -> tuple[ProviderProfile, str | None]:
+        base_url = base_url or DEFAULT_BASE_URLS[type]
+        if not base_url:
+            raise ValueError("base_url is required for this provider type")
+        id = uuid.uuid4().hex
+        self.conn.execute(
+            "INSERT INTO provider_profiles (id, name, type, base_url) VALUES (?, ?, ?, ?)",
+            (id, name, type, base_url),
+        )
+        self.conn.commit()
+        warning = self._store_key(id, api_key) if api_key else None
+        return self.get(id), warning
+
+    def update(
+        self,
+        id: str,
+        name: str | None = None,
+        base_url: str | None = None,
+        api_key: str | None = None,
+    ) -> tuple[ProviderProfile, str | None]:
+        current = self.get(id)  # KeyError if unknown
+        self.conn.execute(
+            "UPDATE provider_profiles SET name = ?, base_url = ? WHERE id = ?",
+            (name or current.name, base_url or current.base_url, id),
+        )
+        self.conn.commit()
+        # None leaves the key unchanged; "" removes it.
+        warning = self._store_key(id, api_key) if api_key is not None else None
+        return self.get(id), warning
+
+    def delete(self, id: str) -> None:
+        self.get(id)  # KeyError if unknown
+        self.conn.execute("DELETE FROM provider_profiles WHERE id = ?", (id,))
+        self.conn.commit()
+        try:
+            secrets.delete_api_key(id)
+        except secrets.SecretStoreError:
+            pass
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/ai/providers/__init__.py final/backend/roombuilder/ai/providers/__init__.py
--- base-t1/backend/roombuilder/ai/providers/__init__.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/ai/providers/__init__.py	2026-11-22 20:13:35
@@ -0,0 +1,19 @@
+import httpx
+
+from roombuilder.ai.models import ProviderProfile
+from roombuilder.ai.providers.anthropic import AnthropicProvider
+from roombuilder.ai.providers.base import Provider, ProviderError
+from roombuilder.ai.providers.ollama import OllamaProvider
+from roombuilder.ai.providers.openai_compat import OpenAICompatProvider
+
+__all__ = ["Provider", "ProviderError", "make_provider"]
+
+
+def make_provider(
+    profile: ProviderProfile, api_key: str | None, client: httpx.Client | None = None
+) -> Provider:
+    if profile.type == "ollama":
+        return OllamaProvider(profile.base_url, api_key, client)
+    if profile.type == "anthropic":
+        return AnthropicProvider(profile.base_url, api_key, client)
+    return OpenAICompatProvider(profile.base_url, api_key, client)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/ai/providers/anthropic.py final/backend/roombuilder/ai/providers/anthropic.py
--- base-t1/backend/roombuilder/ai/providers/anthropic.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/ai/providers/anthropic.py	2026-11-22 20:13:35
@@ -0,0 +1,17 @@
+from roombuilder.ai.models import ModelInfo
+from roombuilder.ai.providers.base import HttpProvider, shape_error
+
+
+class AnthropicProvider(HttpProvider):
+    def __init__(self, base_url, api_key, client=None):
+        headers = {"anthropic-version": "2023-06-01"}
+        if api_key:
+            headers["x-api-key"] = api_key
+        super().__init__(base_url, headers, client)
+
+    def list_models(self) -> list[ModelInfo]:
+        data = self.request("GET", "/v1/models")
+        try:
+            return [ModelInfo(id=m["id"], vision=True) for m in data["data"]]
+        except (KeyError, TypeError):
+            raise shape_error() from None
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/ai/providers/base.py final/backend/roombuilder/ai/providers/base.py
--- base-t1/backend/roombuilder/ai/providers/base.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/ai/providers/base.py	2026-11-22 20:13:35
@@ -0,0 +1,53 @@
+from typing import Any, Protocol
+
+import httpx
+
+from roombuilder.ai.models import ModelInfo
+
+TIMEOUT_SECONDS = 10
+BAD_SHAPE = "Unexpected response from server."
+
+
+class ProviderError(Exception):
+    pass
+
+
+class Provider(Protocol):
+    def list_models(self) -> list[ModelInfo]: ...
+
+
+class HttpProvider:
+    """Shared HTTP plumbing: maps every transport/HTTP failure to a ProviderError."""
+
+    def __init__(self, base_url: str, headers: dict[str, str], client: httpx.Client | None):
+        self.base_url = base_url.rstrip("/")
+        self.headers = headers
+        self.client = client or httpx.Client()
+
+    def request(self, method: str, path: str, json: Any = None) -> Any:
+        try:
+            resp = self.client.request(
+                method,
+                self.base_url + path,
+                headers=self.headers,
+                json=json,
+                timeout=TIMEOUT_SECONDS,
+            )
+        except httpx.TimeoutException:
+            raise ProviderError(f"{self.base_url} didn't respond within {TIMEOUT_SECONDS} s.") from None
+        except httpx.TransportError:
+            raise ProviderError(
+                f"Can't reach {self.base_url}. Is the server running and reachable on your network?"
+            ) from None
+        if resp.status_code in (401, 403):
+            raise ProviderError(f"The server rejected the API key (HTTP {resp.status_code}).")
+        if not resp.is_success:
+            raise ProviderError(f"HTTP {resp.status_code}: {resp.text[:200]}")
+        try:
+            return resp.json()
+        except ValueError:
+            raise ProviderError(BAD_SHAPE) from None
+
+
+def shape_error() -> ProviderError:
+    return ProviderError(BAD_SHAPE)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/ai/providers/ollama.py final/backend/roombuilder/ai/providers/ollama.py
--- base-t1/backend/roombuilder/ai/providers/ollama.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/ai/providers/ollama.py	2026-11-22 20:13:35
@@ -0,0 +1,20 @@
+from roombuilder.ai.models import ModelInfo
+from roombuilder.ai.providers.base import HttpProvider, shape_error
+
+
+class OllamaProvider(HttpProvider):
+    def __init__(self, base_url, api_key=None, client=None):
+        super().__init__(base_url, {}, client)
+
+    def list_models(self) -> list[ModelInfo]:
+        tags = self.request("GET", "/api/tags")
+        try:
+            names = [m["name"] for m in tags["models"]]
+            return [ModelInfo(id=n, vision=self._vision(n)) for n in names]
+        except (KeyError, TypeError):
+            raise shape_error() from None
+
+    def _vision(self, name: str) -> bool | None:
+        info = self.request("POST", "/api/show", json={"model": name})
+        caps = info.get("capabilities") if isinstance(info, dict) else None
+        return None if caps is None else "vision" in caps
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/ai/providers/openai_compat.py final/backend/roombuilder/ai/providers/openai_compat.py
--- base-t1/backend/roombuilder/ai/providers/openai_compat.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/ai/providers/openai_compat.py	2026-11-22 20:13:35
@@ -0,0 +1,15 @@
+from roombuilder.ai.models import ModelInfo
+from roombuilder.ai.providers.base import HttpProvider, shape_error
+
+
+class OpenAICompatProvider(HttpProvider):
+    def __init__(self, base_url, api_key, client=None):
+        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
+        super().__init__(base_url, headers, client)
+
+    def list_models(self) -> list[ModelInfo]:
+        data = self.request("GET", "/models")
+        try:
+            return [ModelInfo(id=m["id"], vision=None) for m in data["data"]]
+        except (KeyError, TypeError):
+            raise shape_error() from None
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/ai/secrets.py final/backend/roombuilder/ai/secrets.py
--- base-t1/backend/roombuilder/ai/secrets.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/ai/secrets.py	2026-11-22 20:11:31
@@ -0,0 +1,36 @@
+import keyring
+from keyring.errors import KeyringError, PasswordDeleteError
+
+SERVICE = "room-builder"
+
+
+class SecretStoreError(Exception):
+    pass
+
+
+def _fail(exc: Exception) -> SecretStoreError:
+    # Report only the exception type: its text could in principle echo the key.
+    return SecretStoreError(f"keyring unavailable ({type(exc).__name__})")
+
+
+def set_api_key(profile_id: str, key: str) -> None:
+    try:
+        keyring.set_password(SERVICE, profile_id, key)
+    except KeyringError as exc:
+        raise _fail(exc) from None
+
+
+def get_api_key(profile_id: str) -> str | None:
+    try:
+        return keyring.get_password(SERVICE, profile_id)
+    except KeyringError as exc:
+        raise _fail(exc) from None
+
+
+def delete_api_key(profile_id: str) -> None:
+    try:
+        keyring.delete_password(SERVICE, profile_id)
+    except PasswordDeleteError:
+        pass
+    except KeyringError as exc:
+        raise _fail(exc) from None
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/api/projects.py final/backend/roombuilder/api/projects.py
--- base-t1/backend/roombuilder/api/projects.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/api/projects.py	2026-11-22 20:16:18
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/api/providers.py final/backend/roombuilder/api/providers.py
--- base-t1/backend/roombuilder/api/providers.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/api/providers.py	2026-11-22 20:13:35
@@ -0,0 +1,90 @@
+import sqlite3
+from typing import Self
+
+import httpx
+from fastapi import APIRouter, Depends, HTTPException, Request, Response
+from pydantic import BaseModel, Field, model_validator
+
+from roombuilder.ai.models import DEFAULT_BASE_URLS, ProviderProfile, ProviderType, TestResult
+from roombuilder.ai.profiles import ProfileStore
+from roombuilder.ai.providers import ProviderError, make_provider
+from roombuilder.ai.secrets import SecretStoreError, get_api_key
+from roombuilder.api.settings import get_conn
+
+router = APIRouter()
+
+
+class ProfileCreate(BaseModel):
+    name: str = Field(min_length=1, max_length=60)
+    type: ProviderType
+    base_url: str | None = None
+    api_key: str | None = None
+
+    @model_validator(mode="after")
+    def _need_base_url(self) -> Self:
+        if not (self.base_url or DEFAULT_BASE_URLS[self.type]):
+            raise ValueError("base_url is required for this provider type")
+        return self
+
+
+class ProfileUpdate(BaseModel):
+    name: str | None = Field(default=None, min_length=1, max_length=60)
+    base_url: str | None = None
+    api_key: str | None = None
+
+
+class ProfileResult(BaseModel):
+    profile: ProviderProfile
+    warning: str | None
+
+
+def get_store(conn: sqlite3.Connection = Depends(get_conn)) -> ProfileStore:
+    return ProfileStore(conn)
+
+
+@router.get("/providers")
+def list_providers(store: ProfileStore = Depends(get_store)) -> list[ProviderProfile]:
+    return store.list()
+
+
+@router.post("/providers")
+def create_provider(body: ProfileCreate, store: ProfileStore = Depends(get_store)) -> ProfileResult:
+    profile, warning = store.create(body.name, body.type, body.base_url, body.api_key)
+    return ProfileResult(profile=profile, warning=warning)
+
+
+@router.put("/providers/{id}")
+def update_provider(
+    id: str, body: ProfileUpdate, store: ProfileStore = Depends(get_store)
+) -> ProfileResult:
+    try:
+        profile, warning = store.update(id, body.name, body.base_url, body.api_key)
+    except KeyError:
+        raise HTTPException(404, "Unknown provider profile") from None
+    return ProfileResult(profile=profile, warning=warning)
+
+
+@router.delete("/providers/{id}", status_code=204)
+def delete_provider(id: str, store: ProfileStore = Depends(get_store)) -> Response:
+    try:
+        store.delete(id)
+    except KeyError:
+        raise HTTPException(404, "Unknown provider profile") from None
+    return Response(status_code=204)
+
+
+@router.post("/providers/{id}/test")
+def test_provider(id: str, request: Request, store: ProfileStore = Depends(get_store)) -> TestResult:
+    try:
+        profile = store.get(id)
+    except KeyError:
+        raise HTTPException(404, "Unknown provider profile") from None
+    try:
+        api_key = get_api_key(id)
+        # app.state.http_transport lets tests inject httpx.MockTransport.
+        transport = getattr(request.app.state, "http_transport", None)
+        with httpx.Client(transport=transport) as client:
+            models = make_provider(profile, api_key, client).list_models()
+    except (ProviderError, SecretStoreError) as exc:
+        return TestResult(ok=False, error=str(exc))
+    return TestResult(ok=True, models=models)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/api/rooms.py final/backend/roombuilder/api/rooms.py
--- base-t1/backend/roombuilder/api/rooms.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/api/rooms.py	2026-11-22 20:24:06
@@ -0,0 +1,47 @@
+from fastapi import APIRouter
+from pydantic import BaseModel
+
+from roombuilder.geometry.derived import Zone, keeplow_zones, keepout_zones
+from roombuilder.geometry.reconcile import ReconcileResult, reconcile
+from roombuilder.geometry.room import Room
+from roombuilder.geometry.validate import (
+    RoomIssue,
+    WallDescriptor,
+    normalize_orientation,
+    validate_room,
+    wall_descriptors,
+)
+
+router = APIRouter()
+
+
+class ValidateBody(BaseModel):
+    room: Room
+
+
+class ValidateResult(BaseModel):
+    room: Room
+    issues: list[RoomIssue]
+    walls: list[WallDescriptor]
+
+
+@router.post("/rooms/validate")
+def validate(body: ValidateBody) -> ValidateResult:
+    room = normalize_orientation(body.room)
+    return ValidateResult(room=room, issues=validate_room(room), walls=wall_descriptors(room))
+
+
+class DerivedResult(BaseModel):
+    keepout: list[Zone]
+    keeplow: list[Zone]
+
+
+@router.post("/rooms/derived")
+def derived(body: ValidateBody) -> DerivedResult:
+    room = normalize_orientation(body.room)
+    return DerivedResult(keepout=keepout_zones(room), keeplow=keeplow_zones(room))
+
+
+@router.post("/rooms/reconcile")
+def reconcile_room(body: ValidateBody) -> ReconcileResult:
+    return reconcile(normalize_orientation(body.room))
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/api/settings.py final/backend/roombuilder/api/settings.py
--- base-t1/backend/roombuilder/api/settings.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/api/settings.py	2026-11-22 20:07:46
@@ -0,0 +1,33 @@
+import sqlite3
+from collections.abc import Iterator
+from typing import Literal
+
+from fastapi import APIRouter, Depends, Request
+from pydantic import BaseModel
+
+from roombuilder.storage import db
+
+router = APIRouter()
+
+
+def get_conn(request: Request) -> Iterator[sqlite3.Connection]:
+    conn = db.connect(request.app.state.data_dir)
+    try:
+        yield conn
+    finally:
+        conn.close()
+
+
+class Settings(BaseModel):
+    units: Literal["cm", "in"]
+
+
+@router.get("/settings")
+def read_settings(conn: sqlite3.Connection = Depends(get_conn)) -> Settings:
+    return Settings(units=db.get_setting(conn, "units", "cm"))
+
+
+@router.put("/settings")
+def update_settings(body: Settings, conn: sqlite3.Connection = Depends(get_conn)) -> Settings:
+    db.set_setting(conn, "units", body.units)
+    return body
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/geometry/derived.py final/backend/roombuilder/geometry/derived.py
--- base-t1/backend/roombuilder/geometry/derived.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/geometry/derived.py	2026-11-22 20:25:53
@@ -0,0 +1,143 @@
+import math
+
+from pydantic import BaseModel
+from shapely import Polygon
+from shapely.geometry.polygon import orient
+
+from roombuilder.geometry.room import Point, Room
+
+WINDOW_KEEP_LOW_DEPTH_MM = 500
+DOOR_SWING_SEGMENTS = 16
+
+
+class Zone(BaseModel):
+    kind: str
+    element_id: str
+    polygon: list[Point]
+    max_height: int | None = None
+
+
+def _wall_frame(room: Room, wall_id: str):
+    """Return (start, unit direction, inward normal, length) of a wall of a CCW room.
+
+    None when the wall does not exist or has zero length.
+    """
+    n = len(room.walls)
+    for i, w in enumerate(room.walls):
+        if w.id == wall_id:
+            nxt = room.walls[(i + 1) % n].start
+            dx, dy = nxt.x - w.start.x, nxt.y - w.start.y
+            length = math.hypot(dx, dy)
+            if length == 0:
+                return None
+            ux, uy = dx / length, dy / length
+            return (w.start.x, w.start.y), (ux, uy), (-uy, ux), length
+    return None
+
+
+def _room_polygon(room: Room) -> Polygon | None:
+    if len(room.walls) < 3:
+        return None
+    poly = Polygon([(w.start.x, w.start.y) for w in room.walls])
+    return poly if poly.is_valid and not poly.is_empty else None
+
+
+def _zone(room_poly: Polygon | None, coords: list[tuple[float, float]], **fields) -> Zone | None:
+    """Build a CCW integer-point zone, clipped to the room polygon when it is valid.
+
+    If clipping leaves several parts, the largest is kept; an empty result drops the zone.
+    """
+    geom = Polygon(coords)
+    if not geom.is_valid:
+        geom = geom.buffer(0)
+    if room_poly is not None:
+        geom = geom.intersection(room_poly)
+    if geom.geom_type != "Polygon":
+        parts = [g for g in getattr(geom, "geoms", []) if g.geom_type == "Polygon"]
+        geom = max(parts, key=lambda g: g.area, default=None)
+    if geom is None or geom.is_empty or geom.area == 0:
+        return None
+    geom = orient(geom, 1.0)
+    return Zone(polygon=[_pt(x, y) for x, y in geom.exterior.coords[:-1]], **fields)
+
+
+def _pt(x: float, y: float) -> Point:
+    return Point(x=round(x), y=round(y))
+
+
+def _dist_to_segment(px, py, ax, ay, bx, by) -> float:
+    dx, dy = bx - ax, by - ay
+    len2 = dx * dx + dy * dy
+    t = 0.0 if len2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len2))
+    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))
+
+
+def height_at(room: Room, x: float, y: float) -> float:
+    """Ceiling height in mm at plan point (x, y), for a counter-clockwise room.
+
+    Slopes: knee_height + d * tan(angle), d being the distance from the slope's
+    wall line toward the interior. A slope applies only where the point projects
+    onto the wall's span (0 <= t <= wall length) and d >= -1 mm (d in [-1, 0]
+    gives the knee height); elsewhere it is ignored, which keeps the wings of
+    non-convex rooms unaffected. Slopes on a missing or zero-length wall are
+    ignored. A slope never raises the ceiling.
+    Beams: ceiling_height - drop within width / 2 of the beam's center segment.
+    """
+    h = float(room.ceiling_height)
+    for s in room.slopes:
+        frame = _wall_frame(room, s.wall_id)
+        if frame is None:
+            continue
+        (px, py), (ux, uy), (nx, ny), length = frame
+        t = (x - px) * ux + (y - py) * uy
+        d = (x - px) * nx + (y - py) * ny
+        if t < 0 or t > length or d < -1:
+            continue
+        d = max(0.0, d)
+        h = min(h, s.knee_height + d * math.tan(math.radians(s.angle_deg)))
+    for b in room.beams:
+        if _dist_to_segment(x, y, b.start.x, b.start.y, b.end.x, b.end.y) <= b.width / 2:
+            h = min(h, room.ceiling_height - b.drop)
+    return h
+
+
+def keepout_zones(room: Room) -> list[Zone]:
+    room_poly = _room_polygon(room)
+    zones = []
+    for d in room.doors:
+        frame = _wall_frame(room, d.wall_id)
+        if d.swing != "in" or frame is None:
+            continue
+        (px, py), (ux, uy), (nx, ny), _ = frame
+        # Hinge at the opening end nearer the wall start ("start") or farther ("end").
+        if d.hinge == "start":
+            hx, hy, sign = px + ux * d.offset, py + uy * d.offset, 1
+        else:
+            hx, hy, sign = px + ux * (d.offset + d.width), py + uy * (d.offset + d.width), -1
+        coords = [(hx, hy)]
+        for k in range(DOOR_SWING_SEGMENTS + 1):
+            a = (math.pi / 2) * k / DOOR_SWING_SEGMENTS
+            along, inward = math.cos(a) * d.width, math.sin(a) * d.width
+            coords.append((hx + sign * ux * along + nx * inward, hy + sign * uy * along + ny * inward))
+        zone = _zone(room_poly, coords, kind="door_swing", element_id=d.id)
+        if zone:
+            zones.append(zone)
+    return zones
+
+
+def keeplow_zones(room: Room) -> list[Zone]:
+    room_poly = _room_polygon(room)
+    zones = []
+    for w in room.windows:
+        frame = _wall_frame(room, w.wall_id)
+        if frame is None:
+            continue
+        (px, py), (ux, uy), (nx, ny), _ = frame
+        a0, a1 = w.offset, w.offset + w.width
+        depth = WINDOW_KEEP_LOW_DEPTH_MM
+        corners = [(a0, 0), (a1, 0), (a1, depth), (a0, depth)]
+        coords = [(px + ux * a + nx * b, py + uy * a + ny * b) for a, b in corners]
+        zone = _zone(room_poly, coords, kind="window", element_id=w.id, max_height=w.sill_height)
+        if zone:
+            zones.append(zone)
+    return zones
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/geometry/reconcile.py final/backend/roombuilder/geometry/reconcile.py
--- base-t1/backend/roombuilder/geometry/reconcile.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/geometry/reconcile.py	2026-11-22 20:29:57
@@ -0,0 +1,162 @@
+"""Reconcile tape-measured lengths with the drawn polygon.
+
+Without diagonals, a traverse walks every wall except the closure wall at its
+measured length and current direction; the closure wall absorbs the gap, which
+is reported, never hidden. With diagonals, a least-squares fit over the corner
+positions settles the shape. Assumes a counter-clockwise room (the API
+normalizes first).
+
+Contract: ``reconcile`` is a pure function of the *sketch* (the room as drawn,
+plus its measurements). It never mutates its input, and the same sketch always
+gives the same result. Callers must keep the sketch as the source of truth and
+only display the output; they must NOT feed the output back in as the next
+input. The traverse takes each wall's direction from the sketch's drawn
+vertices, so a reconciled room fed back would carry the previous closure
+choice into the next result. Diagonals and measurements that reference
+unknown wall ids are skipped here; ``validate_room`` reports them.
+"""
+
+import logging
+import math
+from typing import Literal
+
+import numpy as np
+from pydantic import BaseModel
+from scipy.optimize import least_squares
+
+from roombuilder.geometry.room import Point, Room
+from roombuilder.geometry.validate import wall_length
+
+logger = logging.getLogger(__name__)
+
+ANGLE_PRIOR_WEIGHT = 0.05 * 1000  # residual units per radian of corner-angle change
+
+
+class Residual(BaseModel):
+    ref_id: str
+    kind: Literal["wall", "diagonal"]
+    measured: int
+    actual: float
+    delta: float
+
+
+class ReconcileResult(BaseModel):
+    room: Room
+    gap_mm: float
+    residuals: list[Residual]
+
+
+def reconcile(room: Room) -> ReconcileResult:
+    n = len(room.walls)
+    if n < 3:
+        return ReconcileResult(room=room, gap_mm=0.0, residuals=_residuals(room))
+    verts = np.array([(w.start.x, w.start.y) for w in room.walls], dtype=float)
+    if _diagonals(room):
+        new_verts = _least_squares(room, verts)
+        out = _with_vertices(room, new_verts)
+        residuals = _residuals(out)
+        gap = math.sqrt(sum(r.delta**2 for r in residuals) / len(residuals))
+    else:
+        new_verts, gap = _traverse(room, verts)
+        out = _with_vertices(room, new_verts)
+        residuals = _residuals(out)
+    return ReconcileResult(room=out, gap_mm=gap, residuals=residuals)
+
+
+def _measured_lengths(room: Room) -> list[int | None]:
+    return [room.wall_measurements.get(w.id) for w in room.walls]
+
+
+def _diagonals(room: Room) -> list[tuple[str, int, int, int]]:
+    """(id, corner index a, corner index b, length) for diagonals on known walls."""
+    index = {w.id: i for i, w in enumerate(room.walls)}
+    return [(d.id, index[d.a], index[d.b], d.length) for d in room.diagonals if d.a in index and d.b in index]
+
+
+def _traverse(room: Room, verts: np.ndarray) -> tuple[np.ndarray, float]:
+    n = len(verts)
+    ids = [w.id for w in room.walls]
+    k = ids.index(room.closure_wall_id) if room.closure_wall_id in ids else n - 1
+    measured = _measured_lengths(room)
+
+    def unit(i: int) -> np.ndarray:
+        d = verts[(i + 1) % n] - verts[i]
+        length = math.hypot(*d)
+        return d / length if length else np.zeros(2)
+
+    new = verts.copy()
+    p = verts[(k + 1) % n].copy()
+    for step in range(1, n):
+        i = (k + step) % n
+        new[i] = p
+        length = measured[i] if measured[i] is not None else math.hypot(*(verts[(i + 1) % n] - verts[i]))
+        p = p + unit(i) * length
+    new[k] = p
+    gap = 0.0
+    if measured[k] is not None:
+        gap = float(math.hypot(*(p + unit(k) * measured[k] - verts[(k + 1) % n])))
+    return new, gap
+
+
+def _least_squares(room: Room, verts: np.ndarray) -> np.ndarray:
+    """Fit corners to measured walls and diagonals.
+
+    Corner 0 is fixed and corner 1 slides along wall 0's current direction, so
+    the parameters are wall 0's length plus the free coordinates of corners
+    2..n-1 (no rigid motion left to drift).
+    """
+    n = len(verts)
+    measured = _measured_lengths(room)
+    diagonals = _diagonals(room)
+    v0 = verts[0]
+    d0 = verts[1] - v0
+    len0 = math.hypot(*d0)
+    u0 = d0 / len0 if len0 else np.array([1.0, 0.0])
+
+    def unpack(x: np.ndarray) -> np.ndarray:
+        return np.vstack([v0, v0 + x[0] * u0, x[1:].reshape(n - 2, 2)])
+
+    def turn_angles(v: np.ndarray) -> np.ndarray:
+        d_out = np.roll(v, -1, axis=0) - v
+        d_in = np.roll(d_out, 1, axis=0)
+        cross = d_in[:, 0] * d_out[:, 1] - d_in[:, 1] * d_out[:, 0]
+        dot = (d_in * d_out).sum(axis=1)
+        return np.arctan2(cross, dot)
+
+    base_angles = turn_angles(verts)
+
+    def residuals(x: np.ndarray) -> np.ndarray:
+        v = unpack(x)
+        lengths = np.hypot(*(np.roll(v, -1, axis=0) - v).T)
+        terms = [lengths[i] - m for i, m in enumerate(measured) if m is not None]
+        terms += [math.hypot(*(v[b] - v[a])) - length for _, a, b, length in diagonals]
+        delta = turn_angles(v) - base_angles
+        delta = (delta + math.pi) % (2 * math.pi) - math.pi
+        return np.concatenate([terms, ANGLE_PRIOR_WEIGHT * delta])
+
+    x0 = np.concatenate([[len0], verts[2:].ravel()])
+    fit = least_squares(residuals, x0)
+    if not fit.success:
+        logger.warning("Least-squares reconcile did not converge: %s", fit.message)
+    return unpack(fit.x)
+
+
+def _with_vertices(room: Room, verts: np.ndarray) -> Room:
+    walls = [
+        w.model_copy(update={"start": Point(x=round(float(x)), y=round(float(y)))})
+        for w, (x, y) in zip(room.walls, verts)
+    ]
+    return room.model_copy(update={"walls": walls})
+
+
+def _residuals(room: Room) -> list[Residual]:
+    out = [
+        Residual(ref_id=w.id, kind="wall", measured=m, actual=(actual := wall_length(room, w.id)), delta=actual - m)
+        for w in room.walls
+        if (m := room.wall_measurements.get(w.id)) is not None
+    ]
+    for diag_id, a, b, length in _diagonals(room):
+        pa, pb = room.walls[a].start, room.walls[b].start
+        actual = math.dist((pa.x, pa.y), (pb.x, pb.y))
+        out.append(Residual(ref_id=diag_id, kind="diagonal", measured=length, actual=actual, delta=actual - length))
+    return out
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/geometry/room.py final/backend/roombuilder/geometry/room.py
--- base-t1/backend/roombuilder/geometry/room.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/geometry/room.py	2026-11-22 20:16:18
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/geometry/validate.py final/backend/roombuilder/geometry/validate.py
--- base-t1/backend/roombuilder/geometry/validate.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/geometry/validate.py	2026-11-22 20:29:57
@@ -0,0 +1,168 @@
+import math
+
+from pydantic import BaseModel
+from shapely import LinearRing, LineString, Polygon
+from shapely.geometry.polygon import signed_area
+
+from roombuilder.geometry.room import Room
+
+MIN_WALL_LENGTH = 10
+MIN_CEILING_HEIGHT = 1500
+
+
+class RoomIssue(BaseModel):
+    code: str
+    message: str
+    element_id: str | None = None
+
+
+class WallDescriptor(BaseModel):
+    wall_id: str
+    length: int
+    has_door: bool
+    has_window: bool
+    is_longest: bool
+
+
+def _corners(room: Room) -> list[tuple[int, int]]:
+    return [(w.start.x, w.start.y) for w in room.walls]
+
+
+def wall_length(room: Room, wall_id: str) -> float:
+    for i, w in enumerate(room.walls):
+        if w.id == wall_id:
+            nxt = room.walls[(i + 1) % len(room.walls)].start
+            return math.dist((w.start.x, w.start.y), (nxt.x, nxt.y))
+    raise KeyError(wall_id)
+
+
+def normalize_orientation(room: Room) -> Room:
+    """Return the room with a counter-clockwise polygon.
+
+    For a clockwise polygon the wall order is reversed. Every wall id keeps its
+    start corner, so the physical segment old wall ``i`` covered (v[i] -> v[i+1])
+    is now covered by the wall with old id ``i+1``, running the other way.
+    Everything attached to a wall moves to that id; openings get their offsets
+    mirrored and door hinges swapped. Diagonals reference corners, which keep
+    their ids, so they need no change.
+    """
+    n = len(room.walls)
+    if n < 3 or signed_area(LinearRing(_corners(room))) >= 0:
+        return room
+
+    ids = [w.id for w in room.walls]
+    moved = {ids[i]: ids[(i + 1) % n] for i in range(n)}
+    lengths = {wid: wall_length(room, wid) for wid in ids}
+
+    def mirrored_offset(opening) -> int:
+        return round(lengths[opening.wall_id] - opening.offset - opening.width)
+
+    doors = [
+        d.model_copy(update={
+            "wall_id": moved[d.wall_id],
+            "offset": mirrored_offset(d),
+            "hinge": "end" if d.hinge == "start" else "start",
+        }) if d.wall_id in moved else d
+        for d in room.doors
+    ]
+    windows = [
+        w.model_copy(update={"wall_id": moved[w.wall_id], "offset": mirrored_offset(w)})
+        if w.wall_id in moved else w
+        for w in room.windows
+    ]
+    slopes = [
+        s.model_copy(update={"wall_id": moved[s.wall_id]}) if s.wall_id in moved else s
+        for s in room.slopes
+    ]
+    # Each id keeps its start corner (a per-corner field), but wall ids[j] now
+    # covers the segment old wall ids[j-1] covered. Per-segment fields
+    # (thickness today, and any future ones) must shift by one to follow it.
+    walls = [
+        w.model_copy(update={"thickness": room.walls[j - 1].thickness})
+        for j, w in enumerate(room.walls)
+    ]
+    return room.model_copy(update={
+        "walls": walls[:1] + walls[:0:-1],
+        "doors": doors,
+        "windows": windows,
+        "slopes": slopes,
+        "wall_measurements": {moved.get(k, k): v for k, v in room.wall_measurements.items()},
+        "closure_wall_id": moved.get(room.closure_wall_id, room.closure_wall_id),
+    })
+
+
+def validate_room(room: Room) -> list[RoomIssue]:
+    issues: list[RoomIssue] = []
+    wall_ids = {w.id for w in room.walls}
+    n = len(room.walls)
+
+    polygon = None
+    if n < 3:
+        issues.append(RoomIssue(code="too_few_walls", message=f"A room needs at least 3 walls, it has {n}.", element_id=None))
+    else:
+        for w in room.walls:
+            if wall_length(room, w.id) < MIN_WALL_LENGTH:
+                issues.append(RoomIssue(code="zero_length_wall", message=f"Wall {w.id} is shorter than {MIN_WALL_LENGTH} mm.", element_id=w.id))
+        polygon = Polygon(_corners(room))
+        if not polygon.is_valid:
+            issues.append(RoomIssue(code="self_intersection", message="The walls cross each other.", element_id=None))
+            polygon = None
+
+    by_wall: dict[str, list] = {}
+    for o in [*room.doors, *room.windows]:
+        if o.wall_id not in wall_ids:
+            issues.append(RoomIssue(code="opening_wall_missing", message=f"Opening {o.id} is on wall {o.wall_id}, which does not exist.", element_id=o.id))
+            continue
+        length = wall_length(room, o.wall_id)
+        if o.offset < 0 or o.offset + o.width > length:
+            issues.append(RoomIssue(code="opening_out_of_wall", message=f"Opening {o.id} does not fit within wall {o.wall_id}.", element_id=o.id))
+        by_wall.setdefault(o.wall_id, []).append(o)
+
+    for wid, openings in by_wall.items():
+        for i, a in enumerate(openings):
+            for b in openings[i + 1:]:
+                if a.offset < b.offset + b.width and b.offset < a.offset + a.width:
+                    issues.append(RoomIssue(code="openings_overlap", message=f"Openings {a.id} and {b.id} overlap on wall {wid}.", element_id=b.id))
+
+    for s in room.slopes:
+        if s.wall_id not in wall_ids:
+            issues.append(RoomIssue(code="slope_wall_missing", message=f"Slope {s.id} is on wall {s.wall_id}, which does not exist.", element_id=s.id))
+
+    if polygon is not None:
+        for b in room.beams:
+            if not polygon.covers(LineString([(b.start.x, b.start.y), (b.end.x, b.end.y)])):
+                issues.append(RoomIssue(code="beam_outside_room", message=f"Beam {b.id} goes outside the room.", element_id=b.id))
+
+    if room.closure_wall_id is not None and room.closure_wall_id not in wall_ids:
+        issues.append(RoomIssue(code="unknown_closure_wall", message=f"The wall chosen to absorb the closure gap ({room.closure_wall_id}) does not exist.", element_id=None))
+
+    for d in room.diagonals:
+        missing = [c for c in (d.a, d.b) if c not in wall_ids]
+        if missing:
+            issues.append(RoomIssue(code="diagonal_corner_missing", message=f"Diagonal {d.id} is measured from the corner of wall {', '.join(missing)}, which does not exist.", element_id=d.id))
+
+    for wid in room.wall_measurements:
+        if wid not in wall_ids:
+            issues.append(RoomIssue(code="measurement_wall_missing", message=f"There is a measurement for wall {wid}, which does not exist.", element_id=wid))
+
+    if room.ceiling_height < MIN_CEILING_HEIGHT:
+        issues.append(RoomIssue(code="ceiling_too_low", message=f"Ceiling height is below {MIN_CEILING_HEIGHT} mm.", element_id=None))
+
+    return issues
+
+
+def wall_descriptors(room: Room) -> list[WallDescriptor]:
+    lengths = [round(wall_length(room, w.id)) for w in room.walls]
+    longest = max(lengths, default=0)
+    door_walls = {d.wall_id for d in room.doors}
+    window_walls = {w.wall_id for w in room.windows}
+    return [
+        WallDescriptor(
+            wall_id=w.id,
+            length=length,
+            has_door=w.id in door_walls,
+            has_window=w.id in window_walls,
+            is_longest=length == longest,
+        )
+        for w, length in zip(room.walls, lengths)
+    ]
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/main.py final/backend/roombuilder/main.py
--- base-t1/backend/roombuilder/main.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/main.py	2026-11-22 20:18:47
@@ -0,0 +1,30 @@
+import os
+from pathlib import Path
+
+from fastapi import FastAPI
+
+from roombuilder.api import projects, providers, rooms, settings
+from roombuilder.storage import db
+
+VERSION = "0.1.0"
+
+
+def create_app(data_dir: Path | None = None) -> FastAPI:
+    if data_dir is None:
+        data_dir = Path(os.environ.get("ROOMBUILDER_DATA_DIR") or "~/RoomBuilder").expanduser()
+    data_dir = Path(data_dir)
+    (data_dir / "projects").mkdir(parents=True, exist_ok=True)
+    db.connect(data_dir).close()
+
+    app = FastAPI(title="Room Builder", version=VERSION)
+    app.state.data_dir = data_dir
+
+    @app.get("/api/health")
+    def health() -> dict:
+        return {"ok": True, "version": VERSION}
+
+    app.include_router(settings.router, prefix="/api")
+    app.include_router(providers.router, prefix="/api")
+    app.include_router(projects.router, prefix="/api")
+    app.include_router(rooms.router, prefix="/api")
+    return app
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/storage/db.py final/backend/roombuilder/storage/db.py
--- base-t1/backend/roombuilder/storage/db.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/storage/db.py	2026-11-22 20:07:46
@@ -0,0 +1,25 @@
+import sqlite3
+from pathlib import Path
+
+
+def connect(data_dir: Path) -> sqlite3.Connection:
+    conn = sqlite3.connect(Path(data_dir) / "catalog.db")
+    conn.execute(
+        "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)"
+    )
+    conn.commit()
+    return conn
+
+
+def get_setting(conn: sqlite3.Connection, key: str, default: str | None = None) -> str | None:
+    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
+    return row[0] if row else default
+
+
+def set_setting(conn: sqlite3.Connection, key: str, value: str) -> None:
+    conn.execute(
+        "INSERT INTO settings (key, value) VALUES (?, ?) "
+        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
+        (key, value),
+    )
+    conn.commit()
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/storage/projects.py final/backend/roombuilder/storage/projects.py
--- base-t1/backend/roombuilder/storage/projects.py	1969-12-31 19:00:00
+++ final/backend/roombuilder/storage/projects.py	2026-11-22 20:19:50
@@ -0,0 +1,95 @@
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
+        text = path.read_text(encoding="utf-8")
+    except FileNotFoundError:
+        raise
+    except UnicodeDecodeError as e:
+        raise ProjectLoadError(f"{unreadable} It is not valid JSON.") from e
+    except OSError as e:
+        raise ProjectLoadError(
+            f"This project file could not be read (I/O error: {type(e).__name__})."
+        ) from e
+    try:
+        data = json.loads(text)
+    except json.JSONDecodeError as e:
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/conftest.py final/backend/tests/conftest.py
--- base-t1/backend/tests/conftest.py	1969-12-31 19:00:00
+++ final/backend/tests/conftest.py	2026-11-22 20:11:15
@@ -0,0 +1,41 @@
+import pytest
+from fastapi.testclient import TestClient
+
+from roombuilder.main import create_app
+
+
+@pytest.fixture
+def client(tmp_path):
+    with TestClient(create_app(tmp_path)) as c:
+        yield c
+
+
+import keyring
+import keyring.backend
+
+
+class InMemoryKeyring(keyring.backend.KeyringBackend):
+    priority = 1
+
+    def __init__(self):
+        self.store: dict[tuple[str, str], str] = {}
+
+    def set_password(self, service, username, password):
+        self.store[(service, username)] = password
+
+    def get_password(self, service, username):
+        return self.store.get((service, username))
+
+    def delete_password(self, service, username):
+        if (service, username) not in self.store:
+            raise keyring.errors.PasswordDeleteError(username)
+        del self.store[(service, username)]
+
+
+@pytest.fixture(autouse=True)
+def memory_keyring():
+    previous = keyring.get_keyring()
+    backend = InMemoryKeyring()
+    keyring.set_keyring(backend)
+    yield backend
+    keyring.set_keyring(previous)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/test_derived.py final/backend/tests/test_derived.py
--- base-t1/backend/tests/test_derived.py	1969-12-31 19:00:00
+++ final/backend/tests/test_derived.py	2026-11-22 20:26:16
@@ -0,0 +1,144 @@
+import json
+import math
+from pathlib import Path
+
+import pytest
+from shapely import Point as ShPoint
+from shapely import Polygon
+
+from roombuilder.geometry.derived import (
+    WINDOW_KEEP_LOW_DEPTH_MM,
+    height_at,
+    keeplow_zones,
+    keepout_zones,
+)
+from roombuilder.geometry.room import CeilingSlope, Door, Room, Window
+
+FIXTURE = Path(__file__).resolve().parents[2] / "shared" / "fixtures" / "height_cases.json"
+CASES = json.loads(FIXTURE.read_text())
+
+
+def rect_room(**kw) -> Room:
+    corners = [(0, 0), (4000, 0), (4000, 3000), (0, 3000)]
+    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(corners)]
+    return Room(walls=walls, **kw)
+
+
+def area(zone) -> float:
+    return Polygon([(p.x, p.y) for p in zone.polygon]).area
+
+
+@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
+def test_height_cases_fixture(case):
+    room = Room.model_validate(case["room"])
+    assert height_at(room, case["x"], case["y"]) == pytest.approx(case["expected"], abs=0.5)
+
+
+def test_fixture_has_enough_cases():
+    assert len(CASES) >= 6
+
+
+def test_slope_45deg():
+    room = rect_room(slopes=[CeilingSlope(id="s", wall_id="w0", knee_height=1000, angle_deg=45)])
+    assert height_at(room, 1000, 500) == pytest.approx(1500, abs=0.5)
+
+
+def test_door_swing_quarter_circle():
+    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800)])
+    (zone,) = keepout_zones(room)
+    assert zone.kind == "door_swing" and zone.element_id == "d"
+    assert area(zone) == pytest.approx(math.pi * 800**2 / 4, rel=0.02)
+    room_poly = Polygon([(0, 0), (4000, 0), (4000, 3000), (0, 3000)]).buffer(1)
+    assert all(room_poly.covers(ShPoint(p.x, p.y)) for p in zone.polygon)
+
+
+def test_door_swing_hinge_end_is_mirrored():
+    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800, hinge="end")])
+    (zone,) = keepout_zones(room)
+    xs = [p.x for p in zone.polygon]
+    assert min(xs) == 500 and max(xs) == 1300
+
+
+def test_out_swing_no_keepout():
+    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800, swing="out")])
+    assert keepout_zones(room) == []
+
+
+def test_window_keeplow_rect():
+    room = rect_room(windows=[Window(id="win", wall_id="w0", offset=1000, width=1200, sill_height=900)])
+    (zone,) = keeplow_zones(room)
+    assert zone.kind == "window" and zone.element_id == "win"
+    assert zone.max_height == 900
+    assert WINDOW_KEEP_LOW_DEPTH_MM == 500
+    assert area(zone) == pytest.approx(1200 * 500)
+    assert min(p.y for p in zone.polygon) == 0 and max(p.y for p in zone.polygon) == 500
+
+
+def test_derived_endpoint_normalizes_orientation(client):
+    cw = [(0, 0), (0, 3000), (4000, 3000), (4000, 0)]
+    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(cw)]
+    # clockwise: wall w3 runs (4000,0)->(0,0)... window sits on the physical bottom edge
+    body = {"room": {"walls": walls, "windows": [
+        {"id": "win", "wall_id": "w3", "offset": 1000, "width": 1200}]}}
+    res = client.post("/api/rooms/derived", json=body)
+    assert res.status_code == 200
+    data = res.json()
+    assert data["keepout"] == []
+    ys = [p["y"] for p in data["keeplow"][0]["polygon"]]
+    assert min(ys) == 0 and max(ys) == 500
+
+
+L_CORNERS = [(0, 0), (4000, 0), (4000, 2000), (2000, 2000), (2000, 4000), (0, 4000)]
+
+
+def l_room(**kw) -> Room:
+    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(L_CORNERS)]
+    return Room(walls=walls, **kw)
+
+
+@pytest.mark.parametrize("hinge", ["start", "end"])
+def test_door_swing_is_ccw(hinge):
+    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800, hinge=hinge)])
+    (zone,) = keepout_zones(room)
+    assert Polygon([(p.x, p.y) for p in zone.polygon]).exterior.is_ccw
+
+
+def test_door_near_reflex_corner_is_clipped_to_room():
+    # w5 runs (0,4000)->(0,0); a 3000 mm door hinged at its start sweeps over
+    # the notch beyond the reflex corner (2000,2000), which is outside the room.
+    room = l_room(doors=[Door(id="d", wall_id="w5", offset=0, width=3000, hinge="start")])
+    (zone,) = keepout_zones(room)
+    poly = Polygon([(p.x, p.y) for p in zone.polygon])
+    room_poly = Polygon(L_CORNERS).buffer(1)
+    assert room_poly.covers(poly)
+    assert 0 < poly.area < 0.9 * math.pi * 3000**2 / 4
+
+
+def test_slope_behind_reflex_wall_line_ignored():
+    room = l_room(slopes=[CeilingSlope(id="s", wall_id="w2", knee_height=1000, angle_deg=45)])
+    assert height_at(room, 1000, 3500) == 2500
+
+
+def test_derived_missing_wall_references_give_200(client):
+    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(
+        [(0, 0), (4000, 0), (4000, 3000), (0, 3000)])]
+    body = {"room": {"walls": walls,
+        "doors": [{"id": "d", "wall_id": "nope", "offset": 0, "width": 800}],
+        "windows": [{"id": "win", "wall_id": "nope", "offset": 0, "width": 800}],
+        "slopes": [{"id": "s", "wall_id": "nope", "knee_height": 1000, "angle_deg": 45}]}}
+    res = client.post("/api/rooms/derived", json=body)
+    assert res.status_code == 200
+    assert res.json() == {"keepout": [], "keeplow": []}
+    room = Room.model_validate(body["room"])
+    assert height_at(room, 100, 100) == 2500
+
+
+def test_derived_zero_length_wall_gives_200(client):
+    corners = [(0, 0), (0, 0), (4000, 0), (4000, 3000), (0, 3000)]
+    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(corners)]
+    body = {"room": {"walls": walls,
+        "doors": [{"id": "d", "wall_id": "w0", "offset": 0, "width": 800}],
+        "windows": [{"id": "win", "wall_id": "w0", "offset": 0, "width": 800}]}}
+    res = client.post("/api/rooms/derived", json=body)
+    assert res.status_code == 200
+    assert res.json() == {"keepout": [], "keeplow": []}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/test_profiles.py final/backend/tests/test_profiles.py
--- base-t1/backend/tests/test_profiles.py	1969-12-31 19:00:00
+++ final/backend/tests/test_profiles.py	2026-11-22 20:11:15
@@ -0,0 +1,65 @@
+import keyring
+import pytest
+
+
+def create(client, **body):
+    body.setdefault("name", "Local")
+    body.setdefault("type", "ollama")
+    return client.post("/api/providers", json=body)
+
+
+def test_create_uses_default_base_url(client):
+    r = create(client)
+    assert r.status_code == 200
+    assert r.json()["profile"]["base_url"] == "http://localhost:11434"
+    assert r.json()["warning"] is None
+    assert client.get("/api/providers").json()[0]["name"] == "Local"
+
+
+def test_openai_compatible_requires_base_url(client):
+    assert create(client, type="openai_compatible").status_code == 422
+    r = create(client, type="openai_compatible", base_url="http://x:1/v1")
+    assert r.status_code == 200
+
+
+def test_api_key_stored_in_keyring_not_db(client, tmp_path, memory_keyring):
+    r = create(client, type="openai", api_key="sk-test")
+    assert r.json()["profile"]["has_api_key"] is True
+    assert "sk-test" not in r.text
+    assert "sk-test" not in client.get("/api/providers").text
+    assert "sk-test" not in (tmp_path / "catalog.db").read_bytes().decode("latin-1")
+    assert list(memory_keyring.store.values()) == ["sk-test"]
+
+
+def test_update_changes_fields_and_key(client):
+    pid = create(client, api_key="a")
+    pid = pid.json()["profile"]["id"]
+    r = client.put(f"/api/providers/{pid}", json={"name": "New", "api_key": "b"})
+    assert r.status_code == 200
+    assert r.json()["profile"]["name"] == "New"
+    assert r.json()["profile"]["has_api_key"] is True
+    assert client.put("/api/providers/nope", json={"name": "x"}).status_code == 404
+
+
+def test_delete_removes_key(client, memory_keyring):
+    pid = create(client, api_key="sk-test").json()["profile"]["id"]
+    assert client.delete(f"/api/providers/{pid}").status_code == 204
+    assert memory_keyring.store == {}
+    assert client.get("/api/providers").json() == []
+
+
+def test_unknown_id_404(client):
+    assert client.delete("/api/providers/nope").status_code == 404
+
+
+def test_keyring_failure_saves_profile_with_warning(client, monkeypatch):
+    def boom(*a, **k):
+        raise keyring.errors.KeyringError("no backend")
+
+    monkeypatch.setattr(keyring, "set_password", boom)
+    monkeypatch.setattr(keyring, "get_password", boom)
+    r = create(client, api_key="sk-test")
+    assert r.status_code == 200
+    assert r.json()["profile"]["has_api_key"] is False
+    assert "keyring" in r.json()["warning"]
+    assert "sk-test" not in r.text
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/test_projects.py final/backend/tests/test_projects.py
--- base-t1/backend/tests/test_projects.py	1969-12-31 19:00:00
+++ final/backend/tests/test_projects.py	2026-11-22 20:19:49
@@ -0,0 +1,91 @@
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
+
+
+def test_io_error_returns_409_distinct_from_invalid_json(client, tmp_path):
+    pid = "d" * 32
+    (tmp_path / "projects" / f"{pid}.json").mkdir()
+    r = client.get(f"/api/projects/{pid}")
+    assert r.status_code == 409
+    detail = r.json()["detail"]
+    assert "could not be read" in detail
+    assert "not valid JSON" not in detail
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/test_providers.py final/backend/tests/test_providers.py
--- base-t1/backend/tests/test_providers.py	1969-12-31 19:00:00
+++ final/backend/tests/test_providers.py	2026-11-22 20:13:20
@@ -0,0 +1,126 @@
+import httpx
+import pytest
+
+from roombuilder.ai.models import ModelInfo, ProviderProfile
+from roombuilder.ai.providers import ProviderError, make_provider
+
+
+def profile(type_: str, base_url: str = "http://host") -> ProviderProfile:
+    return ProviderProfile(id="p1", name="n", type=type_, base_url=base_url, has_api_key=True)
+
+
+def client_for(handler) -> httpx.Client:
+    return httpx.Client(transport=httpx.MockTransport(handler))
+
+
+def test_openai_compat_lists_models():
+    seen = {}
+
+    def handler(request: httpx.Request) -> httpx.Response:
+        seen["auth"] = request.headers.get("authorization")
+        seen["url"] = str(request.url)
+        return httpx.Response(200, json={"data": [{"id": "gpt-x"}]})
+
+    p = make_provider(profile("openai"), "sk-1", client_for(handler))
+    assert p.list_models() == [ModelInfo(id="gpt-x", vision=None)]
+    assert seen == {"auth": "Bearer sk-1", "url": "http://host/models"}
+
+
+def test_anthropic_headers_and_models():
+    seen = {}
+
+    def handler(request: httpx.Request) -> httpx.Response:
+        seen["key"] = request.headers.get("x-api-key")
+        seen["ver"] = request.headers.get("anthropic-version")
+        seen["url"] = str(request.url)
+        return httpx.Response(200, json={"data": [{"id": "claude-x"}]})
+
+    p = make_provider(profile("anthropic"), "k", client_for(handler))
+    assert p.list_models() == [ModelInfo(id="claude-x", vision=True)]
+    assert seen == {"key": "k", "ver": "2023-06-01", "url": "http://host/v1/models"}
+
+
+def ollama_handler(show_bodies: dict):
+    def handler(request: httpx.Request) -> httpx.Response:
+        if request.url.path == "/api/tags":
+            return httpx.Response(200, json={"models": [{"name": n} for n in show_bodies]})
+        import json
+
+        name = json.loads(request.content)["model"]
+        return httpx.Response(200, json=show_bodies[name])
+
+    return handler
+
+
+def test_ollama_tags_and_vision():
+    h = ollama_handler(
+        {"llava": {"capabilities": ["completion", "vision"]}, "llama3": {"capabilities": ["completion"]}}
+    )
+    models = make_provider(profile("ollama"), None, client_for(h)).list_models()
+    assert models == [ModelInfo(id="llava", vision=True), ModelInfo(id="llama3", vision=False)]
+
+
+def test_ollama_show_without_capabilities_is_unknown():
+    h = ollama_handler({"old": {"details": {}}})
+    models = make_provider(profile("ollama"), None, client_for(h)).list_models()
+    assert models == [ModelInfo(id="old", vision=None)]
+
+
+def error_of(handler) -> str:
+    with pytest.raises(ProviderError) as exc:
+        make_provider(profile("openai", "http://host"), "secret-key", client_for(handler)).list_models()
+    return str(exc.value)
+
+
+def test_connect_error_readable():
+    def handler(request):
+        raise httpx.ConnectError("boom")
+
+    assert error_of(handler) == "Can't reach http://host. Is the server running and reachable on your network?"
+
+
+def test_timeout_readable():
+    def handler(request):
+        raise httpx.ReadTimeout("slow")
+
+    assert error_of(handler) == "http://host didn't respond within 10 s."
+
+
+def test_401_readable():
+    msg = error_of(lambda request: httpx.Response(401, text="nope"))
+    assert msg == "The server rejected the API key (HTTP 401)."
+    assert "secret-key" not in msg
+
+
+def test_other_http_error_truncates_body():
+    assert error_of(lambda request: httpx.Response(500, text="x" * 300)) == "HTTP 500: " + "x" * 200
+
+
+def test_unexpected_shape_readable():
+    assert error_of(lambda request: httpx.Response(200, json={"nope": 1})) == "Unexpected response from server."
+    assert error_of(lambda request: httpx.Response(200, text="not json")) == "Unexpected response from server."
+
+
+def test_endpoint_returns_200_with_error(client):
+    def handler(request):
+        raise httpx.ConnectError("boom")
+
+    client.app.state.http_transport = httpx.MockTransport(handler)
+    created = client.post(
+        "/api/providers", json={"name": "a", "type": "openai", "api_key": "sk-secret"}
+    ).json()["profile"]
+    r = client.post(f"/api/providers/{created['id']}/test")
+    assert r.status_code == 200
+    body = r.json()
+    assert body["ok"] is False and body["error"]
+    assert "sk-secret" not in r.text
+
+
+def test_endpoint_success_and_unknown_id(client):
+    client.app.state.http_transport = httpx.MockTransport(
+        lambda request: httpx.Response(200, json={"data": [{"id": "m"}]})
+    )
+    created = client.post("/api/providers", json={"name": "a", "type": "openai"}).json()["profile"]
+    r = client.post(f"/api/providers/{created['id']}/test")
+    assert r.json() == {"ok": True, "models": [{"id": "m", "vision": None}], "error": None}
+    assert client.post("/api/providers/nope/test").status_code == 404
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/test_reconcile.py final/backend/tests/test_reconcile.py
--- base-t1/backend/tests/test_reconcile.py	1969-12-31 19:00:00
+++ final/backend/tests/test_reconcile.py	2026-11-22 20:30:02
@@ -0,0 +1,209 @@
+import math
+
+import numpy as np
+import pytest
+
+from roombuilder.geometry.reconcile import reconcile
+from roombuilder.geometry.room import Diagonal, Room
+from roombuilder.geometry.validate import wall_length
+
+RECT = [(0, 0), (4000, 0), (4000, 3000), (0, 3000)]
+
+
+def make_room(corners, **kw) -> Room:
+    walls = [{"id": f"w{i + 1}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(corners)]
+    return Room(walls=walls, **kw)
+
+
+def corners(room: Room) -> list[tuple[int, int]]:
+    return [(w.start.x, w.start.y) for w in room.walls]
+
+
+def direction(room: Room, i: int) -> tuple[float, float]:
+    a = room.walls[i].start
+    b = room.walls[(i + 1) % len(room.walls)].start
+    length = math.dist((a.x, a.y), (b.x, b.y))
+    return ((b.x - a.x) / length, (b.y - a.y) / length)
+
+
+def rigid_align(src, dst):
+    """Rotate and translate src onto dst (Kabsch, no scaling)."""
+    p, q = np.asarray(src, float), np.asarray(dst, float)
+    pc, qc = p - p.mean(axis=0), q - q.mean(axis=0)
+    u, _, vt = np.linalg.svd(pc.T @ qc)
+    d = np.sign(np.linalg.det(u @ vt))
+    rot = u @ np.diag([1.0, d]) @ vt
+    return pc @ rot + q.mean(axis=0)
+
+
+def residual(result, ref_id):
+    (r,) = [r for r in result.residuals if r.ref_id == ref_id]
+    return r
+
+
+def test_rectangle_closes_no_gap():
+    room = make_room(RECT, wall_measurements={"w1": 4000, "w2": 3000, "w3": 4000, "w4": 3000})
+    result = reconcile(room)
+    assert result.gap_mm == 0
+    assert corners(result.room) == RECT
+    assert all(r.delta == 0 for r in result.residuals)
+
+
+def test_gap_reported_on_closure_wall():
+    room = make_room(
+        RECT,
+        wall_measurements={"w1": 4000, "w2": 3000, "w3": 4000, "w4": 3032},
+        closure_wall_id="w4",
+    )
+    result = reconcile(room)
+    assert result.gap_mm == pytest.approx(32, abs=0.5)
+    assert corners(result.room) == RECT
+    w4 = residual(result, "w4")
+    assert w4.kind == "wall" and w4.measured == 3032
+    assert w4.actual == pytest.approx(3000)
+    assert w4.delta == pytest.approx(-32, abs=0.5)
+
+
+def test_choose_different_closure_wall():
+    room = make_room(
+        RECT,
+        wall_measurements={"w1": 4000, "w2": 3000, "w3": 4000, "w4": 3032},
+        closure_wall_id="w2",
+    )
+    result = reconcile(room)
+    out = result.room
+    assert corners(out) == [(0, -32), (4000, -32), (4000, 3000), (0, 3000)]
+    assert wall_length(out, "w2") == pytest.approx(3032, abs=0.5)
+    for i, wid, length in [(0, "w1", 4000), (2, "w3", 4000), (3, "w4", 3032)]:
+        assert wall_length(out, wid) == pytest.approx(length, abs=0.5)
+        assert direction(out, i) == pytest.approx(direction(room, i))
+    xs = [x for x, _ in corners(out)]
+    assert max(xs) - min(xs) == 4000
+    assert result.gap_mm == pytest.approx(32, abs=0.5)
+    assert residual(result, "w2").delta == pytest.approx(32, abs=0.5)
+
+
+def test_no_measurements_reproduces_sketch():
+    skewed = [(0, 0), (4000, 0), (4300, 3000), (0, 2800)]
+    room = make_room(skewed, closure_wall_id="w2")
+    result = reconcile(room)
+    assert result.room == room
+    assert result.gap_mm == 0
+    assert result.residuals == []
+
+
+def test_other_room_fields_untouched():
+    room = make_room(
+        RECT,
+        wall_measurements={"w4": 3032},
+        doors=[{"id": "d", "wall_id": "w1", "offset": 500, "width": 800}],
+        slopes=[{"id": "s", "wall_id": "w2", "knee_height": 1000, "angle_deg": 45}],
+        ceiling_height=2400,
+    )
+    out = reconcile(room).room
+    assert out.model_dump(exclude={"walls"}) == room.model_dump(exclude={"walls"})
+
+
+def test_diagonal_fixes_skewed_quad():
+    true = [(0, 0), (4000, 0), (4300, 3000), (0, 2800)]
+    measured = {f"w{i + 1}": round(math.dist(true[i], true[(i + 1) % 4])) for i in range(4)}
+    diagonal = Diagonal(id="d1", a="w1", b="w3", length=round(math.dist(true[0], true[2])))
+    room = make_room(RECT, wall_measurements=measured, diagonals=[diagonal])
+    result = reconcile(room)
+    aligned = rigid_align(corners(result.room), true)
+    assert np.linalg.norm(aligned - np.asarray(true, float), axis=1).max() < 5
+    assert residual(result, "d1").kind == "diagonal"
+    assert result.gap_mm < 2
+
+
+@pytest.mark.parametrize("diagonals", [[], [Diagonal(id="d1", a="w1", b="w2", length=1000)]], ids=["traverse", "least_squares"])
+def test_inconsistent_measurements_report_residuals(diagonals):
+    room = make_room(
+        [(0, 0), (1000, 0), (500, 800)],
+        wall_measurements={"w1": 1000, "w2": 1000, "w3": 3000},
+        diagonals=diagonals,
+    )
+    result = reconcile(room)
+    assert result.gap_mm > 0
+    assert any(abs(r.delta) > 1 for r in result.residuals)
+
+
+def test_reconcile_endpoint_normalizes(client):
+    cw = make_room(
+        [(0, 0), (0, 3000), (4000, 3000), (4000, 0)],
+        wall_measurements={"w1": 3032},
+        closure_wall_id="w1",
+    )
+    r = client.post("/api/rooms/reconcile", json={"room": cw.model_dump()})
+    assert r.status_code == 200
+    body = r.json()
+    assert body["gap_mm"] == pytest.approx(32, abs=0.5)
+    out = Room.model_validate(body["room"])
+    xs, ys = zip(*corners(out))
+    area2 = sum(xs[i] * ys[(i + 1) % 4] - xs[(i + 1) % 4] * ys[i] for i in range(4))
+    assert area2 > 0
+    assert [res["ref_id"] for res in body["residuals"]] == [out.closure_wall_id]
+
+
+# Fix round 1: reconcile is a pure function of the sketch.
+
+PENTAGON = [(0, 0), (4000, 0), (4100, 2900), (1000, 3400), (-300, 1750)]
+PENTAGON_MEASURED = {"w1": 3950, "w2": 2903, "w3": 3150, "w4": 2251, "w5": 1803}
+PENTAGON_DIAGONAL = Diagonal(id="d1", a="w1", b="w3", length=5000)
+
+
+def pentagon(**kw) -> Room:
+    return make_room(PENTAGON, wall_measurements=PENTAGON_MEASURED, **kw)
+
+
+@pytest.mark.parametrize("diagonals", [[], [PENTAGON_DIAGONAL]], ids=["traverse", "least_squares"])
+def test_does_not_mutate_input(diagonals):
+    room = pentagon(diagonals=diagonals, closure_wall_id="w3")
+    before = room.model_copy(deep=True)
+    reconcile(room)
+    assert room == before
+
+
+@pytest.mark.parametrize("diagonals", [[], [PENTAGON_DIAGONAL]], ids=["traverse", "least_squares"])
+def test_deterministic(diagonals):
+    room = pentagon(diagonals=diagonals)
+    first = reconcile(room)
+    assert all(reconcile(room) == first for _ in range(3))
+    assert reconcile(room.model_copy(deep=True)) == first
+
+
+def test_closure_choice_independent_of_previous_choice():
+    sketch = pentagon()
+    w2_first = reconcile(sketch.model_copy(update={"closure_wall_id": "w2"}))
+    w5 = reconcile(sketch.model_copy(update={"closure_wall_id": "w5"}))
+    w2_again = reconcile(sketch.model_copy(update={"closure_wall_id": "w2"}))
+    assert w2_again == w2_first
+    assert w5.gap_mm == pytest.approx(w2_first.gap_mm, abs=1e-6)
+    for result, closure in [(w2_first, "w2"), (w5, "w5")]:
+        for wid, measured in PENTAGON_MEASURED.items():
+            if wid != closure:
+                assert wall_length(result.room, wid) == pytest.approx(measured, abs=1)
+        assert abs(residual(result, closure).delta) > 1
+
+
+def test_no_warning_on_normal_fit(caplog):
+    with caplog.at_level("WARNING", logger="roombuilder.geometry.reconcile"):
+        reconcile(pentagon(diagonals=[PENTAGON_DIAGONAL]))
+        reconcile(make_room([(0, 0), (1000, 0), (500, 800)], wall_measurements={"w3": 3000}, diagonals=[Diagonal(id="d", a="w1", b="w2", length=1000)]))
+    assert caplog.records == []
+
+
+def test_failed_fit_logs_warning(monkeypatch, caplog):
+    from scipy.optimize import OptimizeResult
+
+    import roombuilder.geometry.reconcile as mod
+
+    def failing(fun, x0, **kw):
+        return OptimizeResult(x=x0, success=False, status=0, message="max evaluations")
+
+    monkeypatch.setattr(mod, "least_squares", failing)
+    with caplog.at_level("WARNING", logger="roombuilder.geometry.reconcile"):
+        result = reconcile(pentagon(diagonals=[PENTAGON_DIAGONAL]))
+    assert corners(result.room) == PENTAGON
+    assert [r.levelname for r in caplog.records] == ["WARNING"]
+    assert "max evaluations" in caplog.records[0].getMessage()
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/test_room_models.py final/backend/tests/test_room_models.py
--- base-t1/backend/tests/test_room_models.py	1969-12-31 19:00:00
+++ final/backend/tests/test_room_models.py	2026-11-22 20:16:02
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/test_settings_api.py final/backend/tests/test_settings_api.py
--- base-t1/backend/tests/test_settings_api.py	1969-12-31 19:00:00
+++ final/backend/tests/test_settings_api.py	2026-11-22 20:06:55
@@ -0,0 +1,21 @@
+def test_health(client):
+    assert client.get("/api/health").json() == {"ok": True, "version": "0.1.0"}
+
+
+def test_settings_default_units(client):
+    assert client.get("/api/settings").json()["units"] == "cm"
+
+
+def test_settings_roundtrip(client):
+    r = client.put("/api/settings", json={"units": "in"})
+    assert r.status_code == 200
+    assert client.get("/api/settings").json()["units"] == "in"
+
+
+def test_settings_invalid_units(client):
+    assert client.put("/api/settings", json={"units": "furlong"}).status_code == 422
+
+
+def test_data_dir_created(client, tmp_path):
+    assert (tmp_path / "projects").is_dir()
+    assert (tmp_path / "catalog.db").exists()
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/test_validate.py final/backend/tests/test_validate.py
--- base-t1/backend/tests/test_validate.py	1969-12-31 19:00:00
+++ final/backend/tests/test_validate.py	2026-11-22 20:29:45
@@ -0,0 +1,253 @@
+import math
+
+from roombuilder.geometry.room import (
+    Beam,
+    CeilingSlope,
+    Diagonal,
+    Door,
+    Point,
+    Room,
+    Wall,
+    Window,
+)
+from roombuilder.geometry.validate import (
+    normalize_orientation,
+    validate_room,
+    wall_descriptors,
+    wall_length,
+)
+
+
+def _room(corners, **kwargs) -> Room:
+    walls = [Wall(id=f"w{i + 1}", start=Point(x=x, y=y)) for i, (x, y) in enumerate(corners)]
+    return Room(walls=walls, **kwargs)
+
+
+def _rect(**kwargs) -> Room:
+    # CCW 4000 x 3000: w1 bottom (y=0), w2 right, w3 top, w4 left.
+    return _room([(0, 0), (4000, 0), (4000, 3000), (0, 3000)], **kwargs)
+
+
+def _cw_rect(**kwargs) -> Room:
+    # Clockwise 4000 x 3000 lying below y=0: w1 runs (0,0)->(4000,0), w2 right side,
+    # w3 bottom (y=-3000), w4 left side.
+    return _room([(0, 0), (4000, 0), (4000, -3000), (0, -3000)], **kwargs)
+
+
+def _codes(room):
+    return [i.code for i in validate_room(room)]
+
+
+def _segment(room, wall_id):
+    ids = [w.id for w in room.walls]
+    i = ids.index(wall_id)
+    a = room.walls[i].start
+    b = room.walls[(i + 1) % len(room.walls)].start
+    return (a.x, a.y), (b.x, b.y)
+
+
+def _wall_on(room, p, q):
+    """Id of the wall whose segment joins points p and q (either direction)."""
+    for w in room.walls:
+        if set(_segment(room, w.id)) == {p, q}:
+            return w.id
+    raise AssertionError(f"no wall between {p} and {q}")
+
+
+def _signed_area(room):
+    pts = [(w.start.x, w.start.y) for w in room.walls]
+    return sum(
+        x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1])
+    ) / 2
+
+
+def test_valid_rectangle_no_issues():
+    room = _rect(
+        doors=[Door(id="d1", wall_id="w1", offset=500, width=900)],
+        windows=[Window(id="n1", wall_id="w2", offset=1000, width=1200)],
+    )
+    assert validate_room(room) == []
+
+
+def test_bowtie_self_intersection():
+    room = _room([(0, 0), (4000, 3000), (4000, 0), (0, 3000)])
+    assert "self_intersection" in _codes(room)
+
+
+def test_door_past_wall_end():
+    room = _rect(doors=[Door(id="d1", wall_id="w1", offset=3500, width=900)])
+    issues = validate_room(room)
+    assert [(i.code, i.element_id) for i in issues] == [("opening_out_of_wall", "d1")]
+
+
+def test_overlapping_window_and_door():
+    room = _rect(
+        doors=[Door(id="d1", wall_id="w1", offset=500, width=900)],
+        windows=[Window(id="n1", wall_id="w1", offset=1200, width=1000)],
+    )
+    assert _codes(room) == ["openings_overlap"]
+
+
+def test_touching_openings_do_not_overlap():
+    room = _rect(
+        doors=[Door(id="d1", wall_id="w1", offset=500, width=900)],
+        windows=[Window(id="n1", wall_id="w1", offset=1400, width=1000)],
+    )
+    assert validate_room(room) == []
+
+
+def test_orphan_opening():
+    room = _rect(windows=[Window(id="n1", wall_id="nope", offset=0, width=500)])
+    issues = validate_room(room)
+    assert [(i.code, i.element_id) for i in issues] == [("opening_wall_missing", "n1")]
+
+
+def test_other_issue_codes():
+    assert _codes(_room([(0, 0), (4000, 0)])) == ["too_few_walls"]
+    assert "zero_length_wall" in _codes(_room([(0, 0), (4000, 0), (4005, 0), (4000, 3000)]))
+    assert _codes(
+        _rect(slopes=[CeilingSlope(id="s1", wall_id="nope", knee_height=1000, angle_deg=45)])
+    ) == ["slope_wall_missing"]
+    inside = Beam(id="b1", start=Point(x=0, y=1500), end=Point(x=4000, y=1500), width=200, drop=200)
+    outside = Beam(id="b2", start=Point(x=0, y=1500), end=Point(x=5000, y=1500), width=200, drop=200)
+    assert _codes(_rect(beams=[inside])) == []
+    assert [(i.code, i.element_id) for i in validate_room(_rect(beams=[outside]))] == [
+        ("beam_outside_room", "b2")
+    ]
+    assert _codes(_rect(ceiling_height=1499)) == ["ceiling_too_low"]
+    assert _codes(_rect(ceiling_height=1500)) == []
+
+
+def test_wall_length():
+    room = _room([(0, 0), (3000, 0), (3000, 4000)])
+    assert wall_length(room, "w1") == 3000
+    assert wall_length(room, "w3") == 5000
+
+
+def test_descriptors_longest_and_flags():
+    room = _room(
+        [(0, 0), (5000, 0), (5000, 3000), (0, 3000)],
+        doors=[Door(id="d1", wall_id="w2", offset=500, width=900)],
+        windows=[Window(id="n1", wall_id="w3", offset=1000, width=1200)],
+    )
+    descs = {d.wall_id: d for d in wall_descriptors(room)}
+    assert [d.wall_id for d in wall_descriptors(room)] == ["w1", "w2", "w3", "w4"]
+    assert descs["w1"].length == 5000 and descs["w2"].length == 3000
+    assert [descs[w].is_longest for w in ("w1", "w2", "w3", "w4")] == [True, False, True, False]
+    assert (descs["w2"].has_door, descs["w2"].has_window) == (True, False)
+    assert (descs["w3"].has_door, descs["w3"].has_window) == (False, True)
+    assert (descs["w1"].has_door, descs["w1"].has_window) == (False, False)
+
+
+def test_normalize_cw_preserves_openings():
+    room = _cw_rect(
+        doors=[Door(id="d1", wall_id="w1", offset=500, width=900, hinge="start")],
+        wall_measurements={"w1": 4001, "w2": 3002, "w3": 4003, "w4": 3004},
+    )
+    assert _signed_area(room) < 0
+    # Before: physical door x-range [500, 1400], hinge at x=500.
+    out = normalize_orientation(room)
+    assert _signed_area(out) > 0
+
+    bottom = _wall_on(out, (0, 0), (4000, 0))
+    (sx, _), (ex, _) = _segment(out, bottom)
+    door = out.doors[0]
+    assert door.wall_id == bottom
+    direction = 1 if ex > sx else -1
+    x_a = sx + direction * door.offset
+    x_b = sx + direction * (door.offset + door.width)
+    assert sorted([x_a, x_b]) == [500, 1400]
+    hinge_x = x_a if door.hinge == "start" else x_b
+    assert door.hinge == "end"
+    assert hinge_x == 500
+    assert out.wall_measurements[bottom] == 4001
+
+
+def test_normalize_cw_moves_all_wall_attachments():
+    room = _cw_rect(
+        windows=[Window(id="n1", wall_id="w2", offset=200, width=1000)],
+        slopes=[CeilingSlope(id="s1", wall_id="w3", knee_height=1000, angle_deg=45)],
+        wall_measurements={"w1": 4001, "w2": 3002, "w3": 4003, "w4": 3004},
+        diagonals=[Diagonal(id="g1", a="w1", b="w3", length=5000)],
+        closure_wall_id="w4",
+    )
+    out = normalize_orientation(room)
+    right = _wall_on(out, (4000, 0), (4000, -3000))
+    bottom = _wall_on(out, (4000, -3000), (0, -3000))
+    left = _wall_on(out, (0, -3000), (0, 0))
+    top = _wall_on(out, (0, 0), (4000, 0))
+
+    # Window keeps its physical y-range: originally (4000,0)->(4000,-3000), offset 200.
+    win = out.windows[0]
+    assert win.wall_id == right
+    assert win.offset == 3000 - 200 - 1000
+    # Slope, measurements and closure wall follow their physical segment.
+    assert out.slopes[0].wall_id == bottom
+    assert out.wall_measurements == {top: 4001, right: 3002, bottom: 4003, left: 3004}
+    assert out.closure_wall_id == left
+    # Every wall id keeps its start corner, so diagonals (corner refs) are untouched.
+    starts_before = {w.id: (w.start.x, w.start.y) for w in room.walls}
+    starts_after = {w.id: (w.start.x, w.start.y) for w in out.walls}
+    assert starts_after == starts_before
+    assert out.diagonals == room.diagonals
+    g = out.diagonals[0]
+    assert math.dist(starts_after[g.a], starts_after[g.b]) == g.length
+    # Lengths per physical segment are unchanged.
+    assert wall_length(out, top) == 4000 and wall_length(out, right) == 3000
+
+
+def test_normalize_cw_thickness_follows_physical_segment():
+    room = _cw_rect()
+    for w, t in zip(room.walls, (300, 150, 200, 250)):
+        w.thickness = t
+    out = normalize_orientation(room)
+    thickness = {w.id: w.thickness for w in out.walls}
+    assert thickness[_wall_on(out, (0, 0), (4000, 0))] == 300
+    assert thickness[_wall_on(out, (4000, 0), (4000, -3000))] == 150
+    assert thickness[_wall_on(out, (4000, -3000), (0, -3000))] == 200
+    assert thickness[_wall_on(out, (0, -3000), (0, 0))] == 250
+
+
+def test_normalize_ccw_unchanged():
+    room = _rect(doors=[Door(id="d1", wall_id="w1", offset=500, width=900)])
+    assert normalize_orientation(room) == room
+
+
+def test_validate_endpoint_normalizes(client):
+    room = _cw_rect(doors=[Door(id="d1", wall_id="w1", offset=3500, width=900)])
+    r = client.post("/api/rooms/validate", json={"room": room.model_dump()})
+    assert r.status_code == 200
+    body = r.json()
+    assert _signed_area(Room.model_validate(body["room"])) > 0
+    assert [(i["code"], i["element_id"]) for i in body["issues"]] == [
+        ("opening_out_of_wall", "d1")
+    ]
+    assert len(body["walls"]) == 4
+    assert set(body["walls"][0]) == {"wall_id", "length", "has_door", "has_window", "is_longest"}
+
+
+def test_unknown_closure_wall():
+    issues = validate_room(_rect(closure_wall_id="gone"))
+    assert [(i.code, i.element_id) for i in issues] == [("unknown_closure_wall", None)]
+    assert "gone" in issues[0].message
+    assert _codes(_rect(closure_wall_id="w2")) == []
+
+
+def test_diagonal_corner_missing():
+    room = _rect(diagonals=[
+        Diagonal(id="ok", a="w1", b="w3", length=5000),
+        Diagonal(id="bad_a", a="gone", b="w3", length=5000),
+        Diagonal(id="bad_b", a="w1", b="gone", length=5000),
+    ])
+    issues = validate_room(room)
+    assert [(i.code, i.element_id) for i in issues] == [
+        ("diagonal_corner_missing", "bad_a"),
+        ("diagonal_corner_missing", "bad_b"),
+    ]
+    assert all("gone" in i.message for i in issues)
+
+
+def test_measurement_wall_missing():
+    issues = validate_room(_rect(wall_measurements={"w1": 4000, "gone": 1200}))
+    assert [(i.code, i.element_id) for i in issues] == [("measurement_wall_missing", "gone")]
+    assert "gone" in issues[0].message
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/.gitignore final/frontend/.gitignore
--- base-t1/frontend/.gitignore	1969-12-31 19:00:00
+++ final/frontend/.gitignore	2026-11-22 20:09:36
@@ -0,0 +1,24 @@
+# Logs
+logs
+*.log
+npm-debug.log*
+yarn-debug.log*
+yarn-error.log*
+pnpm-debug.log*
+lerna-debug.log*
+
+node_modules
+dist
+dist-ssr
+*.local
+
+# Editor directories and files
+.vscode/*
+!.vscode/extensions.json
+.idea
+.DS_Store
+*.suo
+*.ntvs*
+*.njsproj
+*.sln
+*.sw?
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/.oxlintrc.json final/frontend/.oxlintrc.json
--- base-t1/frontend/.oxlintrc.json	1969-12-31 19:00:00
+++ final/frontend/.oxlintrc.json	2026-11-22 20:09:36
@@ -0,0 +1,8 @@
+{
+  "$schema": "./node_modules/oxlint/configuration_schema.json",
+  "plugins": ["react", "typescript", "oxc"],
+  "rules": {
+    "react/rules-of-hooks": "error",
+    "react/only-export-components": ["warn", { "allowConstantExport": true }]
+  }
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/e2e/global-teardown.ts final/frontend/e2e/global-teardown.ts
--- base-t1/frontend/e2e/global-teardown.ts	1969-12-31 19:00:00
+++ final/frontend/e2e/global-teardown.ts	2026-11-22 22:22:41
@@ -0,0 +1,6 @@
+import fs from 'node:fs'
+
+export default function globalTeardown() {
+  const dir = process.env.ROOMBUILDER_E2E_DATA_DIR
+  if (dir) fs.rmSync(dir, { recursive: true, force: true })
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/e2e/room.spec.ts final/frontend/e2e/room.spec.ts
--- base-t1/frontend/e2e/room.spec.ts	1969-12-31 19:00:00
+++ final/frontend/e2e/room.spec.ts	2026-11-22 22:22:41
@@ -0,0 +1,54 @@
+import { expect, test } from '@playwright/test'
+
+test('draw room, measure, absorb gap, add door, save, reopen', async ({ page }) => {
+  page.on('dialog', (d) => (d.type() === 'prompt' ? d.accept('E2E') : d.accept()))
+  await page.goto('/')
+  await page.getByRole('button', { name: 'New project' }).click()
+  await expect(page.getByText('E2E').first()).toBeVisible()
+
+  await page.getByRole('button', { name: 'Rectangle room' }).click()
+  await page.getByLabel('Width', { exact: true }).fill('400')
+  await page.getByLabel('Length', { exact: true }).fill('300')
+  await page.getByRole('button', { name: 'Create' }).click()
+
+  const measure = async (n: number, cm: string) => {
+    await page.getByTestId(`wall-${n}`).click()
+    await expect(page.getByRole('heading', { name: `Wall ${n}`, exact: true })).toBeVisible()
+    const f = page.getByLabel('Length (tape measure)')
+    await f.fill(cm)
+    await f.press('Enter')
+    await expect(page.getByTestId(`wall-label-${n}`)).toContainText('M')
+  }
+  await measure(1, '400')
+  await measure(2, '300')
+  await measure(3, '400')
+  await measure(4, '303.2')
+
+  const banner = page.getByRole('status').filter({ hasText: /walls don't meet|absorbs/ })
+  await expect(banner).toContainText('3.2 cm')
+  await expect(banner).toContainText("The walls don't meet")
+
+  await page.getByTestId('wall-2').click()
+  await page.getByRole('button', { name: 'Use this wall to absorb the gap' }).click()
+  await expect(banner).toContainText('Wall 2 absorbs the 3.2 cm gap')
+
+  await page.getByTestId('wall-1').click()
+  await page.getByRole('button', { name: 'Add door' }).click()
+  await expect(page.locator('[data-testid^="door-"]')).toHaveCount(1)
+
+  // wait for autosave to land on the server
+  const id = new URL(page.url()).pathname.split('/').pop()
+  await expect
+    .poll(async () => {
+      const r = await page.request.get(`/api/projects/${id}`)
+      return (await r.json()).room?.doors?.length
+    })
+    .toBe(1)
+
+  await page.reload()
+  await expect(page.getByTestId('wall-label-1')).toContainText('400.0 cm')
+  await expect(page.getByTestId('wall-label-1')).toContainText('M')
+  await expect(page.locator('[data-testid^="door-"]')).toHaveCount(1)
+  await expect(page.getByRole('status').filter({ hasText: 'Wall 2 absorbs the 3.2 cm gap' })).toBeVisible()
+  await expect(page.locator('canvas').first()).toBeVisible()
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/index.html final/frontend/index.html
--- base-t1/frontend/index.html	1969-12-31 19:00:00
+++ final/frontend/index.html	2026-11-22 20:12:18
@@ -0,0 +1,12 @@
+<!doctype html>
+<html lang="en">
+  <head>
+    <meta charset="UTF-8" />
+    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
+    <title>Room Builder</title>
+  </head>
+  <body>
+    <div id="root"></div>
+    <script type="module" src="/src/main.tsx"></script>
+  </body>
+</html>
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/package.json final/frontend/package.json
--- base-t1/frontend/package.json	1969-12-31 19:00:00
+++ final/frontend/package.json	2026-11-22 20:14:15
@@ -0,0 +1,38 @@
+{
+  "name": "frontend",
+  "private": true,
+  "version": "0.0.0",
+  "type": "module",
+  "scripts": {
+    "dev": "vite",
+    "build": "tsc -b && vite build",
+    "lint": "oxlint",
+    "preview": "vite preview",
+    "test": "vitest run"
+  },
+  "dependencies": {
+    "@react-three/drei": "^10.7.9",
+    "@react-three/fiber": "^9.8.2",
+    "react": "^19.3.1",
+    "react-dom": "^19.3.1",
+    "react-router-dom": "^7.18.6",
+    "three": "^0.187.0",
+    "zustand": "^5.1.0"
+  },
+  "devDependencies": {
+    "@playwright/test": "^1.65.1",
+    "@testing-library/dom": "^10.4.2",
+    "@testing-library/react": "^16.3.3",
+    "@testing-library/user-event": "^14.6.13",
+    "@types/node": "^24.19.2",
+    "@types/react": "^19.3.0",
+    "@types/react-dom": "^19.3.0",
+    "@types/three": "^0.187.0",
+    "@vitejs/plugin-react": "^6.1.2",
+    "jsdom": "^31.0.1",
+    "oxlint": "^1.90.0",
+    "typescript": "~7.0.2",
+    "vite": "^8.3.6",
+    "vitest": "^5.1.1"
+  }
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/playwright.config.ts final/frontend/playwright.config.ts
--- base-t1/frontend/playwright.config.ts	1969-12-31 19:00:00
+++ final/frontend/playwright.config.ts	2026-11-22 22:22:41
@@ -0,0 +1,23 @@
+import fs from 'node:fs'
+import os from 'node:os'
+import path from 'node:path'
+import { defineConfig } from '@playwright/test'
+
+// Config is loaded more than once (main + workers); create the temp dir only the first time.
+const dataDir = (process.env.ROOMBUILDER_E2E_DATA_DIR ??= fs.mkdtempSync(path.join(os.tmpdir(), 'roombuilder-e2e-')))
+const python = process.platform === 'win32' ? '..\\venv\\Scripts\\python' : '../venv/bin/python'
+
+export default defineConfig({
+  testDir: './e2e',
+  timeout: 60_000,
+  workers: 1,
+  globalTeardown: './e2e/global-teardown.ts',
+  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
+  webServer: {
+    command: `${python} ../scripts/dev.py`,
+    url: 'http://localhost:5173',
+    reuseExistingServer: false,
+    timeout: 60_000,
+    env: { ...(process.env as Record<string, string>), ROOMBUILDER_DATA_DIR: dataDir },
+  },
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/App.css final/frontend/src/App.css
--- base-t1/frontend/src/App.css	1969-12-31 19:00:00
+++ final/frontend/src/App.css	2026-11-22 22:15:04
@@ -0,0 +1,48 @@
+.app-header {
+  display: flex;
+  align-items: center;
+  gap: 1.5rem;
+  padding: 0.75rem 1rem;
+  border-bottom: 1px solid #8884;
+}
+.app-header nav {
+  display: flex;
+  gap: 1rem;
+  flex: 1;
+}
+.health-dot {
+  width: 12px;
+  height: 12px;
+  border-radius: 50%;
+  display: inline-block;
+}
+main {
+  padding: 1rem;
+}
+.settings-page section { margin-bottom: 2rem; }
+.provider-list { list-style: none; padding: 0; }
+.provider-list > li { padding: 0.5rem 0; border-bottom: 1px solid #8884; }
+.provider-form { display: grid; gap: 0.5rem; max-width: 28rem; }
+.provider-form label { display: grid; gap: 0.2rem; }
+.provider-form label.inline { display: flex; gap: 0.4rem; align-items: center; }
+.form-actions { display: flex; gap: 0.5rem; margin: 0.3rem 0; }
+.form-error { color: #dc2626; }
+.form-warning { color: #b45309; }
+.badge { margin-left: 0.5rem; padding: 0 0.4rem; border-radius: 4px; background: #22c55e33; font-size: 0.8em; }
+button[aria-pressed='true'] { font-weight: bold; outline: 2px solid currentColor; }
+
+.project-page { display: grid; gap: 0.6rem; }
+.toolbar { display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; }
+.project-layout { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 18rem; gap: 0.6rem; height: 70vh; }
+.plan-editor { width: 100%; height: 100%; border: 1px solid #8884; border-radius: 6px; background: #8881; user-select: none; }
+.plan-empty { display: grid; place-items: center; }
+.view3d { position: relative; min-width: 0; min-height: 0; border: 1px solid #8884; border-radius: 6px; overflow: hidden; background: #8881; }
+.view3d-bar { position: absolute; top: 0.4rem; left: 0.5rem; z-index: 1; display: flex; gap: 0.8rem; align-items: center; font-size: 0.85rem; }
+.view3d-bar label { display: flex; gap: 0.3rem; align-items: center; }
+.view3d-msg { padding: 2.2rem 0.8rem 0.8rem; opacity: 0.7; }
+.side-panels { overflow: auto; display: grid; gap: 0.8rem; align-content: start; }
+.side-panels label { display: grid; gap: 0.2rem; margin-bottom: 0.4rem; }
+.blocked-banner { background: #dc2626; color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; }
+.warn-banner { background: #f59e0b33; border: 1px solid #f59e0b; padding: 0.5rem 0.8rem; border-radius: 6px; }
+.closure-banner { background: #f59e0b22; border: 1px solid #f59e0b; padding: 0.5rem 0.8rem; border-radius: 6px; }
+.closure-banner p { margin: 0 0 0.4rem; }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/App.tsx final/frontend/src/App.tsx
--- base-t1/frontend/src/App.tsx	1969-12-31 19:00:00
+++ final/frontend/src/App.tsx	2026-11-22 21:10:51
@@ -0,0 +1,55 @@
+import { useEffect, useState } from 'react'
+import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
+import { api } from './api/client'
+import ProjectList from './projects/ProjectList'
+import ProjectPage from './room/ProjectPage'
+import SettingsPage from './settings/SettingsPage'
+import './App.css'
+
+function HealthDot() {
+  const [ok, setOk] = useState(false)
+  useEffect(() => {
+    let cancelled = false
+    const check = () =>
+      api
+        .get<{ ok: boolean }>('/api/health')
+        .then((h) => !cancelled && setOk(h.ok === true))
+        .catch(() => !cancelled && setOk(false))
+    check()
+    const timer = setInterval(check, 5000)
+    return () => {
+      cancelled = true
+      clearInterval(timer)
+    }
+  }, [])
+  return (
+    <span
+      className="health-dot"
+      data-testid="health-dot"
+      title={ok ? 'Backend connected' : 'Backend unreachable'}
+      style={{ background: ok ? '#22c55e' : '#ef4444' }}
+    />
+  )
+}
+
+export default function App() {
+  return (
+    <BrowserRouter>
+      <header className="app-header">
+        <strong>Room Builder</strong>
+        <nav>
+          <Link to="/">Projects</Link>
+          <Link to="/settings">Settings</Link>
+        </nav>
+        <HealthDot />
+      </header>
+      <main>
+        <Routes>
+          <Route path="/" element={<ProjectList />} />
+          <Route path="/settings" element={<SettingsPage />} />
+          <Route path="/project/:id" element={<ProjectPage />} />
+        </Routes>
+      </main>
+    </BrowserRouter>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/api/client.test.ts final/frontend/src/api/client.test.ts
--- base-t1/frontend/src/api/client.test.ts	1969-12-31 19:00:00
+++ final/frontend/src/api/client.test.ts	2026-11-22 20:10:25
@@ -0,0 +1,33 @@
+import { afterEach, describe, expect, it, vi } from 'vitest'
+import { api, ApiError } from './client'
+
+function mockFetch(status: number, body: unknown) {
+  const fn = vi.fn().mockResolvedValue(
+    new Response(JSON.stringify(body), {
+      status,
+      headers: { 'Content-Type': 'application/json' },
+    }),
+  )
+  vi.stubGlobal('fetch', fn)
+  return fn
+}
+
+afterEach(() => {
+  vi.unstubAllGlobals()
+})
+
+describe('api client', () => {
+  it('throws ApiError with status and detail on 404', async () => {
+    mockFetch(404, { detail: 'nope' })
+    const err = await api.get('/api/missing').catch((e: unknown) => e)
+    expect(err).toBeInstanceOf(ApiError)
+    expect(err).toMatchObject({ status: 404, detail: 'nope' })
+  })
+
+  it('parses JSON on 200', async () => {
+    mockFetch(200, { ok: true })
+    await expect(api.get<{ ok: boolean }>('/api/health')).resolves.toEqual({
+      ok: true,
+    })
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/api/client.ts final/frontend/src/api/client.ts
--- base-t1/frontend/src/api/client.ts	1969-12-31 19:00:00
+++ final/frontend/src/api/client.ts	2026-11-22 20:10:00
@@ -0,0 +1,41 @@
+export class ApiError extends Error {
+  status: number
+  detail: string
+
+  constructor(status: number, detail: string) {
+    super(detail)
+    this.name = 'ApiError'
+    this.status = status
+    this.detail = detail
+  }
+}
+
+async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
+  const init: RequestInit = { method }
+  if (body !== undefined) {
+    init.headers = { 'Content-Type': 'application/json' }
+    init.body = JSON.stringify(body)
+  }
+  const res = await fetch(path, init)
+  if (!res.ok) {
+    let detail = res.statusText
+    try {
+      const data = await res.json()
+      if (data && data.detail !== undefined) {
+        detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)
+      }
+    } catch {
+      // non-JSON error body: keep statusText
+    }
+    throw new ApiError(res.status, detail)
+  }
+  if (res.status === 204) return undefined as T
+  return (await res.json()) as T
+}
+
+export const api = {
+  get: <T>(path: string) => request<T>('GET', path),
+  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
+  post: <T>(path: string, body: unknown) => request<T>('POST', path, body),
+  del: (path: string) => request<void>('DELETE', path),
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/api/types.ts final/frontend/src/api/types.ts
--- base-t1/frontend/src/api/types.ts	1969-12-31 19:00:00
+++ final/frontend/src/api/types.ts	2026-11-22 20:27:42
@@ -0,0 +1,193 @@
+export type Units = 'cm' | 'in'
+
+export interface AppSettings {
+  units: Units
+}
+
+export type ProviderType =
+  | 'ollama'
+  | 'openai'
+  | 'anthropic'
+  | 'google'
+  | 'openrouter'
+  | 'openai_compatible'
+
+export const PROVIDER_TYPES: ProviderType[] = [
+  'ollama',
+  'openai',
+  'anthropic',
+  'google',
+  'openrouter',
+  'openai_compatible',
+]
+
+export const DEFAULT_BASE_URLS: Record<ProviderType, string | null> = {
+  ollama: 'http://localhost:11434',
+  openai: 'https://api.openai.com/v1',
+  anthropic: 'https://api.anthropic.com',
+  google: 'https://generativelanguage.googleapis.com/v1beta/openai',
+  openrouter: 'https://openrouter.ai/api/v1',
+  openai_compatible: null,
+}
+
+export interface ProviderProfile {
+  id: string
+  name: string
+  type: ProviderType
+  base_url: string
+  has_api_key: boolean
+}
+
+export interface ModelInfo {
+  id: string
+  vision: boolean | null
+}
+
+export interface TestResult {
+  ok: boolean
+  models: ModelInfo[]
+  error: string | null
+}
+
+export interface ProfileResult {
+  profile: ProviderProfile
+  warning: string | null
+}
+
+// ---- Room model (mirrors backend/roombuilder/geometry/room.py; all lengths integer mm) ----
+
+export interface Point {
+  x: number
+  y: number
+}
+
+export interface Wall {
+  id: string
+  start: Point
+  thickness: number
+}
+
+export interface Door {
+  id: string
+  wall_id: string
+  offset: number
+  width: number
+  height: number
+  hinge: 'start' | 'end'
+  swing: 'in' | 'out'
+}
+
+export interface Window {
+  id: string
+  wall_id: string
+  offset: number
+  width: number
+  sill_height: number
+  height: number
+}
+
+export interface CeilingSlope {
+  id: string
+  wall_id: string
+  knee_height: number
+  angle_deg: number
+}
+
+export interface Beam {
+  id: string
+  start: Point
+  end: Point
+  width: number
+  drop: number
+}
+
+export type FloorMaterial = 'wood' | 'tile' | 'carpet' | 'concrete' | 'other'
+
+export interface Surfaces {
+  wall_color: string
+  floor_material: FloorMaterial
+  floor_color: string
+  ceiling_color: string
+}
+
+export interface Diagonal {
+  id: string
+  a: string
+  b: string
+  length: number
+}
+
+export interface Room {
+  walls: Wall[]
+  ceiling_height: number
+  doors: Door[]
+  windows: Window[]
+  slopes: CeilingSlope[]
+  beams: Beam[]
+  surfaces: Surfaces
+  wall_measurements: Record<string, number>
+  diagonals: Diagonal[]
+  closure_wall_id: string | null
+}
+
+export interface Project {
+  schema_version: 1
+  id: string
+  name: string
+  room: Room
+  created_at: string
+  updated_at: string
+}
+
+export interface ProjectSummary {
+  id: string
+  name: string
+  updated_at: string | null
+  error: string | null
+}
+
+export interface RoomIssue {
+  code: string
+  message: string
+  element_id: string | null
+}
+
+export interface WallDescriptor {
+  wall_id: string
+  length: number
+  has_door: boolean
+  has_window: boolean
+  is_longest: boolean
+}
+
+export interface ValidateResult {
+  room: Room
+  issues: RoomIssue[]
+  walls: WallDescriptor[]
+}
+
+export interface Residual {
+  ref_id: string
+  kind: 'wall' | 'diagonal'
+  measured: number
+  actual: number
+  delta: number
+}
+
+export interface ReconcileResult {
+  room: Room
+  gap_mm: number
+  residuals: Residual[]
+}
+
+export interface Zone {
+  kind: string
+  element_id: string
+  polygon: Point[]
+  max_height: number | null
+}
+
+export interface DerivedResult {
+  keepout: Zone[]
+  keeplow: Zone[]
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/index.css final/frontend/src/index.css
--- base-t1/frontend/src/index.css	1969-12-31 19:00:00
+++ final/frontend/src/index.css	2026-11-22 20:10:00
@@ -0,0 +1,4 @@
+body {
+  margin: 0;
+  font-family: system-ui, sans-serif;
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/main.tsx final/frontend/src/main.tsx
--- base-t1/frontend/src/main.tsx	1969-12-31 19:00:00
+++ final/frontend/src/main.tsx	2026-11-22 20:09:36
@@ -0,0 +1,10 @@
+import { StrictMode } from 'react'
+import { createRoot } from 'react-dom/client'
+import './index.css'
+import App from './App.tsx'
+
+createRoot(document.getElementById('root')!).render(
+  <StrictMode>
+    <App />
+  </StrictMode>,
+)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/projects/ProjectList.tsx final/frontend/src/projects/ProjectList.tsx
--- base-t1/frontend/src/projects/ProjectList.tsx	1969-12-31 19:00:00
+++ final/frontend/src/projects/ProjectList.tsx	2026-11-22 20:28:31
@@ -0,0 +1,72 @@
+import { useCallback, useEffect, useState } from 'react'
+import { Link, useNavigate } from 'react-router-dom'
+import { api, ApiError } from '../api/client'
+import type { Project, ProjectSummary } from '../api/types'
+
+const message = (e: unknown) => (e instanceof ApiError ? e.detail : String(e))
+
+export default function ProjectList() {
+  const navigate = useNavigate()
+  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
+  const [error, setError] = useState<string | null>(null)
+
+  const refresh = useCallback(async () => {
+    try {
+      setProjects(await api.get<ProjectSummary[]>('/api/projects'))
+      setError(null)
+    } catch (e) {
+      setError(message(e))
+    }
+  }, [])
+
+  useEffect(() => {
+    void refresh()
+  }, [refresh])
+
+  async function create() {
+    const name = window.prompt('Project name')?.trim()
+    if (!name) return
+    try {
+      const p = await api.post<Project>('/api/projects', { name })
+      navigate(`/project/${p.id}`)
+    } catch (e) {
+      setError(message(e))
+    }
+  }
+
+  async function remove(p: ProjectSummary) {
+    if (!window.confirm(`Delete project "${p.name}"? This cannot be undone.`)) return
+    try {
+      await api.del(`/api/projects/${p.id}`)
+      await refresh()
+    } catch (e) {
+      setError(message(e))
+    }
+  }
+
+  return (
+    <section>
+      <h1>Projects</h1>
+      <button onClick={() => void create()}>New project</button>
+      {error && <p role="alert">{error}</p>}
+      {projects?.length === 0 && <p>No projects yet.</p>}
+      <ul>
+        {projects?.map((p) => (
+          <li key={p.id}>
+            {p.error ? (
+              <span>
+                {p.name || p.id} <em role="alert">can't be opened: {p.error}</em>
+              </span>
+            ) : (
+              <Link to={`/project/${p.id}`}>{p.name}</Link>
+            )}{' '}
+            {p.updated_at && !p.error && <small>{new Date(p.updated_at).toLocaleString()}</small>}{' '}
+            <button onClick={() => void remove(p)} aria-label={`Delete ${p.name || p.id}`}>
+              Delete
+            </button>
+          </li>
+        ))}
+      </ul>
+    </section>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/ClosureBanner.test.tsx final/frontend/src/room/ClosureBanner.test.tsx
--- base-t1/frontend/src/room/ClosureBanner.test.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/ClosureBanner.test.tsx	2026-11-22 22:06:26
@@ -0,0 +1,62 @@
+import { afterEach, describe, expect, it } from 'vitest'
+import { cleanup, render, screen } from '@testing-library/react'
+import ClosureBanner from './ClosureBanner'
+import type { Residual } from '../api/types'
+
+const noop = () => {}
+const wallIds = ['w1', 'w2', 'w3', 'w4']
+const props = { wallIds, onChooseAbsorb: noop, onAddDiagonal: noop }
+const res = (ref_id: string, delta: number): Residual => ({
+  ref_id, kind: 'wall', measured: 4000, actual: 4000 + delta, delta,
+})
+
+describe('ClosureBanner', () => {
+  afterEach(cleanup)
+
+  it('hidden when gap below 0.5mm', () => {
+    const { container } = render(<ClosureBanner {...props} gapMm={0.4} residuals={[]} unit="cm" />)
+    expect(container.innerHTML).toBe('')
+  })
+
+  it('shows gap formatted in cm', () => {
+    render(<ClosureBanner {...props} gapMm={32} residuals={[]} unit="cm" />)
+    expect(screen.getByText(/don't meet by 3\.2 cm/)).toBeTruthy()
+    expect(screen.getByRole('button', { name: 'Choose which wall absorbs it' })).toBeTruthy()
+    expect(screen.getByRole('button', { name: 'Add a diagonal measurement' })).toBeTruthy()
+  })
+
+  it('shows gap in inches when unit is in', () => {
+    render(<ClosureBanner {...props} gapMm={32} residuals={[]} unit="in" />)
+    expect(screen.getByText(/don't meet by 1¼″/)).toBeTruthy()
+  })
+
+  it('lists residuals at or above 5mm only', () => {
+    render(
+      <ClosureBanner {...props} gapMm={32} unit="cm"
+        residuals={[res('w1', 4.9), res('w2', -5), res('w3', 12)]} />,
+    )
+    expect(screen.queryByText(/Wall 1:/)).toBeNull()
+    expect(screen.getByText('Wall 2: tape 400.0 cm, drawing 399.5 cm')).toBeTruthy()
+    expect(screen.getByText(/Wall 3: tape 400\.0 cm, drawing 401\.2 cm/)).toBeTruthy()
+  })
+
+  it('shows the absorbed state when a closure wall is chosen', () => {
+    render(
+      <ClosureBanner {...props} gapMm={32} unit="cm" closureWallId="w2"
+        residuals={[{ ref_id: 'w2', kind: 'wall', measured: 3000, actual: 3032, delta: 32 }]} />,
+    )
+    expect(screen.getByText('Wall 2 absorbs the 3.2 cm gap (tape 300.0 cm, drawing 303.2 cm).')).toBeTruthy()
+    expect(screen.queryByText(/don't meet/)).toBeNull()
+    expect(screen.getByRole('button', { name: 'Choose a different wall' })).toBeTruthy()
+    // the residual list is unchanged
+    expect(screen.getByText('Wall 2: tape 300.0 cm, drawing 303.2 cm')).toBeTruthy()
+  })
+
+  it('0.5 mm boundary: hidden just below, shown at 0.5', () => {
+    const a = render(<ClosureBanner {...props} gapMm={0.49} residuals={[]} unit="cm" closureWallId="w2" />)
+    expect(a.container.innerHTML).toBe('')
+    a.unmount()
+    const b = render(<ClosureBanner {...props} gapMm={0.5} residuals={[]} unit="cm" closureWallId="w2" />)
+    expect(b.container.innerHTML).not.toBe('')
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/ClosureBanner.tsx final/frontend/src/room/ClosureBanner.tsx
--- base-t1/frontend/src/room/ClosureBanner.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/ClosureBanner.tsx	2026-11-22 22:06:26
@@ -0,0 +1,51 @@
+import type { Residual, Units } from '../api/types'
+import { formatLength } from './units'
+
+interface Props {
+  gapMm: number
+  residuals: Residual[]
+  unit: Units
+  /** Wall ids in array order; used to number walls for the user. */
+  wallIds: string[]
+  /** Set when the user explicitly chose the absorbing wall. */
+  closureWallId?: string | null
+  onChooseAbsorb: () => void
+  onAddDiagonal: () => void
+}
+
+export default function ClosureBanner({ gapMm, residuals, unit, wallIds, closureWallId = null, onChooseAbsorb, onAddDiagonal }: Props) {
+  if (gapMm < 0.5) return null
+  const big = residuals.filter((r) => Math.abs(r.delta) >= 5)
+  const label = (r: Residual) => {
+    if (r.kind === 'diagonal') return 'Diagonal'
+    const i = wallIds.indexOf(r.ref_id)
+    return i >= 0 ? `Wall ${i + 1}` : `Wall ${r.ref_id}`
+  }
+  const absorbIdx = closureWallId ? wallIds.indexOf(closureWallId) : -1
+  const absorbRes = closureWallId ? residuals.find((r) => r.ref_id === closureWallId && r.kind === 'wall') : undefined
+  return (
+    <div className="closure-banner" role="status">
+      {absorbIdx >= 0 ? (
+        <p>
+          Wall {absorbIdx + 1} absorbs the {formatLength(gapMm, unit)} gap
+          {absorbRes ? ` (tape ${formatLength(absorbRes.measured, unit)}, drawing ${formatLength(absorbRes.actual, unit)})` : ''}.
+        </p>
+      ) : (
+        <p>The walls don't meet by {formatLength(gapMm, unit)}.</p>
+      )}
+      <div className="form-actions">
+        <button onClick={onChooseAbsorb}>{absorbIdx >= 0 ? 'Choose a different wall' : 'Choose which wall absorbs it'}</button>
+        <button onClick={onAddDiagonal}>Add a diagonal measurement</button>
+      </div>
+      {big.length > 0 && (
+        <ul>
+          {big.map((r) => (
+            <li key={r.ref_id}>
+              {label(r)}: tape {formatLength(r.measured, unit)}, drawing {formatLength(r.actual, unit)}
+            </li>
+          ))}
+        </ul>
+      )}
+    </div>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/PlanEditor.test.tsx final/frontend/src/room/PlanEditor.test.tsx
--- base-t1/frontend/src/room/PlanEditor.test.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/PlanEditor.test.tsx	2026-11-22 22:07:13
@@ -0,0 +1,38 @@
+import { afterEach, describe, expect, it, vi } from 'vitest'
+import { cleanup, fireEvent, render } from '@testing-library/react'
+import type { Project } from '../api/types'
+import { rectangleRoom } from './geometry'
+import PlanEditor from './PlanEditor'
+import { useRoomStore } from './store'
+
+const base = rectangleRoom(4000, 3000)
+const room = {
+  ...base,
+  doors: [{ id: 'd1', wall_id: 'w1', offset: 1500, width: 900, height: 2000, hinge: 'start' as const, swing: 'in' as const }],
+}
+const project: Project = { schema_version: 1, id: 'p1', name: 'P', room, created_at: 'x', updated_at: 'x' }
+
+function setup() {
+  const setRoom = vi.fn()
+  useRoomStore.setState({ project, exact: null, selected: null, unit: 'cm', setRoom })
+  const r = render(<PlanEditor tool="select" onToolChange={() => {}} diagPicked={[]} onCornerPicked={() => {}} />)
+  return { setRoom, ...r }
+}
+
+afterEach(() => { cleanup(); useRoomStore.getState().reset() })
+
+// jsdom has no layout: the editor fits to 800x600, so wall w1 (y=0) lies on screen y=540, x from 80 to 720.
+describe('PlanEditor double click', () => {
+  it('double-clicking a wall inserts a corner', () => {
+    const { setRoom, getByTestId } = setup()
+    fireEvent.doubleClick(getByTestId('plan-editor'), { clientX: 600, clientY: 540 })
+    expect(setRoom).toHaveBeenCalledTimes(1)
+    expect(setRoom.mock.calls[0][0].walls).toHaveLength(5)
+  })
+
+  it('double-clicking a door does not split the wall', () => {
+    const { setRoom, getByTestId } = setup()
+    fireEvent.doubleClick(getByTestId('door-d1'), { clientX: 400, clientY: 540 })
+    expect(setRoom).not.toHaveBeenCalled()
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/PlanEditor.tsx final/frontend/src/room/PlanEditor.tsx
--- base-t1/frontend/src/room/PlanEditor.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/PlanEditor.tsx	2026-11-22 22:09:56
@@ -0,0 +1,287 @@
+import { useEffect, useRef, useState } from 'react'
+import type { Point, Room } from '../api/types'
+import { snapPoint, wallSegment } from './geometry'
+import { addBeam, slideOpening, type OpeningKind } from './openings'
+import { fitView, hitCorner, hitWall, toScreen, toWorld, wallFrame, zoomAt, type View } from './planView'
+import PlanScene from './PlanScene'
+import { hasContent, insertCorner, moveCorner, removeCorner, removeCornerLoses, roomFromCorners } from './roomEdit'
+import { useRoomStore } from './store'
+import { formatLength } from './units'
+
+export type Tool = 'select' | 'draw' | 'absorb' | 'diagonal' | 'beam'
+
+interface Props {
+  tool: Tool
+  onToolChange: (t: Tool) => void
+  /** Corners (wall ids) picked so far by the diagonal tool. */
+  diagPicked: string[]
+  onCornerPicked: (wallId: string) => void
+  /** Increment to refit the view to the room. */
+  fitSignal?: number
+}
+
+const GRID_MM = 10
+const poly = (pts: Point[]) => pts.map((p) => `${p.x},${p.y}`).join(' ')
+const CONFIRM_REPLACE = 'Replace the room? Your measurements, doors, windows and other items will be removed.'
+
+export default function PlanEditor({ tool, onToolChange, diagPicked, onCornerPicked, fitSignal = 0 }: Props) {
+  const project = useRoomStore((s) => s.project)
+  const exact = useRoomStore((s) => s.exact)
+  const issues = useRoomStore((s) => s.issues)
+  const keepout = useRoomStore((s) => s.keepout)
+  const keeplow = useRoomStore((s) => s.keeplow)
+  const selected = useRoomStore((s) => s.selected)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const select = useRoomStore((s) => s.select)
+
+  const sketch = project?.room ?? null
+  const svgRef = useRef<SVGSVGElement>(null)
+  const [view, setView] = useState<View>({ tx: 400, ty: 300, s: 0.1 })
+  const [drawPts, setDrawPts] = useState<Point[]>([])
+  const [cursor, setCursor] = useState<Point | null>(null)
+  const [drag, setDrag] = useState<{ id: string; to: Point } | null>(null)
+  const [beamStart, setBeamStart] = useState<Point | null>(null)
+  // dragging a door/window along its wall; grab = distance from the opening's start to where it was grabbed
+  const openingDrag = useRef<{ kind: OpeningKind; id: string; wallId: string; grab: number } | null>(null)
+  // while a corner is being dragged show the sketch so the walls follow the cursor
+  const room: Room | null = drag ? sketch : exact ?? sketch
+  const panRef = useRef<{ x: number; y: number; view: View } | null>(null)
+  const fitted = useRef<string | null>(null)
+
+  const size = () => {
+    const r = svgRef.current?.getBoundingClientRect()
+    return { w: r && r.width > 0 ? r.width : 800, h: r && r.height > 0 ? r.height : 600 }
+  }
+  const fit = (r: Room) => {
+    const { w, h } = size()
+    setView(fitView(r.walls.map((x) => x.start), w, h))
+  }
+
+  // scale to fit once per project
+  useEffect(() => {
+    if (project && room && fitted.current !== project.id) {
+      fitted.current = project.id
+      fit(room)
+    }
+  })
+
+  useEffect(() => {
+    if (fitSignal > 0 && sketch) fit(sketch)
+  }, [fitSignal]) // eslint-disable-line react-hooks/exhaustive-deps
+
+  // wheel zoom (needs a non-passive listener to prevent page scroll)
+  useEffect(() => {
+    const el = svgRef.current
+    if (!el) return
+    const onWheel = (e: WheelEvent) => {
+      e.preventDefault()
+      const r = el.getBoundingClientRect()
+      setView((v) => zoomAt(v, e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.15 : 1 / 1.15))
+    }
+    el.addEventListener('wheel', onWheel, { passive: false })
+    return () => el.removeEventListener('wheel', onWheel)
+  }, [project !== null])
+
+  // leaving draw mode (any way) clears the in-progress shape; Esc cancels
+  useEffect(() => {
+    if (tool !== 'draw') {
+      setDrawPts([])
+      setCursor(null)
+    }
+    if (tool !== 'beam') setBeamStart(null)
+  }, [tool])
+  useEffect(() => {
+    const onKey = (e: KeyboardEvent) => {
+      const tag = (e.target as HTMLElement | null)?.tagName
+      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
+      if (e.key === 'Escape') {
+        setDrawPts([])
+        setCursor(null)
+        setDrag(null)
+        setBeamStart(null)
+        if (tool !== 'select') onToolChange('select')
+      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected?.kind === 'corner' && sketch) {
+        if (removeCornerLoses(sketch, selected.id) && !window.confirm('Removing this corner also removes measurements, diagonals or a slope on the walls next to it. Continue?')) return
+        setRoom(removeCorner(sketch, selected.id))
+        select(null)
+      }
+    }
+    window.addEventListener('keydown', onKey)
+    return () => window.removeEventListener('keydown', onKey)
+  }, [tool, selected, sketch, onToolChange, setRoom, select])
+
+  if (!sketch || !room) return <div className="plan-editor plan-empty">Loading…</div>
+
+  const local = (e: { clientX: number; clientY: number }) => {
+    const r = svgRef.current!.getBoundingClientRect()
+    return { x: e.clientX - r.left, y: e.clientY - r.top }
+  }
+  const worldOf = (e: { clientX: number; clientY: number }) => {
+    const p = local(e)
+    return toWorld(view, p.x, p.y)
+  }
+  /** Snapped world point for the cursor, relative to `prev` when given. */
+  const snapped = (e: { clientX: number; clientY: number; shiftKey: boolean }, prev: Point | null) => {
+    const raw = worldOf(e)
+    return prev
+      ? snapPoint(prev, raw, { angleSnap: !e.shiftKey, gridMm: GRID_MM })
+      : { x: Math.round(raw.x / GRID_MM) * GRID_MM, y: Math.round(raw.y / GRID_MM) * GRID_MM }
+  }
+
+  const S = (p: Point) => toScreen(view, p)
+
+  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
+    const p = local(e)
+    if (tool === 'draw') {
+      const w = snapped(e, drawPts.length ? drawPts[drawPts.length - 1] : null)
+      if (drawPts.length >= 3) {
+        const f = S(drawPts[0])
+        if (Math.hypot(f.x - p.x, f.y - p.y) <= 12) {
+          if (hasContent(sketch) && !window.confirm(CONFIRM_REPLACE)) return
+          const next = roomFromCorners(sketch, drawPts)
+          setRoom(next)
+          fit(next)
+          setDrawPts([])
+          setCursor(null)
+          onToolChange('select')
+          select(null)
+          return
+        }
+      }
+      const last = drawPts[drawPts.length - 1]
+      if (last && Math.hypot(last.x - w.x, last.y - w.y) < 1) return
+      setDrawPts([...drawPts, w])
+      return
+    }
+    if (tool === 'beam') {
+      const w = snapped(e, beamStart)
+      if (!beamStart) setBeamStart(w)
+      else if (Math.hypot(w.x - beamStart.x, w.y - beamStart.y) >= 1) {
+        const r = addBeam(sketch, beamStart, w)
+        setRoom(r.room)
+        select({ kind: 'beam', id: r.id })
+        setBeamStart(null)
+        onToolChange('select')
+      }
+      return
+    }
+    const corner = hitCorner(room, view, p.x, p.y)
+    if (tool === 'diagonal') {
+      if (corner) onCornerPicked(corner)
+      return
+    }
+    if (tool === 'absorb') {
+      const wall = hitWall(room, view, p.x, p.y, 14)
+      if (wall) {
+        setRoom({ ...sketch, closure_wall_id: wall })
+        select({ kind: 'wall', id: wall })
+        onToolChange('select')
+      }
+      return
+    }
+    if (corner) {
+      select({ kind: 'corner', id: corner })
+      const start = room.walls.find((w) => w.id === corner)!.start
+      setDrag({ id: corner, to: start })
+      svgRef.current!.setPointerCapture?.(e.pointerId)
+      return
+    }
+    const wall = hitWall(room, view, p.x, p.y)
+    if (wall) {
+      select({ kind: 'wall', id: wall })
+      return
+    }
+    select(null)
+    panRef.current = { x: e.clientX, y: e.clientY, view }
+    svgRef.current!.setPointerCapture?.(e.pointerId)
+  }
+
+  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
+    if (openingDrag.current) {
+      const od = openingDrag.current
+      const [a, b] = wallSegment(sketch, od.wallId)
+      const f = wallFrame(a, b)
+      const w = worldOf(e)
+      setRoom(slideOpening(sketch, od.kind, od.id, (w.x - a.x) * f.ux + (w.y - a.y) * f.uy - od.grab))
+    } else if (panRef.current) {
+      const { x, y, view: v0 } = panRef.current
+      setView({ ...v0, tx: v0.tx + e.clientX - x, ty: v0.ty + e.clientY - y })
+    } else if (drag) {
+      const i = sketch.walls.findIndex((w) => w.id === drag.id)
+      const prev = sketch.walls[(i + sketch.walls.length - 1) % sketch.walls.length].start
+      const to = snapped(e, prev)
+      setDrag({ id: drag.id, to })
+      setRoom(moveCorner(sketch, drag.id, to))
+    } else if (tool === 'draw') {
+      setCursor(snapped(e, drawPts.length ? drawPts[drawPts.length - 1] : null))
+    } else if (tool === 'beam' && beamStart) {
+      setCursor(snapped(e, beamStart))
+    }
+  }
+
+  const endPointer = () => {
+    panRef.current = null
+    openingDrag.current = null
+    setDrag(null)
+  }
+
+  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
+    if (tool !== 'select') return
+    if ((e.target as Element).closest('[data-child]')) return
+    const p = local(e)
+    if (hitCorner(room, view, p.x, p.y)) return
+    const wall = hitWall(room, view, p.x, p.y)
+    if (wall) setRoom(insertCorner(sketch, wall))
+  }
+
+  const startOpeningDrag = (kind: OpeningKind, id: string, e: React.PointerEvent) => {
+    const o = (kind === 'door' ? sketch.doors : sketch.windows).find((x) => x.id === id)
+    if (!o) return
+    const [a, b] = wallSegment(sketch, o.wall_id)
+    const f = wallFrame(a, b)
+    const w = worldOf(e)
+    openingDrag.current = { kind, id, wallId: o.wall_id, grab: (w.x - a.x) * f.ux + (w.y - a.y) * f.uy - o.offset }
+    svgRef.current?.setPointerCapture?.(e.pointerId)
+  }
+
+  const cursorStyle = tool === 'draw' || tool === 'beam' || tool === 'diagonal' ? 'crosshair' : tool === 'absorb' ? 'pointer' : 'default'
+
+  return (
+    <svg
+      ref={svgRef}
+      className="plan-editor"
+      data-testid="plan-editor"
+      style={{ cursor: cursorStyle, touchAction: 'none' }}
+      onPointerDown={onPointerDown}
+      onPointerMove={onPointerMove}
+      onPointerUp={endPointer}
+      onPointerCancel={endPointer}
+      onDoubleClick={onDoubleClick}
+    >
+      <PlanScene room={room} sketch={sketch} view={view} unit={unit} tool={tool} issues={issues}
+        selected={selected} select={select} keepout={keepout} keeplow={keeplow} drag={drag} diagPicked={diagPicked} onOpeningDown={startOpeningDrag} />
+
+      {tool === 'beam' && beamStart && (
+        <g stroke="#78350f" strokeWidth={2} strokeDasharray="6 4">
+          <line x1={S(beamStart).x} y1={S(beamStart).y} x2={S(cursor ?? beamStart).x} y2={S(cursor ?? beamStart).y} />
+        </g>
+      )}
+
+      {/* draw preview */}
+      {tool === 'draw' && drawPts.length > 0 && (
+        <g stroke="#2563eb" strokeWidth={2} fill="none">
+          <polyline points={poly([...drawPts, ...(cursor ? [cursor] : [])].map(S))} />
+          {drawPts.map((p, i) => (
+            <circle key={i} cx={S(p).x} cy={S(p).y} r={i === 0 ? 7 : 4} fill="#fff" />
+          ))}
+          {cursor && drawPts.length > 0 && (
+            <text x={S(cursor).x + 10} y={S(cursor).y - 10} fontSize={12} fill="#2563eb" stroke="none">
+              {formatLength(Math.hypot(cursor.x - drawPts[drawPts.length - 1].x, cursor.y - drawPts[drawPts.length - 1].y), unit)}
+            </text>
+          )}
+        </g>
+      )}
+    </svg>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/PlanScene.tsx final/frontend/src/room/PlanScene.tsx
--- base-t1/frontend/src/room/PlanScene.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/PlanScene.tsx	2026-11-22 22:19:48
@@ -0,0 +1,194 @@
+import type { Point, Room, RoomIssue, Zone } from '../api/types'
+import { wallLength, wallSegment } from './geometry'
+import { toScreen, wallFrame, type View } from './planView'
+import type { Selection } from './store'
+import { formatLength } from './units'
+import type { Tool } from './PlanEditor'
+
+const RED = '#dc2626'
+const SLOPE_BAND_MM = 400
+const poly = (pts: Point[]) => pts.map((p) => `${p.x},${p.y}`).join(' ')
+
+interface Props {
+  room: Room
+  sketch: Room
+  view: View
+  unit: 'cm' | 'in'
+  tool: Tool
+  issues: RoomIssue[]
+  selected: Selection
+  select: (s: Selection) => void
+  keepout: Zone[]
+  keeplow: Zone[]
+  drag: { id: string; to: Point } | null
+  diagPicked: string[]
+  /** Pointer went down on a door/window (already selected); lets the editor start a drag along the wall. */
+  onOpeningDown?: (kind: 'door' | 'window', id: string, e: React.PointerEvent) => void
+}
+
+/** The static drawing of the room: zones, walls, openings, beams, diagonals, labels and corner handles. */
+export default function PlanScene({ room, sketch, view, unit, tool, issues, selected, select, keepout, keeplow, drag, diagPicked, onOpeningDown }: Props) {
+  const issueIds = new Set(issues.map((i) => i.element_id).filter(Boolean) as string[])
+  const S = (p: Point) => toScreen(view, p)
+  const wallEnds = (i: number): [Point, Point] => wallSegment(room, room.walls[i].id)
+  const isSel = (kind: string, id: string) => selected?.kind === kind && selected.id === id
+  const stroke = (kind: string, id: string, base: string) =>
+    issueIds.has(id) ? RED : isSel(kind, id) ? '#2563eb' : base
+  const along = (wallId: string, offset: number) => {
+    const i = room.walls.findIndex((w) => w.id === wallId)
+    if (i < 0) return null
+    const [a, b] = wallEnds(i)
+    const f = wallFrame(a, b)
+    return { a, b, f, p: { x: a.x + f.ux * offset, y: a.y + f.uy * offset }, t: room.walls[i].thickness }
+  }
+  return (
+    <>
+  <defs>
+    <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
+      <line x1="0" y1="0" x2="0" y2="8" stroke="#92400e" strokeWidth="2" />
+    </pattern>
+  </defs>
+
+  {keepout.map((z, i) => (
+    <polygon key={`ko${i}`} points={poly(z.polygon.map(S))} fill="#ef4444" fillOpacity={0.15} />
+  ))}
+  {keeplow.map((z, i) => (
+    <polygon key={`kl${i}`} points={poly(z.polygon.map(S))} fill="#3b82f6" fillOpacity={0.15} />
+  ))}
+
+  {/* floor */}
+  <polygon points={poly(room.walls.map((w) => S(w.start)))} fill="#8881" stroke="none" />
+
+  {/* slopes: hatched band along the sloped wall */}
+  {room.slopes.map((sl) => {
+    const w = along(sl.wall_id, 0)
+    if (!w) return null
+    const d = { x: w.f.inn.x * SLOPE_BAND_MM, y: w.f.inn.y * SLOPE_BAND_MM }
+    const pts = [w.a, w.b, { x: w.b.x + d.x, y: w.b.y + d.y }, { x: w.a.x + d.x, y: w.a.y + d.y }]
+    return (
+      <polygon key={sl.id} data-child="1" points={poly(pts.map(S))} fill="url(#hatch)" fillOpacity={0.6}
+        stroke={stroke('slope', sl.id, '#92400e')} strokeWidth={issueIds.has(sl.id) || isSel('slope', sl.id) ? 2 : 1}
+        onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'slope', id: sl.id }) } }} />
+    )
+  })}
+
+  {/* walls, thickness outward */}
+  {room.walls.map((w, i) => {
+    const [a, b] = wallEnds(i)
+    const f = wallFrame(a, b)
+    const t = w.thickness
+    const o = { x: f.out.x * t, y: f.out.y * t }
+    const quad = [a, b, { x: b.x + o.x, y: b.y + o.y }, { x: a.x + o.x, y: a.y + o.y }]
+    const closure = sketch.closure_wall_id === w.id
+    const hot = tool === 'absorb'
+    return (
+      <g key={w.id}>
+        <polygon data-testid={`wall-${i + 1}`} points={poly(quad.map(S))}
+          fill={issueIds.has(w.id) ? RED : isSel('wall', w.id) ? '#2563eb' : hot ? '#f59e0b' : closure ? '#a78bfa' : '#6b7280'}
+          fillOpacity={0.85} stroke="none" />
+      </g>
+    )
+  })}
+
+  {/* doors */}
+  {room.doors.map((d) => {
+    const w = along(d.wall_id, d.offset)
+    if (!w) return null
+    const end = { x: w.p.x + w.f.ux * d.width, y: w.p.y + w.f.uy * d.width }
+    const hinge = d.hinge === 'start' ? w.p : end
+    const closed = d.hinge === 'start' ? end : w.p
+    const dir = d.swing === 'in' ? w.f.inn : w.f.out
+    const open = { x: hinge.x + dir.x * d.width, y: hinge.y + dir.y * d.width }
+    const [H, C, O] = [S(hinge), S(closed), S(open)]
+    const cross = (C.x - H.x) * (O.y - H.y) - (C.y - H.y) * (O.x - H.x)
+    const r = d.width * view.s
+    const col = stroke('door', d.id, '#374151')
+    return (
+      <g key={d.id} data-child="1" data-testid={`door-${d.id}`} stroke={col} fill="none" strokeWidth={isSel('door', d.id) || issueIds.has(d.id) ? 2.5 : 1.5}
+        onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'door', id: d.id }); onOpeningDown?.('door', d.id, e) } }}>
+        <line x1={S(w.p).x} y1={S(w.p).y} x2={S(end).x} y2={S(end).y} stroke="#f8fafc" strokeWidth={Math.max(3, w.t * view.s)} />
+        <line x1={H.x} y1={H.y} x2={O.x} y2={O.y} />
+        <path d={`M ${C.x} ${C.y} A ${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${O.x} ${O.y}`} strokeDasharray="4 3" />
+      </g>
+    )
+  })}
+
+  {/* windows: double line across the wall thickness */}
+  {room.windows.map((win) => {
+    const w = along(win.wall_id, win.offset)
+    if (!w) return null
+    const end = { x: w.p.x + w.f.ux * win.width, y: w.p.y + w.f.uy * win.width }
+    const col = stroke('window', win.id, '#0ea5e9')
+    const line = (k: number) => {
+      const o = { x: w.f.out.x * w.t * k, y: w.f.out.y * w.t * k }
+      const a = S({ x: w.p.x + o.x, y: w.p.y + o.y }), b = S({ x: end.x + o.x, y: end.y + o.y })
+      return <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={col} strokeWidth={2} />
+    }
+    return (
+      <g key={win.id} data-child="1" onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'window', id: win.id }); onOpeningDown?.('window', win.id, e) } }}>
+        {line(0.3)}{line(0.7)}
+      </g>
+    )
+  })}
+
+  {/* beams: dashed rectangles */}
+  {room.beams.map((b) => {
+    const f = wallFrame(b.start, b.end)
+    const h = b.width / 2
+    const pts = [
+      { x: b.start.x + f.out.x * h, y: b.start.y + f.out.y * h },
+      { x: b.end.x + f.out.x * h, y: b.end.y + f.out.y * h },
+      { x: b.end.x - f.out.x * h, y: b.end.y - f.out.y * h },
+      { x: b.start.x - f.out.x * h, y: b.start.y - f.out.y * h },
+    ]
+    return (
+      <polygon key={b.id} data-child="1" points={poly(pts.map(S))} fill="transparent" strokeDasharray="6 4"
+        stroke={stroke('beam', b.id, '#78350f')} strokeWidth={2}
+        onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'beam', id: b.id }) } }} />
+    )
+  })}
+
+  {/* diagonals */}
+  {room.diagonals.map((d) => {
+    const a = room.walls.find((w) => w.id === d.a)?.start
+    const b = room.walls.find((w) => w.id === d.b)?.start
+    if (!a || !b) return null
+    const A = S(a), B = S(b)
+    return (
+      <g key={d.id} stroke={stroke('diagonal', d.id, '#7c3aed')} strokeDasharray="2 4" strokeWidth={1.5}>
+        <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} />
+        <text x={(A.x + B.x) / 2} y={(A.y + B.y) / 2 - 4} fontSize={11} fill="#7c3aed" stroke="none" textAnchor="middle">
+          {formatLength(d.length, unit)} M
+        </text>
+      </g>
+    )
+  })}
+
+  {/* length labels */}
+  {room.walls.map((w, i) => {
+    const [a, b] = wallEnds(i)
+    const f = wallFrame(a, b)
+    const mid = S({ x: (a.x + b.x) / 2 + f.inn.x * 250, y: (a.y + b.y) / 2 + f.inn.y * 250 })
+    const measured = sketch.wall_measurements[w.id] !== undefined
+    return (
+      <text key={w.id} data-testid={`wall-label-${i + 1}`} x={mid.x} y={mid.y} fontSize={12} textAnchor="middle" dominantBaseline="middle"
+        fill={issueIds.has(w.id) ? RED : 'currentColor'} style={{ pointerEvents: 'none' }}>
+        {formatLength(wallLength(room, w.id), unit)}
+        {measured && <tspan dx={4} fontSize={9} fontWeight="bold" fill="#16a34a">M</tspan>}
+      </text>
+    )
+  })}
+
+  {/* corner handles */}
+  {tool !== 'draw' && room.walls.map((w) => {
+    const p = S(drag?.id === w.id ? drag.to : w.start)
+    const picked = diagPicked.includes(w.id)
+    return (
+      <circle key={w.id} cx={p.x} cy={p.y} r={picked ? 7 : 5}
+        fill={picked ? '#7c3aed' : isSel('corner', w.id) ? '#2563eb' : '#fff'}
+        stroke="#374151" strokeWidth={1.5} />
+    )
+  })}
+    </>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/ProjectPage.test.tsx final/frontend/src/room/ProjectPage.test.tsx
--- base-t1/frontend/src/room/ProjectPage.test.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/ProjectPage.test.tsx	2026-11-22 22:15:20
@@ -0,0 +1,72 @@
+import { afterEach, describe, expect, it, vi } from 'vitest'
+import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
+import { MemoryRouter, Route, Routes } from 'react-router-dom'
+import { ApiError } from '../api/client'
+import type { Project, Room } from '../api/types'
+import { rectangleRoom } from './geometry'
+
+const h = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), del: vi.fn() }))
+vi.mock('../api/client', async (orig) => ({ ...(await orig<object>()), api: h }))
+// The real view needs WebGL; the page test only checks that it is placed.
+vi.mock('./Room3D', () => ({ default: () => <div>3D view</div> }))
+
+import ProjectPage from './ProjectPage'
+import { useRoomStore } from './store'
+
+const room = rectangleRoom(4000, 3000)
+const project: Project = { schema_version: 1, id: 'p1', name: 'Test room', room, created_at: 'x', updated_at: 'x' }
+
+function wire(gap = 32) {
+  h.get.mockImplementation(async (p: string) => (p === '/api/settings' ? { units: 'cm' } : project))
+  h.put.mockImplementation(async (_p: string, b: { room: Room }) => ({ ...project, room: b.room }))
+  h.post.mockImplementation(async (p: string, b: { room: Room }) => {
+    if (p.endsWith('/validate')) return { room: b.room, issues: [], walls: [] }
+    if (p.endsWith('/reconcile')) return { room: b.room, gap_mm: gap, residuals: [] }
+    return { keepout: [], keeplow: [] }
+  })
+}
+const mount = () =>
+  render(
+    <MemoryRouter initialEntries={['/project/p1']}>
+      <Routes><Route path="/project/:id" element={<ProjectPage />} /></Routes>
+    </MemoryRouter>,
+  )
+
+afterEach(() => { cleanup(); useRoomStore.getState().reset(); vi.clearAllMocks() })
+
+describe('ProjectPage', () => {
+  it('renders the plan, shows the closure banner, and resets on unmount', async () => {
+    wire()
+    const { unmount } = mount()
+    await screen.findByTestId('plan-editor')
+    await screen.findByText(/don't meet by 3\.2 cm/)
+    expect(screen.getByText('3D view')).toBeTruthy()
+    unmount()
+    expect(useRoomStore.getState().project).toBeNull()
+  })
+
+  it('shows the red banner when autosave is blocked', async () => {
+    wire()
+    mount()
+    await screen.findByTestId('plan-editor')
+    useRoomStore.setState({ blockedReason: 'Saved by a newer version' })
+    await screen.findByText(/Autosave stopped: Saved by a newer version/)
+  })
+
+  it('shows a load error', async () => {
+    h.get.mockRejectedValue(new ApiError(404, 'Project not found'))
+    mount()
+    await screen.findByText(/Could not open this project/)
+  })
+
+  it('typing a wall length writes wall_measurements on the sketch', async () => {
+    wire()
+    mount()
+    await screen.findByTestId('plan-editor')
+    useRoomStore.getState().select({ kind: 'wall', id: 'w4' })
+    const input = (await screen.findByLabelText(/Length \(tape measure\)/)) as HTMLInputElement
+    fireEvent.change(input, { target: { value: '303.2' } })
+    fireEvent.blur(input)
+    await waitFor(() => expect(useRoomStore.getState().project!.room.wall_measurements).toEqual({ w4: 3032 }))
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/ProjectPage.tsx final/frontend/src/room/ProjectPage.tsx
--- base-t1/frontend/src/room/ProjectPage.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/ProjectPage.tsx	2026-11-22 22:15:04
@@ -0,0 +1,144 @@
+import { lazy, Suspense, useEffect, useState } from 'react'
+import { useParams } from 'react-router-dom'
+import ClosureBanner from './ClosureBanner'
+import DiagonalPanel from './panels/DiagonalPanel'
+import CeilingPanel from './panels/CeilingPanel'
+import OpeningsPanel from './panels/OpeningsPanel'
+import SurfacesPanel from './panels/SurfacesPanel'
+import WallPanel from './panels/WallPanel'
+import PlanEditor, { type Tool } from './PlanEditor'
+import { rectangleRoom } from './geometry'
+import { areAdjacent, hasContent, roomFromCorners } from './roomEdit'
+import { useRoomStore } from './store'
+import { LengthParseError, parseLength } from './units'
+
+// Loaded on demand so three.js stays out of the main bundle.
+const Room3D = lazy(() => import('./Room3D'))
+
+export default function ProjectPage() {
+  const { id } = useParams()
+  const s = useRoomStore()
+  const [tool, setTool] = useState<Tool>('select')
+  const [picked, setPicked] = useState<string[]>([])
+  const [showRect, setShowRect] = useState(false)
+  const [w, setW] = useState('')
+  const [l, setL] = useState('')
+  const [fitSignal, setFitSignal] = useState(0)
+  const [diagMsg, setDiagMsg] = useState<string | null>(null)
+  const [rectErr, setRectErr] = useState<string | null>(null)
+
+  useEffect(() => {
+    if (id) void useRoomStore.getState().load(id)
+    return () => useRoomStore.getState().reset()
+  }, [id])
+
+  const sketch = s.project?.room
+  const changeTool = (t: Tool) => {
+    setTool(t)
+    setPicked([])
+    setDiagMsg(null)
+  }
+
+  const makeRect = () => {
+    if (!sketch) return
+    try {
+      const width = parseLength(w, s.unit)
+      const length = parseLength(l, s.unit)
+      if (hasContent(sketch) && !window.confirm('Replace the room? Your measurements, doors, windows and other items will be removed.')) return
+      const r = rectangleRoom(width, length)
+      s.setRoom(roomFromCorners(sketch, r.walls.map((x) => x.start)))
+      s.select(null)
+      setFitSignal((n) => n + 1)
+      setShowRect(false)
+      setRectErr(null)
+    } catch (e) {
+      setRectErr(e instanceof LengthParseError ? e.message : String(e))
+    }
+  }
+
+  if (s.loadError) return <p className="form-error">Could not open this project: {s.loadError}</p>
+  if (!s.project || !sketch) return <p>Loading…</p>
+
+  return (
+    <div className="project-page">
+      {s.blockedReason && (
+        <div className="blocked-banner" role="alert">
+          Autosave stopped: {s.blockedReason}
+        </div>
+      )}
+      {s.saveError && <div className="warn-banner" role="alert">Not saved: {s.saveError}</div>}
+      {s.computeError && (
+        <div className="warn-banner" role="alert">Could not update the room (results may be out of date): {s.computeError}</div>
+      )}
+
+      <div className="toolbar">
+        <strong>{s.project.name}</strong>
+        <button aria-pressed={tool === 'select'} onClick={() => changeTool('select')}>Select</button>
+        <button aria-pressed={tool === 'draw'} onClick={() => changeTool('draw')}>Draw room</button>
+        <button aria-pressed={showRect} onClick={() => setShowRect(!showRect)}>Rectangle room</button>
+        <button onClick={() => setFitSignal((n) => n + 1)}>Fit</button>
+        <label>Units{' '}
+          <select value={s.unit} onChange={(e) => s.setUnit(e.target.value as 'cm' | 'in')}>
+            <option value="cm">cm</option>
+            <option value="in">inches</option>
+          </select>
+        </label>
+        {tool === 'draw' && <span>Click corners; click the first corner to close; Shift turns off angle snap; Esc cancels.</span>}
+        {tool === 'beam' && <span>Click the beam's start and end points; Esc cancels.</span>}
+        {tool === 'absorb' && <span>Click the wall that should absorb the gap.</span>}
+      </div>
+      {showRect && (
+        <div className="form-actions">
+          <input aria-label="Width" placeholder="Width" value={w} onChange={(e) => setW(e.target.value)} />
+          ×
+          <input aria-label="Length" placeholder="Length" value={l} onChange={(e) => setL(e.target.value)} />
+          <button onClick={makeRect}>Create</button>
+          {rectErr && <span className="form-error">{rectErr}</span>}
+        </div>
+      )}
+
+      <ClosureBanner
+        gapMm={s.gapMm}
+        residuals={s.residuals}
+        unit={s.unit}
+        wallIds={sketch.walls.map((x) => x.id)}
+        closureWallId={sketch.closure_wall_id}
+        onChooseAbsorb={() => changeTool('absorb')}
+        onAddDiagonal={() => changeTool('diagonal')}
+      />
+
+      <div className="project-layout">
+        <PlanEditor
+          tool={tool}
+          onToolChange={changeTool}
+          diagPicked={picked}
+          fitSignal={fitSignal}
+          onCornerPicked={(cid) => {
+            if (picked.length === 1 && areAdjacent(sketch, picked[0], cid)) {
+              setDiagMsg('Those corners share a wall. Pick two corners that are not next to each other.')
+              return
+            }
+            setDiagMsg(null)
+            setPicked((p) => (p.length >= 2 || p.includes(cid) ? p : [...p, cid]))
+          }}
+        />
+        <Suspense fallback={<div className="view3d"><div className="view3d-bar"><span>3D view</span></div></div>}>
+          <Room3D />
+        </Suspense>
+        <aside className="side-panels">
+          <WallPanel />
+          <OpeningsPanel />
+          <DiagonalPanel active={tool === 'diagonal'} picked={picked} message={diagMsg} onStart={() => changeTool('diagonal')} onDone={() => changeTool('select')} />
+          {s.issues.length > 0 && (
+            <section>
+              <h3>Issues</h3>
+              <ul>{s.issues.map((i, k) => <li key={k}>{i.message}</li>)}</ul>
+            </section>
+          )}
+          <CeilingPanel onBeamTool={() => changeTool('beam')} />
+          <SurfacesPanel />
+        </aside>
+      </div>
+    </div>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/Room3D.tsx final/frontend/src/room/Room3D.tsx
--- base-t1/frontend/src/room/Room3D.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/Room3D.tsx	2026-11-22 22:15:04
@@ -0,0 +1,117 @@
+import { Component, useEffect, useMemo, useState, type ReactNode } from 'react'
+import { Canvas } from '@react-three/fiber'
+import { OrbitControls } from '@react-three/drei'
+import { BufferAttribute, BufferGeometry, DoubleSide, FrontSide } from 'three'
+import type { Room } from '../api/types'
+import { buildRoomMesh, type MeshData } from './buildRoomMesh'
+import { useRoomStore } from './store'
+
+function toGeometry(m: MeshData): BufferGeometry {
+  const g = new BufferGeometry()
+  g.setAttribute('position', new BufferAttribute(m.positions, 3))
+  g.setIndex(new BufferAttribute(m.indices, 1))
+  g.computeVertexNormals()
+  return g
+}
+
+function Scene({ room, showCeiling }: { room: Room; showCeiling: boolean }) {
+  const mesh = useMemo(() => buildRoomMesh(room), [room])
+  const geo = useMemo(
+    () => ({
+      floor: toGeometry(mesh.floor),
+      ceiling: toGeometry(mesh.ceiling),
+      walls: mesh.walls.map((w) => ({ id: w.wallId, g: toGeometry(w) })),
+    }),
+    [mesh],
+  )
+  useEffect(
+    () => () => [geo.floor, geo.ceiling, ...geo.walls.map((w) => w.g)].forEach((g) => g.dispose()),
+    [geo],
+  )
+  const s = room.surfaces
+  return (
+    <>
+      <ambientLight intensity={0.65} />
+      <directionalLight position={[6, 12, 8]} intensity={0.9} />
+      <mesh geometry={geo.floor}>
+        <meshStandardMaterial color={s.floor_color} side={FrontSide} flatShading />
+      </mesh>
+      {/* Wall faces point into the room, so walls nearest the camera are culled (dollhouse view). */}
+      {geo.walls.map((w) => (
+        <mesh key={w.id} geometry={w.g}>
+          <meshStandardMaterial color={s.wall_color} side={FrontSide} flatShading />
+        </mesh>
+      ))}
+      {showCeiling && (
+        <mesh geometry={geo.ceiling}>
+          <meshStandardMaterial color={s.ceiling_color} side={DoubleSide} flatShading />
+        </mesh>
+      )}
+      {mesh.beams.map((b, k) => (
+        <mesh key={k} position={b.center} rotation={[0, b.rotationY, 0]}>
+          <boxGeometry args={b.size} />
+          <meshStandardMaterial color={s.ceiling_color} flatShading />
+        </mesh>
+      ))}
+    </>
+  )
+}
+
+/** Keeps the rest of the page usable if WebGL is unavailable. */
+class GlBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
+  state = { failed: false }
+  static getDerivedStateFromError() {
+    return { failed: true }
+  }
+  render() {
+    return this.state.failed ? <p className="view3d-msg">The 3D view could not start (WebGL unavailable).</p> : this.props.children
+  }
+}
+
+/** Initial camera framing the room from above one corner; fixed afterwards so edits don't move it. */
+function initialView(room: Room) {
+  const xs = room.walls.map((w) => w.start.x / 1000)
+  const ys = room.walls.map((w) => w.start.y / 1000)
+  const [x0, x1] = xs.length ? [Math.min(...xs), Math.max(...xs)] : [0, 0]
+  const [y0, y1] = ys.length ? [Math.min(...ys), Math.max(...ys)] : [0, 0]
+  const h = room.ceiling_height / 1000
+  const span = Math.max(x1 - x0, y1 - y0, 2)
+  const target: [number, number, number] = [(x0 + x1) / 2, h / 3, -(y0 + y1) / 2]
+  const position: [number, number, number] = [target[0] + span * 0.8, h + span * 1.1, target[2] + span * 1.2]
+  return { target, position }
+}
+
+function View3DFrame({ children }: { children?: ReactNode }) {
+  return (
+    <div className="view3d">
+      <div className="view3d-bar"><span>3D view</span></div>
+      {children}
+    </div>
+  )
+}
+
+export default function Room3D() {
+  const room = useRoomStore((s) => s.exact ?? s.project?.room ?? null)
+  const [showCeiling, setShowCeiling] = useState(false)
+  const [view] = useState(() => (room ? initialView(room) : null))
+  if (!room || !view) return <View3DFrame />
+  if (typeof ResizeObserver === 'undefined') {
+    return <View3DFrame><p className="view3d-msg">The 3D view needs a newer browser.</p></View3DFrame>
+  }
+  return (
+    <div className="view3d">
+      <div className="view3d-bar">
+        <span>3D view</span>
+        <label>
+          <input type="checkbox" checked={showCeiling} onChange={(e) => setShowCeiling(e.target.checked)} /> Show ceiling
+        </label>
+      </div>
+      <GlBoundary>
+        <Canvas camera={{ position: view.position, fov: 45, near: 0.05, far: 500 }}>
+          <Scene room={room} showCeiling={showCeiling} />
+          <OrbitControls target={view.target} makeDefault />
+        </Canvas>
+      </GlBoundary>
+    </div>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/buildRoomMesh.test.ts final/frontend/src/room/buildRoomMesh.test.ts
--- base-t1/frontend/src/room/buildRoomMesh.test.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/buildRoomMesh.test.ts	2026-11-22 22:12:41
@@ -0,0 +1,98 @@
+import { describe, expect, it } from 'vitest'
+import type { Room } from '../api/types'
+import { buildRoomMesh } from './buildRoomMesh'
+import { heightAt, rectangleRoom } from './geometry'
+
+type Tri = [number, number, number][]
+
+function triangles(positions: Float32Array, indices: Uint32Array): Tri[] {
+  const out: Tri[] = []
+  const v = (i: number): [number, number, number] => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]]
+  for (let k = 0; k < indices.length; k += 3) out.push([v(indices[k]), v(indices[k + 1]), v(indices[k + 2])])
+  return out
+}
+
+function area([a, b, c]: Tri): number {
+  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
+  const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
+  return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2
+}
+
+/** Area of the wall's triangles lying in the interior face plane z = 0 (w1 runs along plan y = 0). */
+function w1InteriorArea(room: Room): number {
+  const w1 = buildRoomMesh(room).walls.find((w) => w.wallId === 'w1')!
+  return triangles(w1.positions, w1.indices)
+    .filter((t) => t.every((p) => Math.abs(p[2]) < 1e-6))
+    .reduce((s, t) => s + area(t), 0)
+}
+
+function sloped(): Room {
+  const r = rectangleRoom(4000, 3000)
+  r.slopes = [{ id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 45 }]
+  return r
+}
+
+describe('buildRoomMesh', () => {
+  it('floor area matches polygon', () => {
+    const { floor } = buildRoomMesh(rectangleRoom(4000, 3000))
+    const total = triangles(floor.positions, floor.indices).reduce((s, t) => s + area(t), 0)
+    expect(Math.abs(total - 12.0)).toBeLessThan(0.001)
+  })
+
+  it('wall count equals walls', () => {
+    const r = rectangleRoom(4000, 3000)
+    expect(buildRoomMesh(r).walls.map((w) => w.wallId)).toEqual(r.walls.map((w) => w.id))
+  })
+
+  it('door makes a hole', () => {
+    const plain = rectangleRoom(4000, 3000)
+    const withDoor = rectangleRoom(4000, 3000)
+    withDoor.doors = [{ id: 'd1', wall_id: 'w1', offset: 1000, width: 800, height: 2000, hinge: 'start', swing: 'in' }]
+    const before = w1InteriorArea(plain)
+    expect(Math.abs(before - 10.0)).toBeLessThan(0.001)
+    const reduction = before - w1InteriorArea(withDoor)
+    expect(Math.abs(reduction - 0.8 * 2.0)).toBeLessThan(0.016)
+  })
+
+  it('wall top follows slope', () => {
+    const r = sloped()
+    const mesh = buildRoomMesh(r)
+    const n = r.walls.length
+    for (const wm of mesh.walls) {
+      const i = r.walls.findIndex((w) => w.id === wm.wallId)
+      const a = r.walls[i].start
+      const b = r.walls[(i + 1) % n].start
+      const len = Math.hypot(b.x - a.x, b.y - a.y)
+      const tops: number[] = []
+      for (let k = 0; k < wm.positions.length; k += 3) {
+        const x = wm.positions[k] * 1000
+        const y = wm.positions[k + 1]
+        const py = -wm.positions[k + 2] * 1000
+        const dist = Math.abs((x - a.x) * (b.y - a.y) - (py - a.y) * (b.x - a.x)) / len
+        if (dist > 0.01 || y < 1e-6) continue // only the top edge of the interior face
+        expect(y).toBeCloseTo(heightAt(r, x, py) / 1000, 3)
+        tops.push(y)
+      }
+      expect(tops.length).toBeGreaterThan(0)
+      if (wm.wallId === 'w1') tops.forEach((y) => expect(y).toBeCloseTo(1.0, 3))
+      if (wm.wallId === 'w3') tops.forEach((y) => expect(y).toBeCloseTo(Math.min(2.5, 1.0 + 3.0), 3))
+    }
+  })
+
+  it('ceiling vertices match heightAt', () => {
+    const r = sloped()
+    r.beams = [{ id: 'b1', start: { x: 0, y: 2000 }, end: { x: 4000, y: 2000 }, width: 200, drop: 300 }]
+    const { ceiling } = buildRoomMesh(r)
+    const count = ceiling.positions.length / 3
+    expect(count).toBeGreaterThanOrEqual(17 * 13) // subdivided on the 250 mm grid
+    for (let k = 0; k < ceiling.positions.length; k += 3) {
+      const x = ceiling.positions[k] * 1000
+      const py = -ceiling.positions[k + 2] * 1000
+      expect(Math.abs(ceiling.positions[k + 1] - heightAt(r, x, py) / 1000)).toBeLessThan(0.001)
+    }
+    const projected = triangles(ceiling.positions, ceiling.indices)
+      .map((t) => t.map((p) => [p[0], 0, p[2]] as [number, number, number]) as Tri)
+      .reduce((s, t) => s + area(t), 0)
+    expect(Math.abs(projected - 12.0)).toBeLessThan(0.001)
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/buildRoomMesh.ts final/frontend/src/room/buildRoomMesh.ts
--- base-t1/frontend/src/room/buildRoomMesh.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/buildRoomMesh.ts	2026-11-22 22:13:52
@@ -0,0 +1,237 @@
+import { ShapeUtils, Vector2 } from 'three'
+import type { Point, Room } from '../api/types'
+import { heightAt } from './geometry'
+
+/**
+ * Pure (no WebGL) mesh data for the 3D view. Meters, y up: plan (x, y) at height h
+ * maps to three (x/1000, h/1000, -y/1000).
+ */
+export interface MeshData {
+  positions: Float32Array
+  indices: Uint32Array
+}
+export interface WallMesh extends MeshData {
+  wallId: string
+}
+/** A box: `size` is [length along the beam, drop, width] on the box's local x, y, z axes. */
+export interface BeamBox {
+  center: [number, number, number]
+  size: [number, number, number]
+  rotationY: number
+}
+export interface RoomMesh {
+  floor: MeshData
+  walls: WallMesh[]
+  ceiling: MeshData
+  beams: BeamBox[]
+}
+
+type V3 = [number, number, number]
+const UP: V3 = [0, 1, 0]
+const DOWN: V3 = [0, -1, 0]
+const DEFAULT_GRID_MM = 250
+
+const toThree = (x: number, y: number, h: number): V3 => [x / 1000, h / 1000, -y / 1000]
+/** A horizontal plan direction as a three.js direction. */
+const planDir = (dx: number, dy: number): V3 => [dx, 0, -dy]
+
+/** Collects triangles, winding each one so its normal points along `facing`. */
+class Builder {
+  private pos: number[] = []
+  private idx: number[] = []
+  private keys = new Map<string, number>()
+
+  vertex(p: V3): number {
+    this.pos.push(p[0], p[1], p[2])
+    return this.pos.length / 3 - 1
+  }
+
+  /** Reuses a vertex already added under the same key. */
+  shared(key: string, make: () => V3): number {
+    let i = this.keys.get(key)
+    if (i === undefined) this.keys.set(key, (i = this.vertex(make())))
+    return i
+  }
+
+  tri(a: number, b: number, c: number, facing: V3) {
+    const p = this.pos
+    const u = [p[3 * b] - p[3 * a], p[3 * b + 1] - p[3 * a + 1], p[3 * b + 2] - p[3 * a + 2]]
+    const w = [p[3 * c] - p[3 * a], p[3 * c + 1] - p[3 * a + 1], p[3 * c + 2] - p[3 * a + 2]]
+    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
+    const dot = n[0] * facing[0] + n[1] * facing[1] + n[2] * facing[2]
+    if (dot < 0) this.idx.push(a, c, b)
+    else this.idx.push(a, b, c)
+  }
+
+  done(): MeshData {
+    return { positions: new Float32Array(this.pos), indices: new Uint32Array(this.idx) }
+  }
+}
+
+const empty = (): MeshData => ({ positions: new Float32Array(0), indices: new Uint32Array(0) })
+
+function buildFloor(poly: Point[]): MeshData {
+  const b = new Builder()
+  const ids = poly.map((p) => b.vertex(toThree(p.x, p.y, 0)))
+  const faces = ShapeUtils.triangulateShape(poly.map((p) => new Vector2(p.x, p.y)), [])
+  for (const [i, j, k] of faces) b.tri(ids[i], ids[j], ids[k], UP)
+  return b.done()
+}
+
+interface Rect { u0: number; u1: number; v0: number; v1: number }
+
+/**
+ * Wall i as a closed slab: the interior face (on the polygon edge) extruded outward by the
+ * thickness. Wall-local 2D: u along the wall (0..len), v up. Doors are notches in the outline,
+ * windows are holes. Both vertical faces wind to face the room, so from outside the nearest
+ * walls are back-facing and disappear (dollhouse view).
+ */
+function buildWall(room: Room, i: number, grid: number): WallMesh | null {
+  const n = room.walls.length
+  const wall = room.walls[i]
+  const a = wall.start
+  const end = room.walls[(i + 1) % n].start
+  const len = Math.hypot(end.x - a.x, end.y - a.y)
+  if (len < 2) return null
+  const dx = (end.x - a.x) / len
+  const dy = (end.y - a.y) / len
+  const [ox, oy] = [dy, -dx] // outward = right-hand side of travel (CCW polygon)
+  const t = Math.max(1, wall.thickness)
+
+  const us: number[] = []
+  for (let u = 0; u < len - 0.5; u += grid) us.push(u)
+  us.push(len)
+  const tops = us.map((u) => Math.max(1, heightAt(room, a.x + u * dx, a.y + u * dy)))
+  const topAt = (u: number) => {
+    const k = Math.min(us.length - 2, Math.max(0, us.findIndex((x) => x > u) - 1))
+    const f = (u - us[k]) / (us[k + 1] - us[k])
+    return tops[k] + f * (tops[k + 1] - tops[k])
+  }
+  const minTop = (u0: number, u1: number) =>
+    Math.min(topAt(u0), topAt(u1), ...tops.filter((_, k) => us[k] > u0 && us[k] < u1))
+
+  // Openings, clamped inside the wall; anything invalid or overlapping is skipped.
+  const accepted: Rect[] = []
+  const fit = (offset: number, width: number, v0: number, v1: number): Rect | null => {
+    const u0 = Math.min(Math.max(offset, 1), len - 1)
+    const u1 = Math.min(Math.max(offset + width, 1), len - 1)
+    if (u1 - u0 < 1) return null
+    const r = { u0, u1, v0, v1: Math.min(v1, minTop(u0, u1) - 1) }
+    if (r.v1 - r.v0 < 1) return null
+    const clash = accepted.some((o) => r.u0 < o.u1 + 1 && r.u1 > o.u0 - 1 && r.v0 < o.v1 + 1 && r.v1 > o.v0 - 1)
+    if (clash) return null
+    accepted.push(r)
+    return r
+  }
+  const doors = room.doors
+    .filter((d) => d.wall_id === wall.id)
+    .sort((p, q) => p.offset - q.offset)
+    .map((d) => fit(d.offset, d.width, 0, d.height))
+    .filter((r): r is Rect => r !== null)
+    .sort((p, q) => p.u0 - q.u0)
+  const windows = room.windows
+    .filter((w) => w.wall_id === wall.id)
+    .map((w) => fit(w.offset, w.width, Math.max(1, w.sill_height), w.sill_height + w.height))
+    .filter((r): r is Rect => r !== null)
+
+  const contour: Vector2[] = [new Vector2(0, 0)] // counter-clockwise
+  for (const d of doors) contour.push(new Vector2(d.u0, 0), new Vector2(d.u0, d.v1), new Vector2(d.u1, d.v1), new Vector2(d.u1, 0))
+  contour.push(new Vector2(len, 0))
+  for (let k = us.length - 1; k >= 0; k--) contour.push(new Vector2(us[k], tops[k]))
+  const holes = windows.map((r) => [
+    new Vector2(r.u0, r.v0), new Vector2(r.u0, r.v1), new Vector2(r.u1, r.v1), new Vector2(r.u1, r.v0),
+  ]) // clockwise
+  const loops = [contour, ...holes]
+
+  const b = new Builder()
+  const at = (p: Vector2, w: number) => b.vertex(toThree(a.x + p.x * dx + w * ox, a.y + p.x * dy + w * oy, p.y))
+  const inward = planDir(-ox, -oy)
+  const faces = ShapeUtils.triangulateShape(contour.slice(), holes.map((h) => h.slice()))
+  const flat = loops.flat()
+  for (const w of [0, t]) {
+    const ids = flat.map((p) => at(p, w))
+    for (const [x, y, z] of faces) b.tri(ids[x], ids[y], ids[z], inward)
+  }
+  // Edges (top, bottom, ends, reveals): each faces away from the wall material.
+  const along = planDir(dx, dy)
+  for (const loop of loops) {
+    for (let k = 0; k < loop.length; k++) {
+      const p = loop[k]
+      const q = loop[(k + 1) % loop.length]
+      const [nu, nv] = [q.y - p.y, -(q.x - p.x)]
+      const facing: V3 = [nu * along[0], nv, nu * along[2]]
+      const p0 = at(p, 0), q0 = at(q, 0), q1 = at(q, t), p1 = at(p, t)
+      b.tri(p0, q0, q1, facing)
+      b.tri(p0, q1, p1, facing)
+    }
+  }
+  return { wallId: wall.id, ...b.done() }
+}
+
+/** Sutherland–Hodgman clip of a polygon against one axis-aligned half-plane. */
+function clip(poly: Point[], axis: 'x' | 'y', limit: number, keepBelow: boolean): Point[] {
+  const inside = (p: Point) => (keepBelow ? p[axis] <= limit : p[axis] >= limit)
+  const out: Point[] = []
+  for (let k = 0; k < poly.length; k++) {
+    const p = poly[k]
+    const q = poly[(k + 1) % poly.length]
+    if (inside(p)) out.push(p)
+    if (inside(p) !== inside(q)) {
+      const f = (limit - p[axis]) / (q[axis] - p[axis])
+      out.push({ x: p.x + f * (q.x - p.x), y: p.y + f * (q.y - p.y) })
+    }
+  }
+  return out
+}
+
+/**
+ * The floor polygon cut into grid cells, each piece triangulated, every vertex at heightAt.
+ * Pieces in neighbouring cells share their boundary vertices, so the surface has no cracks.
+ */
+function buildCeiling(room: Room, poly: Point[], grid: number): MeshData {
+  const b = new Builder()
+  const xs = poly.map((p) => p.x)
+  const ys = poly.map((p) => p.y)
+  const vertex = (p: Point) =>
+    b.shared(`${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`, () => toThree(p.x, p.y, heightAt(room, p.x, p.y)))
+  for (let x0 = Math.floor(Math.min(...xs) / grid) * grid; x0 < Math.max(...xs); x0 += grid) {
+    for (let y0 = Math.floor(Math.min(...ys) / grid) * grid; y0 < Math.max(...ys); y0 += grid) {
+      let piece = clip(poly, 'x', x0, false)
+      piece = clip(piece, 'x', x0 + grid, true)
+      piece = clip(piece, 'y', y0, false)
+      piece = clip(piece, 'y', y0 + grid, true)
+      piece = piece.filter((p, k) => {
+        const q = piece[(k + 1) % piece.length]
+        return Math.abs(p.x - q.x) > 1e-6 || Math.abs(p.y - q.y) > 1e-6
+      })
+      if (piece.length < 3) continue
+      const pts = piece.map((p) => new Vector2(p.x, p.y))
+      if (Math.abs(ShapeUtils.area(pts)) < 1e-3) continue
+      const ids = piece.map(vertex)
+      for (const [i, j, k] of ShapeUtils.triangulateShape(pts, [])) b.tri(ids[i], ids[j], ids[k], DOWN)
+    }
+  }
+  return b.done()
+}
+
+function buildBeams(room: Room): BeamBox[] {
+  return room.beams
+    .filter((bm) => bm.drop > 0 && bm.width > 0 && Math.hypot(bm.end.x - bm.start.x, bm.end.y - bm.start.y) > 0)
+    .map((bm) => {
+      const dx = bm.end.x - bm.start.x
+      const dy = bm.end.y - bm.start.y
+      return {
+        center: toThree((bm.start.x + bm.end.x) / 2, (bm.start.y + bm.end.y) / 2, room.ceiling_height - bm.drop / 2),
+        size: [Math.hypot(dx, dy) / 1000, bm.drop / 1000, bm.width / 1000],
+        rotationY: Math.atan2(dy, dx),
+      }
+    })
+}
+
+export function buildRoomMesh(room: Room, opts: { ceilingGridMm?: number } = {}): RoomMesh {
+  const grid = opts.ceilingGridMm && opts.ceilingGridMm > 0 ? opts.ceilingGridMm : DEFAULT_GRID_MM
+  const poly = room.walls.map((w) => w.start)
+  if (poly.length < 3) return { floor: empty(), walls: [], ceiling: empty(), beams: [] }
+  const walls = room.walls.map((_, i) => buildWall(room, i, grid)).filter((w): w is WallMesh => w !== null)
+  return { floor: buildFloor(poly), walls, ceiling: buildCeiling(room, poly, grid), beams: buildBeams(room) }
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/geometry.test.ts final/frontend/src/room/geometry.test.ts
--- base-t1/frontend/src/room/geometry.test.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/geometry.test.ts	2026-11-22 20:32:30
@@ -0,0 +1,60 @@
+import { describe, expect, it } from 'vitest'
+import cases from '../../../shared/fixtures/height_cases.json'
+import { heightAt, rectangleRoom, snapPoint, wallLength, wallSegment } from './geometry'
+import type { Room } from '../api/types'
+
+describe('rectangleRoom', () => {
+  it('matches the backend default', () => {
+    const r = rectangleRoom(4000, 3000)
+    expect(r.walls.map((w) => [w.id, w.start.x, w.start.y, w.thickness])).toEqual([
+      ['w1', 0, 0, 100],
+      ['w2', 4000, 0, 100],
+      ['w3', 4000, 3000, 100],
+      ['w4', 0, 3000, 100],
+    ])
+    expect(r.ceiling_height).toBe(2500)
+    expect(r.doors).toEqual([])
+    expect(r.surfaces.wall_color).toBe('#F2F0EB')
+  })
+})
+
+describe('wall helpers', () => {
+  const r = rectangleRoom(4000, 3000)
+  it('wallLength / wallSegment wrap around', () => {
+    expect(wallLength(r, 'w1')).toBe(4000)
+    expect(wallLength(r, 'w4')).toBe(3000)
+    expect(wallSegment(r, 'w4')).toEqual([{ x: 0, y: 3000 }, { x: 0, y: 0 }])
+  })
+  it('throws on unknown wall', () => {
+    expect(() => wallLength(r, 'nope')).toThrow()
+  })
+})
+
+describe('snapPoint', () => {
+  const on = { angleSnap: true, gridMm: 10 }
+  it('snaps near-horizontal to horizontal', () => {
+    expect(snapPoint({ x: 1000, y: 0 }, { x: 2000, y: 30 }, on)).toEqual({ x: 2000, y: 0 })
+  })
+  it('snaps near-diagonal to 45 degrees', () => {
+    const p = snapPoint({ x: 0, y: 0 }, { x: 1000, y: 980 }, on)
+    expect(p.x).toBe(p.y)
+  })
+  it('projects the cursor onto the snapped axis instead of using the hypotenuse', () => {
+    expect(snapPoint({ x: 1000, y: 0 }, { x: 2000, y: 400 }, on)).toEqual({ x: 2000, y: 0 })
+  })
+  it('without angle snap only rounds to the grid', () => {
+    expect(snapPoint({ x: 0, y: 0 }, { x: 1003, y: 487 }, { angleSnap: false, gridMm: 10 })).toEqual({ x: 1000, y: 490 })
+  })
+  it('returns the previous point for a zero-length move', () => {
+    expect(snapPoint({ x: 5, y: 5 }, { x: 5, y: 5 }, on)).toEqual({ x: 5, y: 5 })
+  })
+})
+
+describe('heightAt fixtures', () => {
+  for (const c of cases as { name: string; room: unknown; x: number; y: number; expected: number }[]) {
+    it(c.name, () => {
+      const room = { doors: [], windows: [], slopes: [], beams: [], ...(c.room as object) } as unknown as Room
+      expect(Math.abs(heightAt(room, c.x, c.y) - c.expected)).toBeLessThanOrEqual(0.5)
+    })
+  }
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/geometry.ts final/frontend/src/room/geometry.ts
--- base-t1/frontend/src/room/geometry.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/geometry.ts	2026-11-22 22:05:44
@@ -0,0 +1,110 @@
+import type { Point, Room } from '../api/types'
+
+function wallIndex(room: Room, wallId: string): number {
+  const i = room.walls.findIndex((w) => w.id === wallId)
+  if (i < 0) throw new Error(`Unknown wall ${wallId}`)
+  return i
+}
+
+/** Wall i runs from walls[i].start to walls[(i+1) % n].start. */
+export function wallSegment(room: Room, wallId: string): [Point, Point] {
+  const i = wallIndex(room, wallId)
+  return [room.walls[i].start, room.walls[(i + 1) % room.walls.length].start]
+}
+
+export function wallLength(room: Room, wallId: string): number {
+  const [a, b] = wallSegment(room, wallId)
+  return Math.hypot(b.x - a.x, b.y - a.y)
+}
+
+/** Same ids, order and defaults as the backend's new-project room. */
+export function rectangleRoom(widthMm: number, lengthMm: number): Room {
+  const corners: [number, number][] = [
+    [0, 0],
+    [widthMm, 0],
+    [widthMm, lengthMm],
+    [0, lengthMm],
+  ]
+  return {
+    walls: corners.map(([x, y], i) => ({ id: `w${i + 1}`, start: { x, y }, thickness: 100 })),
+    ceiling_height: 2500,
+    doors: [],
+    windows: [],
+    slopes: [],
+    beams: [],
+    surfaces: {
+      wall_color: '#F2F0EB',
+      floor_material: 'wood',
+      floor_color: '#B08B5E',
+      ceiling_color: '#FFFFFF',
+    },
+    wall_measurements: {},
+    diagonals: [],
+    closure_wall_id: null,
+  }
+}
+
+const roundTo = (v: number, step: number) => (step > 0 ? Math.round(v / step) * step : Math.round(v))
+
+/**
+ * Snap a drawn point. With angleSnap the segment prev->raw is forced to the nearest
+ * multiple of 45 degrees (length kept); axis-aligned results keep the other coordinate
+ * exactly. Always rounds to the grid.
+ */
+export function snapPoint(
+  prev: Point,
+  raw: Point,
+  opts: { angleSnap: boolean; gridMm: number },
+): Point {
+  if (!opts.angleSnap) return { x: roundTo(raw.x, opts.gridMm), y: roundTo(raw.y, opts.gridMm) }
+  const dx = raw.x - prev.x
+  const dy = raw.y - prev.y
+  const len = Math.hypot(dx, dy)
+  if (len === 0) return { ...prev }
+  const k = Math.round(Math.atan2(dy, dx) / (Math.PI / 4))
+  const sx = Math.sign(Math.round(Math.cos((k * Math.PI) / 4) * 1e6))
+  const sy = Math.sign(Math.round(Math.sin((k * Math.PI) / 4) * 1e6))
+  // Project the cursor onto the snapped ray so the point never runs ahead of it.
+  const proj = (dx * sx + dy * sy) / Math.hypot(sx, sy)
+  if (sx !== 0 && sy !== 0) {
+    const c = roundTo(proj / Math.SQRT2, opts.gridMm)
+    return { x: prev.x + sx * c, y: prev.y + sy * c }
+  }
+  const c = roundTo(proj, opts.gridMm)
+  return { x: prev.x + sx * c, y: prev.y + sy * c }
+}
+
+export function distToSegment(px: number, py: number, a: Point, b: Point): number {
+  const dx = b.x - a.x
+  const dy = b.y - a.y
+  const len2 = dx * dx + dy * dy
+  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2))
+  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
+}
+
+/** Port of backend height_at (counter-clockwise room). */
+export function heightAt(room: Room, x: number, y: number): number {
+  let h = room.ceiling_height
+  const n = room.walls.length
+  for (const s of room.slopes) {
+    const i = room.walls.findIndex((w) => w.id === s.wall_id)
+    if (i < 0) continue
+    const a = room.walls[i].start
+    const b = room.walls[(i + 1) % n].start
+    const length = Math.hypot(b.x - a.x, b.y - a.y)
+    if (length === 0) continue
+    const ux = (b.x - a.x) / length
+    const uy = (b.y - a.y) / length
+    const t = (x - a.x) * ux + (y - a.y) * uy
+    let d = (x - a.x) * -uy + (y - a.y) * ux
+    if (t < 0 || t > length || d < -1) continue
+    d = Math.max(0, d)
+    h = Math.min(h, s.knee_height + d * Math.tan((s.angle_deg * Math.PI) / 180))
+  }
+  for (const b of room.beams) {
+    if (distToSegment(x, y, b.start, b.end) <= b.width / 2) {
+      h = Math.min(h, room.ceiling_height - b.drop)
+    }
+  }
+  return h
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/openings.ts final/frontend/src/room/openings.ts
--- base-t1/frontend/src/room/openings.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/openings.ts	2026-11-22 22:17:15
@@ -0,0 +1,69 @@
+import type { Beam, CeilingSlope, Door, Point, Room, Window } from '../api/types'
+import { wallLength } from './geometry'
+
+export type OpeningKind = 'door' | 'window'
+
+const freshId = (taken: string[], prefix: string) => {
+  let n = taken.length + 1
+  while (taken.includes(`${prefix}${n}`)) n++
+  return `${prefix}${n}`
+}
+const allIds = (r: Room) => [...r.doors, ...r.windows, ...r.slopes, ...r.beams, ...r.diagonals].map((x) => x.id)
+
+/** Add a door (width 800) or window (width 1000) centered on a wall of the given length. Returns the room and new id. */
+export function addOpening(room: Room, kind: OpeningKind, wallId: string, wallLen: number): { room: Room; id: string } | null {
+  const id = freshId(allIds(room), kind === 'door' ? 'd' : 'win')
+  const width = kind === 'door' ? 800 : 1000
+  if (wallLen < width) return null
+  const offset = Math.round((wallLen - width) / 2)
+  if (kind === 'door') {
+    const d: Door = { id, wall_id: wallId, offset, width, height: 2000, hinge: 'start', swing: 'in' }
+    return { room: { ...room, doors: [...room.doors, d] }, id }
+  }
+  const w: Window = { id, wall_id: wallId, offset, width, sill_height: 900, height: 1200 }
+  return { room: { ...room, windows: [...room.windows, w] }, id }
+}
+
+export function updateOpening(room: Room, kind: OpeningKind, id: string, patch: Partial<Door & Window>): Room {
+  const up = <T extends { id: string }>(xs: T[]) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x))
+  return kind === 'door' ? { ...room, doors: up(room.doors) } : { ...room, windows: up(room.windows) }
+}
+
+/** Slide an opening along its wall, clamped to [0, wallLen - width]. */
+export function slideOpening(room: Room, kind: OpeningKind, id: string, offset: number): Room {
+  const o = (kind === 'door' ? room.doors : room.windows).find((x) => x.id === id)
+  if (!o) return room
+  const max = Math.max(0, wallLength(room, o.wall_id) - o.width)
+  return updateOpening(room, kind, id, { offset: Math.min(max, Math.max(0, Math.round(offset))) })
+}
+
+export function removeOpening(room: Room, kind: OpeningKind, id: string): Room {
+  return kind === 'door'
+    ? { ...room, doors: room.doors.filter((x) => x.id !== id) }
+    : { ...room, windows: room.windows.filter((x) => x.id !== id) }
+}
+
+/** Slope angle in degrees (0.1 precision) from rise over depth. */
+export function riseOverDepth(rise: number, depth: number): number {
+  return Math.round((Math.atan(rise / depth) * 180) / Math.PI * 10) / 10
+}
+
+export function addSlope(room: Room, wallId: string): { room: Room; id: string } {
+  const id = freshId(allIds(room), 's')
+  const s: CeilingSlope = { id, wall_id: wallId, knee_height: 1000, angle_deg: 30 }
+  return { room: { ...room, slopes: [...room.slopes, s] }, id }
+}
+export const updateSlope = (room: Room, id: string, patch: Partial<CeilingSlope>): Room => ({
+  ...room, slopes: room.slopes.map((x) => (x.id === id ? { ...x, ...patch } : x)),
+})
+export const removeSlope = (room: Room, id: string): Room => ({ ...room, slopes: room.slopes.filter((x) => x.id !== id) })
+
+export function addBeam(room: Room, start: Point, end: Point): { room: Room; id: string } {
+  const id = freshId(allIds(room), 'b')
+  const b: Beam = { id, start, end, width: 100, drop: 200 }
+  return { room: { ...room, beams: [...room.beams, b] }, id }
+}
+export const updateBeam = (room: Room, id: string, patch: Partial<Beam>): Room => ({
+  ...room, beams: room.beams.map((x) => (x.id === id ? { ...x, ...patch } : x)),
+})
+export const removeBeam = (room: Room, id: string): Room => ({ ...room, beams: room.beams.filter((x) => x.id !== id) })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/panels/CeilingPanel.tsx final/frontend/src/room/panels/CeilingPanel.tsx
--- base-t1/frontend/src/room/panels/CeilingPanel.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/panels/CeilingPanel.tsx	2026-11-22 22:17:15
@@ -0,0 +1,104 @@
+import { useState } from 'react'
+import { addSlope, removeBeam, removeSlope, riseOverDepth, updateBeam, updateSlope } from '../openings'
+import { useRoomStore } from '../store'
+import { LengthParseError, parseLength } from '../units'
+import LengthField from './LengthField'
+
+export default function CeilingPanel({ onBeamTool }: { onBeamTool: () => void }) {
+  const project = useRoomStore((s) => s.project)
+  const selected = useRoomStore((s) => s.selected)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const select = useRoomStore((s) => s.select)
+  const sketch = project?.room ?? null
+  if (!sketch) return null
+
+  const slope = selected?.kind === 'slope' ? sketch.slopes.find((s) => s.id === selected.id) : undefined
+  const beam = selected?.kind === 'beam' ? sketch.beams.find((b) => b.id === selected.id) : undefined
+  const wallSel = selected?.kind === 'wall' ? selected.id : null
+
+  return (
+    <section className="ceiling-panel">
+      <h3>Ceiling</h3>
+      <LengthField label="Ceiling height" valueMm={sketch.ceiling_height} unit={unit}
+        onCommit={(mm) => (mm <= 0 ? 'Height must be more than zero.' : (setRoom({ ...sketch, ceiling_height: mm }), null))} />
+      <div className="form-actions">
+        <button disabled={!wallSel} onClick={() => { const r = addSlope(sketch, wallSel!); setRoom(r.room); select({ kind: 'slope', id: r.id }) }}>
+          Add slope to selected wall
+        </button>
+        <button onClick={onBeamTool}>Add beam (click two points)</button>
+      </div>
+      {slope && <SlopeEditor key={slope.id} slopeId={slope.id} />}
+      {beam && (
+        <div>
+          <h4>Beam</h4>
+          <LengthField label="Beam width" valueMm={beam.width} unit={unit} resetKey={beam.id}
+            onCommit={(mm) => (mm <= 0 ? 'Width must be more than zero.' : (setRoom(updateBeam(sketch, beam.id, { width: mm })), null))} />
+          <LengthField label="Beam drop" valueMm={beam.drop} unit={unit} resetKey={beam.id}
+            onCommit={(mm) => (mm <= 0 ? 'Drop must be more than zero.' : (setRoom(updateBeam(sketch, beam.id, { drop: mm })), null))} />
+          <button onClick={() => { setRoom(removeBeam(sketch, beam.id)); select(null) }}>Delete beam</button>
+        </div>
+      )}
+    </section>
+  )
+}
+
+/** Keyed by slope id so typed text can never be applied to a different slope. */
+function SlopeEditor({ slopeId }: { slopeId: string }) {
+  const project = useRoomStore((s) => s.project)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const select = useRoomStore((s) => s.select)
+  const [rise, setRise] = useState('')
+  const [depth, setDepth] = useState('')
+  const [angleText, setAngleText] = useState<string | null>(null)
+  const [angleErr, setAngleErr] = useState<string | null>(null)
+  const sketch = project?.room
+  const slope = sketch?.slopes.find((x) => x.id === slopeId)
+  if (!sketch || !slope) return null
+
+  let helper: number | null = null
+  let helperErr: string | null = null
+  if (rise.trim() && depth.trim()) {
+    try {
+      const r = parseLength(rise, unit), d = parseLength(depth, unit)
+      if (d <= 0) helperErr = 'Depth must be more than zero.'
+      else helper = riseOverDepth(r, d)
+    } catch (e) {
+      helperErr = e instanceof LengthParseError ? e.message : String(e)
+    }
+  }
+  const validAngle = (deg: number) => deg > 0 && deg < 90
+  const setAngle = (deg: number) => {
+    if (!validAngle(deg)) return 'Angle must be between 0 and 90 degrees.'
+    setRoom(updateSlope(sketch, slope.id, { angle_deg: deg }))
+    return null
+  }
+  return (
+    <div>
+      <h4>Slope on wall {sketch.walls.findIndex((w) => w.id === slope.wall_id) + 1}</h4>
+      <LengthField label="Knee height" valueMm={slope.knee_height} unit={unit}
+        onCommit={(mm) => (mm < 0 ? 'Knee height cannot be negative.' : (setRoom(updateSlope(sketch, slope.id, { knee_height: mm })), null))} />
+      <label>Angle (degrees)
+        <input value={angleText ?? String(slope.angle_deg)} onChange={(e) => setAngleText(e.target.value)}
+          onBlur={() => {
+            if (angleText === null) return
+            const v = Number(angleText.replace(',', '.'))
+            const e = Number.isFinite(v) && angleText.trim() ? (v === slope.angle_deg ? null : setAngle(v)) : 'Enter the angle as a number.'
+            setAngleErr(e)
+            if (!e) setAngleText(null)
+          }} />
+      </label>
+      {angleErr && <p className="form-error">{angleErr}</p>}
+      <fieldset>
+        <legend>Rise over depth</legend>
+        <label>Rise<input value={rise} onChange={(e) => setRise(e.target.value)} /></label>
+        <label>Depth<input value={depth} onChange={(e) => setDepth(e.target.value)} /></label>
+        {helper !== null && <p>Angle: <span data-testid="rise-angle">{helper.toFixed(1)}</span>°{' '}
+          <button disabled={!validAngle(helper)} onClick={() => { const e = setAngle(helper!); setAngleErr(e); if (!e) setAngleText(null) }}>Use this angle</button></p>}
+        {helperErr && <p className="form-error">{helperErr}</p>}
+      </fieldset>
+      <button onClick={() => { setRoom(removeSlope(sketch, slope.id)); select({ kind: 'wall', id: slope.wall_id }) }}>Delete slope</button>
+    </div>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/panels/DiagonalPanel.tsx final/frontend/src/room/panels/DiagonalPanel.tsx
--- base-t1/frontend/src/room/panels/DiagonalPanel.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/panels/DiagonalPanel.tsx	2026-11-22 22:07:13
@@ -0,0 +1,70 @@
+import { useState } from 'react'
+import { useRoomStore } from '../store'
+import { addDiagonal } from '../roomEdit'
+import { formatLength, LengthParseError, parseLength } from '../units'
+
+interface Props {
+  active: boolean
+  picked: string[]
+  message?: string | null
+  onStart: () => void
+  onDone: () => void
+}
+
+export default function DiagonalPanel({ active, picked, message = null, onStart, onDone }: Props) {
+  const project = useRoomStore((s) => s.project)
+  const residuals = useRoomStore((s) => s.residuals)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const [text, setText] = useState('')
+  const [err, setErr] = useState<string | null>(null)
+  const sketch = project?.room
+  if (!sketch) return null
+  const num = (id: string) => sketch.walls.findIndex((w) => w.id === id) + 1
+
+  const submit = () => {
+    try {
+      const mm = parseLength(text, unit)
+      setRoom(addDiagonal(sketch, picked[0], picked[1], mm))
+      setText('')
+      setErr(null)
+      onDone()
+    } catch (e) {
+      setErr(e instanceof LengthParseError ? e.message : String(e))
+    }
+  }
+
+  return (
+    <section className="diagonal-panel">
+      <h3>Diagonals</h3>
+      {sketch.diagonals.length === 0 && !active && <p>No diagonal measurements.</p>}
+      <ul>
+        {sketch.diagonals.map((d) => {
+          const r = residuals.find((x) => x.ref_id === d.id)
+          return (
+            <li key={d.id}>
+              Corner {num(d.a)} to corner {num(d.b)}: {formatLength(d.length, unit)}
+              {r && Math.abs(r.delta) >= 0.5 && <> (drawing {formatLength(r.actual, unit)})</>}{' '}
+              <button onClick={() => setRoom({ ...sketch, diagonals: sketch.diagonals.filter((x) => x.id !== d.id) })}>
+                Delete
+              </button>
+            </li>
+          )
+        })}
+      </ul>
+      {!active && <button onClick={onStart}>Add diagonal</button>}
+      {active && picked.length < 2 && <p>Click two corners ({picked.length}/2).</p>}
+      {active && picked.length === 2 && (
+        <div className="form-actions">
+          <span>Corner {num(picked[0])} to corner {num(picked[1])}</span>
+          <input aria-label="Diagonal length" placeholder="Length" value={text} onChange={(e) => setText(e.target.value)}
+            onKeyDown={(e) => { if (e.key === 'Enter') submit() }} />
+          <button onClick={submit}>Add</button>
+        </div>
+      )}
+      {active && <button onClick={onDone}>Cancel</button>}
+      {message && <p className="form-error">{message}</p>}
+      {err && <p className="form-error">{err}</p>}
+    </section>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/panels/LengthField.tsx final/frontend/src/room/panels/LengthField.tsx
--- base-t1/frontend/src/room/panels/LengthField.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/panels/LengthField.tsx	2026-11-22 22:22:41
@@ -0,0 +1,48 @@
+import { useEffect, useState } from 'react'
+import { formatLength, LengthParseError, parseLength } from '../units'
+import type { Units } from '../../api/types'
+
+interface Props {
+  label: string
+  valueMm: number
+  unit: Units
+  /** Called with the parsed mm when it differs from valueMm. Return an error message to reject it. */
+  onCommit: (mm: number) => string | null
+  /** Changes when the edited element changes, to drop in-progress text. */
+  resetKey?: string
+  /** Accept 0 (default: lengths must be greater than zero). */
+  allowZero?: boolean
+  /** The value actually stored, when it can differ from what is shown (null = nothing stored yet, so any typed value commits). */
+  storedMm?: number | null
+}
+
+/** A length input that commits only when the user edited it and the parsed value differs from the stored one. */
+export default function LengthField({ label, valueMm, unit, onCommit, resetKey, allowZero, storedMm }: Props) {
+  const [text, setText] = useState<string | null>(null)
+  const [err, setErr] = useState<string | null>(null)
+  useEffect(() => { setText(null); setErr(null) }, [resetKey, unit])
+  const shown = formatLength(valueMm, unit)
+  const commit = () => {
+    if (text === null) return
+    const baseline = storedMm === undefined ? valueMm : storedMm
+    if (text === shown && baseline !== null) return setText(null)
+    try {
+      const mm = parseLength(text, unit, { allowZero })
+      if (mm === baseline) { setErr(null); return setText(null) }
+      const e = onCommit(mm)
+      setErr(e)
+      if (!e) setText(null)
+    } catch (e) {
+      setErr(e instanceof LengthParseError ? e.message : String(e))
+    }
+  }
+  return (
+    <div>
+      <label>{label}
+        <input value={text ?? shown} onChange={(e) => setText(e.target.value)} onBlur={commit}
+          onKeyDown={(e) => { if (e.key === 'Enter') commit() }} />
+      </label>
+      {err && <p className="form-error">{err}</p>}
+    </div>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/panels/OpeningsPanel.test.tsx final/frontend/src/room/panels/OpeningsPanel.test.tsx
--- base-t1/frontend/src/room/panels/OpeningsPanel.test.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/panels/OpeningsPanel.test.tsx	2026-11-22 22:18:15
@@ -0,0 +1,116 @@
+import { afterEach, describe, expect, it } from 'vitest'
+import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
+import type { Project } from '../../api/types'
+import { rectangleRoom } from '../geometry'
+import { useRoomStore } from '../store'
+import CeilingPanel from './CeilingPanel'
+import OpeningsPanel from './OpeningsPanel'
+
+const project = (): Project => ({
+  schema_version: 1, id: 'p1', name: 'P', created_at: 'x', updated_at: 'x', room: rectangleRoom(4000, 3000),
+})
+afterEach(() => { cleanup(); useRoomStore.getState().reset() })
+
+describe('OpeningsPanel', () => {
+  it('adds door centered on selected wall', () => {
+    useRoomStore.setState({ project: project(), exact: null, unit: 'cm', selected: { kind: 'wall', id: 'w1' } })
+    render(<OpeningsPanel />)
+    fireEvent.click(screen.getByText('Add door'))
+    const doors = useRoomStore.getState().project!.room.doors
+    expect(doors).toHaveLength(1)
+    expect(doors[0].width).toBe(800)
+    expect(doors[0].offset).toBe(1600)
+  })
+
+  it('rejects offset that pushes door past wall end', () => {
+    const p = project()
+    p.room.doors = [{ id: 'd1', wall_id: 'w1', offset: 1600, width: 800, height: 2000, hinge: 'start', swing: 'in' }]
+    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
+    render(<OpeningsPanel />)
+    const input = screen.getByLabelText(/Offset/)
+    fireEvent.change(input, { target: { value: '350' } })
+    fireEvent.blur(input)
+    expect(screen.getByText(/past the end of the wall/)).toBeTruthy()
+    expect(useRoomStore.getState().project!.room.doors[0].offset).toBe(1600)
+  })
+})
+
+describe('OpeningsPanel fixes', () => {
+  const withDoor = () => {
+    const p = project()
+    p.room.doors = [{ id: 'd1', wall_id: 'w1', offset: 1600, width: 800, height: 2000, hinge: 'start', swing: 'in' }]
+    p.room.windows = [{ id: 'win1', wall_id: 'w1', offset: 100, width: 1000, sill_height: 900, height: 1200 }]
+    return p
+  }
+  it('labels hinge start as Right (seen from inside)', () => {
+    useRoomStore.setState({ project: withDoor(), exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
+    render(<OpeningsPanel />)
+    fireEvent.click(screen.getByText(/Hinge: Right \(seen from inside\)/))
+    expect(useRoomStore.getState().project!.room.doors[0].hinge).toBe('end')
+    expect(screen.getByText(/Hinge: Left \(seen from inside\)/)).toBeTruthy()
+  })
+  it('rejects negative offset and negative sill height', () => {
+    useRoomStore.setState({ project: withDoor(), exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
+    render(<OpeningsPanel />)
+    const off = screen.getByLabelText(/Offset/)
+    fireEvent.change(off, { target: { value: '-5' } })
+    fireEvent.blur(off)
+    expect(screen.getByText(/Can't read/)).toBeTruthy()
+    expect(useRoomStore.getState().project!.room.doors[0].offset).toBe(1600)
+    cleanup()
+    useRoomStore.setState({ selected: { kind: 'window', id: 'win1' } })
+    render(<OpeningsPanel />)
+    const sill = screen.getByLabelText(/Sill height/)
+    fireEvent.change(sill, { target: { value: '-5' } })
+    fireEvent.blur(sill)
+    expect(screen.getByText(/Can't read/)).toBeTruthy()
+    expect(useRoomStore.getState().project!.room.windows[0].sill_height).toBe(900)
+  })
+  it('offset 0 commits', () => {
+    useRoomStore.setState({ project: withDoor(), exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
+    render(<OpeningsPanel />)
+    const off = screen.getByLabelText(/Offset/)
+    fireEvent.change(off, { target: { value: '0' } })
+    fireEvent.blur(off)
+    expect(useRoomStore.getState().project!.room.doors[0].offset).toBe(0)
+  })
+  it('does not add a door to a wall shorter than the door', () => {
+    const p = project()
+    p.room.walls[1] = { ...p.room.walls[1], start: { x: 4000, y: 0 } }
+    p.room.walls[2] = { ...p.room.walls[2], start: { x: 4000, y: 500 } }
+    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'wall', id: 'w2' } })
+    render(<OpeningsPanel />)
+    fireEvent.click(screen.getByText('Add door'))
+    expect(useRoomStore.getState().project!.room.doors).toHaveLength(0)
+    expect(screen.getByText(/too short/)).toBeTruthy()
+  })
+})
+
+describe('CeilingPanel', () => {
+  it('rise over depth converts to angle', () => {
+    const p = project()
+    p.room.slopes = [{ id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 }]
+    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'slope', id: 's1' } })
+    render(<CeilingPanel onBeamTool={() => {}} />)
+    fireEvent.change(screen.getByLabelText('Rise'), { target: { value: '1000' } })
+    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '1000' } })
+    expect(screen.getByTestId('rise-angle').textContent).toBe('45.0')
+  })
+  it('typed angle text is not applied to another slope; invalid helper angle disables the button', () => {
+    const p = project()
+    p.room.slopes = [
+      { id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 },
+      { id: 's2', wall_id: 'w3', knee_height: 1000, angle_deg: 20 },
+    ]
+    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'slope', id: 's1' } })
+    render(<CeilingPanel onBeamTool={() => {}} />)
+    fireEvent.change(screen.getByLabelText(/Angle \(degrees\)/), { target: { value: '45' } })
+    act(() => useRoomStore.getState().select({ kind: 'slope', id: 's2' }))
+    fireEvent.blur(screen.getByLabelText(/Angle \(degrees\)/))
+    const slopes = useRoomStore.getState().project!.room.slopes
+    expect(slopes.map((s) => s.angle_deg)).toEqual([30, 20])
+    fireEvent.change(screen.getByLabelText('Rise'), { target: { value: '1000000' } })
+    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '1' } })
+    expect((screen.getByText('Use this angle') as HTMLButtonElement).disabled).toBe(true)
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/panels/OpeningsPanel.tsx final/frontend/src/room/panels/OpeningsPanel.tsx
--- base-t1/frontend/src/room/panels/OpeningsPanel.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/panels/OpeningsPanel.tsx	2026-11-22 22:18:15
@@ -0,0 +1,88 @@
+import { useState } from 'react'
+import { wallLength } from '../geometry'
+import { addOpening, removeOpening, updateOpening, type OpeningKind } from '../openings'
+import { useRoomStore } from '../store'
+import { formatLength } from '../units'
+import LengthField from './LengthField'
+
+export default function OpeningsPanel() {
+  const project = useRoomStore((s) => s.project)
+  const exact = useRoomStore((s) => s.exact)
+  const selected = useRoomStore((s) => s.selected)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const select = useRoomStore((s) => s.select)
+  const [addErr, setAddErr] = useState<string | null>(null)
+  const sketch = project?.room ?? null
+  if (!sketch) return null
+  const room = exact ?? sketch
+
+  const kind: OpeningKind | null = selected?.kind === 'door' || selected?.kind === 'window' ? selected.kind : null
+  const opening = kind
+    ? (kind === 'door' ? sketch.doors : sketch.windows).find((o) => o.id === selected!.id)
+    : undefined
+  const wallId = opening ? opening.wall_id : selected?.kind === 'wall' ? selected.id : null
+  if (!wallId || !sketch.walls.some((w) => w.id === wallId)) return null
+  const len = wallLength(room, wallId)
+  const corner = sketch.walls.findIndex((w) => w.id === wallId) + 1
+
+  const add = (k: OpeningKind) => {
+    const r = addOpening(sketch, k, wallId, len)
+    if (!r) return setAddErr(`This wall (${formatLength(len, unit)}) is too short for a ${k}.`)
+    setAddErr(null)
+    setRoom(r.room)
+    select({ kind: k, id: r.id })
+  }
+  const patch = (p: Record<string, unknown>) => setRoom(updateOpening(sketch, kind!, opening!.id, p))
+
+  return (
+    <section className="openings-panel">
+      <h3>{opening ? (kind === 'door' ? 'Door' : 'Window') : `Openings on wall ${corner}`}</h3>
+      {!opening && (
+        <div className="form-actions">
+          <button onClick={() => add('door')}>Add door</button>
+          <button onClick={() => add('window')}>Add window</button>
+        </div>
+      )}
+      {!opening && addErr && <p className="form-error">{addErr}</p>}
+      {opening && kind && (
+        <>
+          <LengthField label={`Offset from corner ${corner}`} valueMm={opening.offset} unit={unit} resetKey={opening.id} allowZero
+            onCommit={(mm) => {
+              if (mm + opening.width > len) return `Offset puts it past the end of the wall (wall is ${formatLength(len, unit)}, door/window is ${formatLength(opening.width, unit)} wide).`
+              patch({ offset: mm })
+              return null
+            }} />
+          <LengthField label="Width" valueMm={opening.width} unit={unit} resetKey={opening.id}
+            onCommit={(mm) => {
+              if (mm <= 0) return 'Width must be more than zero.'
+              if (opening.offset + mm > len) return 'Width puts it past the end of the wall.'
+              patch({ width: mm })
+              return null
+            }} />
+          <LengthField label="Height" valueMm={opening.height} unit={unit} resetKey={opening.id}
+            onCommit={(mm) => (mm <= 0 ? 'Height must be more than zero.' : (patch({ height: mm }), null))} />
+          {kind === 'window' && 'sill_height' in opening && (
+            <LengthField label="Sill height" valueMm={opening.sill_height} unit={unit} resetKey={opening.id} allowZero
+              onCommit={(mm) => (patch({ sill_height: mm }), null)} />
+          )}
+          {kind === 'door' && 'hinge' in opening && (
+            <div className="form-actions">
+              {/* The room is counter-clockwise, so its interior is left of the wall direction. A person inside
+                  facing the wall has the wall's START corner on their right: hinge 'start' = right, 'end' = left. */}
+              <button onClick={() => patch({ hinge: opening.hinge === 'start' ? 'end' : 'start' })}>
+                Hinge: {opening.hinge === 'start' ? 'Right (seen from inside)' : 'Left (seen from inside)'}
+              </button>
+              <button onClick={() => patch({ swing: opening.swing === 'in' ? 'out' : 'in' })}>
+                Swing: {opening.swing}
+              </button>
+            </div>
+          )}
+          <button onClick={() => { setRoom(removeOpening(sketch, kind, opening.id)); select({ kind: 'wall', id: wallId }) }}>
+            Delete
+          </button>
+        </>
+      )}
+    </section>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/panels/SurfacesPanel.tsx final/frontend/src/room/panels/SurfacesPanel.tsx
--- base-t1/frontend/src/room/panels/SurfacesPanel.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/panels/SurfacesPanel.tsx	2026-11-22 22:09:42
@@ -0,0 +1,26 @@
+import type { FloorMaterial, Surfaces } from '../../api/types'
+import { useRoomStore } from '../store'
+
+const MATERIALS: FloorMaterial[] = ['wood', 'tile', 'carpet', 'concrete', 'other']
+
+export default function SurfacesPanel() {
+  const project = useRoomStore((s) => s.project)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const sketch = project?.room
+  if (!sketch) return null
+  const sf = sketch.surfaces
+  const set = (p: Partial<Surfaces>) => setRoom({ ...sketch, surfaces: { ...sf, ...p } })
+  return (
+    <section className="surfaces-panel">
+      <h3>Surfaces</h3>
+      <label>Wall color <input type="color" value={sf.wall_color.toLowerCase()} onChange={(e) => set({ wall_color: e.target.value.toUpperCase() })} /></label>
+      <label>Floor color <input type="color" value={sf.floor_color.toLowerCase()} onChange={(e) => set({ floor_color: e.target.value.toUpperCase() })} /></label>
+      <label>Ceiling color <input type="color" value={sf.ceiling_color.toLowerCase()} onChange={(e) => set({ ceiling_color: e.target.value.toUpperCase() })} /></label>
+      <label>Floor material{' '}
+        <select value={sf.floor_material} onChange={(e) => set({ floor_material: e.target.value as FloorMaterial })}>
+          {MATERIALS.map((m) => <option key={m} value={m}>{m}</option>)}
+        </select>
+      </label>
+    </section>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/panels/WallPanel.test.tsx final/frontend/src/room/panels/WallPanel.test.tsx
--- base-t1/frontend/src/room/panels/WallPanel.test.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/panels/WallPanel.test.tsx	2026-11-22 22:22:41
@@ -0,0 +1,66 @@
+import { afterEach, describe, expect, it, vi } from 'vitest'
+import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
+import type { Project } from '../../api/types'
+import { rectangleRoom } from '../geometry'
+import { useRoomStore } from '../store'
+import WallPanel from './WallPanel'
+
+const base = rectangleRoom(4000, 3000)
+const project = (measure: Record<string, number>): Project => ({
+  schema_version: 1, id: 'p1', name: 'P', created_at: 'x', updated_at: 'x',
+  room: { ...base, wall_measurements: measure },
+})
+
+function setup(unit: 'cm' | 'in', measure: Record<string, number>) {
+  const setRoom = vi.fn()
+  useRoomStore.setState({ project: project(measure), exact: null, unit, selected: { kind: 'wall', id: 'w1' }, setRoom })
+  render(<WallPanel />)
+  return { setRoom, input: screen.getByLabelText(/Length \(tape measure\)/) as HTMLInputElement }
+}
+
+afterEach(() => { cleanup(); useRoomStore.getState().reset() })
+
+describe('WallPanel', () => {
+  it('focus + blur without typing does not commit (no measurement created)', () => {
+    const { setRoom, input } = setup('cm', {})
+    fireEvent.focus(input)
+    fireEvent.blur(input)
+    expect(setRoom).not.toHaveBeenCalled()
+  })
+
+  it('in inches, focus + blur on a 3032 measurement leaves 3032', () => {
+    const { setRoom, input } = setup('in', { w1: 3032 })
+    fireEvent.focus(input)
+    fireEvent.blur(input)
+    expect(setRoom).not.toHaveBeenCalled()
+    expect(useRoomStore.getState().project!.room.wall_measurements.w1).toBe(3032)
+  })
+
+  it('typing a different length commits it; typing the stored value does not', () => {
+    const { setRoom, input } = setup('cm', { w1: 4000 })
+    fireEvent.change(input, { target: { value: '400' } })
+    fireEvent.blur(input)
+    expect(setRoom).not.toHaveBeenCalled()
+    fireEvent.change(input, { target: { value: '401.5' } })
+    fireEvent.blur(input)
+    expect(setRoom).toHaveBeenCalledTimes(1)
+    expect(setRoom.mock.calls[0][0].wall_measurements).toEqual({ w1: 4015 })
+  })
+
+  it('typing the drawn length on an unmeasured wall records it', () => {
+    const { setRoom, input } = setup('cm', {})
+    fireEvent.change(input, { target: { value: '400' } })
+    fireEvent.blur(input)
+    expect(setRoom).toHaveBeenCalledTimes(1)
+    expect(setRoom.mock.calls[0][0].wall_measurements).toEqual({ w1: 4000 })
+  })
+
+  it('shows the updated drawn length after the geometry changes', () => {
+    const { input } = setup('cm', {})
+    expect(input.value).toBe('400.0 cm')
+    const p = project({})
+    p.room = { ...p.room, walls: p.room.walls.map((w, i) => (i === 1 ? { ...w, start: { x: 4500, y: 0 } } : w)) }
+    act(() => useRoomStore.setState({ project: p }))
+    expect((screen.getByLabelText(/Length \(tape measure\)/) as HTMLInputElement).value).toBe('450.0 cm')
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/panels/WallPanel.tsx final/frontend/src/room/panels/WallPanel.tsx
--- base-t1/frontend/src/room/panels/WallPanel.tsx	1969-12-31 19:00:00
+++ final/frontend/src/room/panels/WallPanel.tsx	2026-11-22 22:22:41
@@ -0,0 +1,39 @@
+import { wallLength } from '../geometry'
+import { useRoomStore } from '../store'
+import LengthField from './LengthField'
+
+export default function WallPanel() {
+  const project = useRoomStore((s) => s.project)
+  const exact = useRoomStore((s) => s.exact)
+  const selected = useRoomStore((s) => s.selected)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const sketch = project?.room ?? null
+  const room = exact ?? sketch
+  const id = selected?.kind === 'wall' ? selected.id : null
+  const wall = id && sketch ? sketch.walls.find((w) => w.id === id) : undefined
+  if (!sketch || !room || !id || !wall) return null
+  const n = sketch.walls.findIndex((w) => w.id === id) + 1
+  const stored = sketch.wall_measurements[id]
+
+  const clear = () => {
+    const { [id]: _gone, ...rest } = sketch.wall_measurements
+    setRoom({ ...sketch, wall_measurements: rest })
+  }
+
+  return (
+    <section className="wall-panel">
+      <h3>Wall {n}</h3>
+      <LengthField label="Length (tape measure)" valueMm={stored ?? wallLength(room, id)} unit={unit} resetKey={id} storedMm={stored ?? null}
+        onCommit={(mm) => (setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } }), null)} />
+      <LengthField label="Thickness" valueMm={wall.thickness} unit={unit} resetKey={id}
+        onCommit={(mm) => (setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) }), null)} />
+      <div className="form-actions">
+        <button onClick={() => setRoom({ ...sketch, closure_wall_id: id })} disabled={sketch.closure_wall_id === id}>
+          {sketch.closure_wall_id === id ? 'This wall absorbs the gap' : 'Use this wall to absorb the gap'}
+        </button>
+        <button onClick={clear} disabled={stored === undefined}>Clear measurement</button>
+      </div>
+    </section>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/planView.ts final/frontend/src/room/planView.ts
--- base-t1/frontend/src/room/planView.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/planView.ts	2026-11-22 22:06:26
@@ -0,0 +1,82 @@
+import type { Point, Room } from '../api/types'
+import { wallSegment } from './geometry'
+
+/** Screen = (tx + x*s, ty - y*s): world y points up, screen y points down. */
+export interface View {
+  tx: number
+  ty: number
+  s: number
+}
+
+export const toScreen = (v: View, p: Point): Point => ({ x: v.tx + p.x * v.s, y: v.ty - p.y * v.s })
+export const toWorld = (v: View, sx: number, sy: number): Point => ({ x: (sx - v.tx) / v.s, y: (v.ty - sy) / v.s })
+
+export function fitView(points: Point[], width: number, height: number, margin = 60): View {
+  if (points.length === 0) return { tx: width / 2, ty: height / 2, s: 0.1 }
+  const xs = points.map((p) => p.x)
+  const ys = points.map((p) => p.y)
+  const minX = Math.min(...xs), maxX = Math.max(...xs)
+  const minY = Math.min(...ys), maxY = Math.max(...ys)
+  const w = Math.max(maxX - minX, 1)
+  const h = Math.max(maxY - minY, 1)
+  const s = Math.min((width - 2 * margin) / w, (height - 2 * margin) / h)
+  return {
+    s,
+    tx: width / 2 - ((minX + maxX) / 2) * s,
+    ty: height / 2 + ((minY + maxY) / 2) * s,
+  }
+}
+
+/** Zoom keeping the world point under the cursor fixed. */
+export function zoomAt(v: View, sx: number, sy: number, factor: number): View {
+  const s = Math.min(5, Math.max(0.005, v.s * factor))
+  const w = toWorld(v, sx, sy)
+  return { s, tx: sx - w.x * s, ty: sy + w.y * s }
+}
+
+export const cornerPoints = (room: Room): Point[] => room.walls.map((w) => w.start)
+
+/** Id of the wall whose START corner is within radiusPx of the screen point, else null. */
+export function hitCorner(room: Room, v: View, sx: number, sy: number, radiusPx = 10): string | null {
+  let best: string | null = null
+  let bestD = radiusPx
+  for (const w of room.walls) {
+    const p = toScreen(v, w.start)
+    const d = Math.hypot(p.x - sx, p.y - sy)
+    if (d <= bestD) {
+      best = w.id
+      bestD = d
+    }
+  }
+  return best
+}
+
+/**
+ * Id of the wall whose drawn band (interior face out to its thickness) is within tolPx of the screen point.
+ */
+export function hitWall(room: Room, v: View, sx: number, sy: number, tolPx = 8): string | null {
+  const p = toWorld(v, sx, sy)
+  let best: string | null = null
+  let bestD = tolPx
+  for (const w of room.walls) {
+    const [a, b] = wallSegment(room, w.id)
+    const f = wallFrame(a, b)
+    const t = (p.x - a.x) * f.ux + (p.y - a.y) * f.uy
+    const d = (p.x - a.x) * f.out.x + (p.y - a.y) * f.out.y // > 0 is outside the room
+    const along = t < 0 ? -t : t > f.len ? t - f.len : 0
+    const across = d < 0 ? -d : d > w.thickness ? d - w.thickness : 0
+    const px = Math.hypot(along, across) * v.s
+    if (px <= bestD) {
+      best = w.id
+      bestD = px
+    }
+  }
+  return best
+}
+
+/** Unit vectors along a wall and the outward normal (right of travel for a counter-clockwise room). */
+export function wallFrame(a: Point, b: Point) {
+  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
+  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len
+  return { ux, uy, out: { x: uy, y: -ux }, inn: { x: -uy, y: ux }, len }
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/roomEdit.test.ts final/frontend/src/room/roomEdit.test.ts
--- base-t1/frontend/src/room/roomEdit.test.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/roomEdit.test.ts	2026-11-22 22:06:26
@@ -0,0 +1,127 @@
+import { describe, expect, it } from 'vitest'
+import { rectangleRoom } from './geometry'
+import { addDiagonal, areAdjacent, hasContent, insertCorner, removeCorner, removeCornerLoses, roomFromCorners } from './roomEdit'
+import type { Door, Window as Win } from '../api/types'
+import { fitView, hitCorner, hitWall, toScreen, toWorld, zoomAt } from './planView'
+
+const r = rectangleRoom(4000, 3000)
+
+describe('roomEdit', () => {
+  it('insertCorner adds a midpoint corner with a fresh id and drops the split wall measurement', () => {
+    const out = insertCorner({ ...r, wall_measurements: { w1: 4000, w2: 3000 } }, 'w1')
+    expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w5', 'w2', 'w3', 'w4'])
+    expect(out.walls[1].start).toEqual({ x: 2000, y: 0 })
+    expect(out.wall_measurements).toEqual({ w2: 3000 })
+  })
+
+  it('removeCorner needs more than 3 walls and cleans references', () => {
+    const room = { ...r, wall_measurements: { w1: 1, w2: 2, w3: 3 }, closure_wall_id: 'w2' }
+    expect(removeCornerLoses(room, 'w2')).toBe(true)
+    const out = removeCorner(room, 'w2')
+    expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w3', 'w4'])
+    expect(out.wall_measurements).toEqual({ w3: 3 })
+    expect(out.closure_wall_id).toBeNull()
+    expect(removeCorner(out, 'w3')).toBe(out)
+  })
+
+  it('roomFromCorners keeps ceiling and surfaces', () => {
+    const base = { ...r, ceiling_height: 2700 }
+    const out = roomFromCorners(base, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }])
+    expect(out.ceiling_height).toBe(2700)
+    expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w2', 'w3'])
+  })
+
+  it('addDiagonal gives unique ids', () => {
+    const out = addDiagonal(addDiagonal(r, 'w1', 'w3', 5000), 'w2', 'w4', 5000)
+    expect(out.diagonals.map((d) => d.id)).toEqual(['d1', 'd2'])
+  })
+})
+
+const door = (id: string, wall_id: string, offset: number): Door => ({
+  id, wall_id, offset, width: 900, height: 2000, hinge: 'start', swing: 'in',
+})
+const win = (id: string, wall_id: string, offset: number): Win => ({
+  id, wall_id, offset, width: 800, sill_height: 900, height: 1200,
+})
+
+describe('openings on corner edits', () => {
+  it('removeCorner keeps the previous wall elements and moves the removed wall openings onto the merged wall', () => {
+    // remove corner w2 (4000,0): w1 now runs (0,0)->(4000,3000); w2 ran (4000,0)->(4000,3000)
+    const room = { ...r, doors: [door('d1', 'w1', 500), door('d2', 'w2', 600)], windows: [win('x1', 'w2', 1000), win('x2', 'w3', 100)] }
+    const out = removeCorner(room, 'w2')
+    expect(out.doors.find((d) => d.id === 'd1')).toMatchObject({ wall_id: 'w1', offset: 500 })
+    const d2 = out.doors.find((d) => d.id === 'd2')!
+    expect(d2.wall_id).toBe('w1')
+    // physical point (4000,600) projected on the (0,0)->(4000,3000) segment (unit 0.8,0.6)
+    expect(d2.offset).toBe(Math.round(4000 * 0.8 + 600 * 0.6))
+    expect(out.windows.find((d) => d.id === 'x2')).toMatchObject({ wall_id: 'w3', offset: 100 })
+    expect(out.windows.find((d) => d.id === 'x1')!.wall_id).toBe('w1')
+  })
+
+  it('removeCorner does not need confirmation when nothing is lost', () => {
+    expect(removeCornerLoses({ ...r, doors: [door('d1', 'w1', 500)] }, 'w2')).toBe(false)
+  })
+
+  it('insertCorner moves openings past the midpoint to the new wall and keeps straddlers', () => {
+    const room = { ...r, doors: [door('d1', 'w1', 500), door('d2', 'w1', 2500), door('d3', 'w1', 1800)] }
+    const out = insertCorner(room, 'w1')
+    expect(out.doors.find((d) => d.id === 'd1')).toMatchObject({ wall_id: 'w1', offset: 500 })
+    expect(out.doors.find((d) => d.id === 'd2')).toMatchObject({ wall_id: 'w5', offset: 500 })
+    expect(out.doors.find((d) => d.id === 'd3')).toMatchObject({ wall_id: 'w1', offset: 1800 })
+  })
+
+  it('insertCorner copies a slope onto the new half', () => {
+    const out = insertCorner({ ...r, slopes: [{ id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 }] }, 'w1')
+    expect(out.slopes.map((s) => s.wall_id).sort()).toEqual(['w1', 'w5'])
+  })
+})
+
+describe('room replacement helpers', () => {
+  it('hasContent', () => {
+    expect(hasContent(r)).toBe(false)
+    expect(hasContent({ ...r, wall_measurements: { w1: 4000 } })).toBe(true)
+    expect(hasContent({ ...r, closure_wall_id: 'w1' })).toBe(true)
+    expect(hasContent(addDiagonal(r, 'w1', 'w3', 5000))).toBe(true)
+    expect(hasContent({ ...r, doors: [door('d1', 'w1', 0)] })).toBe(true)
+  })
+  it('roomFromCorners keeps the most common wall thickness', () => {
+    const base = { ...r, walls: r.walls.map((w, i) => ({ ...w, thickness: i === 0 ? 100 : 200 })) }
+    const out = roomFromCorners(base, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }])
+    expect(out.walls.every((w) => w.thickness === 200)).toBe(true)
+  })
+  it('areAdjacent', () => {
+    expect(areAdjacent(r, 'w1', 'w2')).toBe(true)
+    expect(areAdjacent(r, 'w4', 'w1')).toBe(true)
+    expect(areAdjacent(r, 'w1', 'w3')).toBe(false)
+  })
+})
+
+describe('planView', () => {
+  const v = fitView(r.walls.map((w) => w.start), 800, 600)
+  it('fitView contains the room and round-trips coordinates', () => {
+    const p = toScreen(v, { x: 4000, y: 3000 })
+    expect(p.x).toBeLessThan(800)
+    expect(p.y).toBeGreaterThan(0)
+    const w = toWorld(v, p.x, p.y)
+    expect(w.x).toBeCloseTo(4000)
+    expect(w.y).toBeCloseTo(3000)
+  })
+  it('zoomAt keeps the cursor point fixed', () => {
+    const before = toWorld(v, 300, 200)
+    const z = zoomAt(v, 300, 200, 1.5)
+    const after = toWorld(z, 300, 200)
+    expect(after.x).toBeCloseTo(before.x)
+    expect(after.y).toBeCloseTo(before.y)
+  })
+  it('hit testing', () => {
+    const c = toScreen(v, { x: 4000, y: 0 })
+    expect(hitCorner(r, v, c.x + 3, c.y - 3)).toBe('w2')
+    const m = toScreen(v, { x: 4000, y: 1500 })
+    expect(hitCorner(r, v, m.x, m.y)).toBeNull()
+    expect(hitWall(r, v, m.x + 2, m.y)).toBe('w2')
+    expect(hitWall(r, v, 400, 300)).toBeNull()
+    // inside the drawn band (50 mm outside the interior face, thickness 100)
+    const band = toScreen(v, { x: 4050, y: 1500 })
+    expect(hitWall(r, v, band.x, band.y, 0)).toBe('w2')
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/roomEdit.ts final/frontend/src/room/roomEdit.ts
--- base-t1/frontend/src/room/roomEdit.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/roomEdit.ts	2026-11-22 22:05:44
@@ -0,0 +1,150 @@
+import type { Point, Room } from '../api/types'
+import { rectangleRoom } from './geometry'
+
+function nextWallId(room: Room): string {
+  let n = room.walls.length + 1
+  while (room.walls.some((w) => w.id === `w${n}`)) n++
+  return `w${n}`
+}
+
+const uniqueId = (taken: Set<string>, base: string) => {
+  let id = base
+  for (let k = 2; taken.has(id); k++) id = `${base}-${k}`
+  return id
+}
+
+/**
+ * Insert a corner at the midpoint of a wall. The split wall's measurement no longer applies, so it is dropped.
+ * Doors/windows that start at or past the midpoint move to the new second half (offset - half). An opening that
+ * straddles the midpoint stays on the first wall; validation flags it. A slope applies to a whole wall, so the
+ * new half gets a copy of it.
+ */
+export function insertCorner(room: Room, wallId: string): Room {
+  const i = room.walls.findIndex((w) => w.id === wallId)
+  if (i < 0) return room
+  const a = room.walls[i].start
+  const b = room.walls[(i + 1) % room.walls.length].start
+  const mid: Point = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }
+  const half = Math.hypot(mid.x - a.x, mid.y - a.y)
+  const newId = nextWallId(room)
+  const walls = [...room.walls]
+  walls.splice(i + 1, 0, { id: newId, start: mid, thickness: room.walls[i].thickness })
+  const { [wallId]: _dropped, ...measurements } = room.wall_measurements
+  const move = <T extends { wall_id: string; offset: number }>(items: T[]): T[] =>
+    items.map((d) => (d.wall_id === wallId && d.offset >= half ? { ...d, wall_id: newId, offset: Math.round(d.offset - half) } : d))
+  const taken = new Set(room.slopes.map((x) => x.id))
+  const copies = room.slopes
+    .filter((x) => x.wall_id === wallId)
+    .map((x) => ({ ...x, id: uniqueId(taken, x.id), wall_id: newId }))
+  return {
+    ...room,
+    walls,
+    doors: move(room.doors),
+    windows: move(room.windows),
+    slopes: [...room.slopes, ...copies],
+    wall_measurements: measurements,
+  }
+}
+
+/** True when removing this corner would discard measurements, diagonals or slopes (openings are moved, not dropped). */
+export function removeCornerLoses(room: Room, wallId: string): boolean {
+  const n = room.walls.length
+  const i = room.walls.findIndex((w) => w.id === wallId)
+  if (i < 0) return false
+  const prevId = room.walls[(i + n - 1) % n].id
+  return (
+    wallId in room.wall_measurements ||
+    prevId in room.wall_measurements ||
+    room.diagonals.some((d) => d.a === wallId || d.b === wallId) ||
+    room.slopes.some((s) => s.wall_id === wallId)
+  )
+}
+
+/**
+ * Remove the corner that starts `wallId`. That wall goes away and the previous wall now runs to the next corner.
+ * Needs at least 4 walls. The previous wall keeps its openings and slope; the removed wall's openings move onto the
+ * merged wall (offset projected along the new segment; validation flags any that no longer fit). Measurements on both
+ * walls, diagonals at the corner, the removed wall's slope, and closure_wall_id if it was the removed wall are dropped.
+ */
+export function removeCorner(room: Room, wallId: string): Room {
+  const n = room.walls.length
+  const i = room.walls.findIndex((w) => w.id === wallId)
+  if (i < 0 || n <= 3) return room
+  const prev = room.walls[(i + n - 1) % n]
+  const removed = room.walls[i]
+  const next = room.walls[(i + 1) % n]
+  const gone = new Set([wallId, prev.id])
+  const ru = unit(removed.start, next.start)
+  const nu = unit(prev.start, next.start)
+  const reproject = <T extends { wall_id: string; offset: number }>(items: T[]): T[] =>
+    items.map((d) => {
+      if (d.wall_id !== wallId) return d
+      const px = removed.start.x + ru.x * d.offset
+      const py = removed.start.y + ru.y * d.offset
+      const off = (px - prev.start.x) * nu.x + (py - prev.start.y) * nu.y
+      return { ...d, wall_id: prev.id, offset: Math.max(0, Math.round(off)) }
+    })
+  return {
+    ...room,
+    walls: room.walls.filter((w) => w.id !== wallId),
+    doors: reproject(room.doors),
+    windows: reproject(room.windows),
+    slopes: room.slopes.filter((d) => d.wall_id !== wallId),
+    diagonals: room.diagonals.filter((d) => d.a !== wallId && d.b !== wallId),
+    wall_measurements: Object.fromEntries(Object.entries(room.wall_measurements).filter(([k]) => !gone.has(k))),
+    closure_wall_id: room.closure_wall_id === wallId ? null : room.closure_wall_id,
+  }
+}
+
+function unit(a: Point, b: Point): Point {
+  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
+  return { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
+}
+
+/** Anything the user entered beyond bare corners (replacing the room would lose it). */
+export function hasContent(room: Room): boolean {
+  return (
+    room.doors.length + room.windows.length + room.slopes.length + room.beams.length + room.diagonals.length > 0 ||
+    Object.keys(room.wall_measurements).length > 0 ||
+    room.closure_wall_id !== null
+  )
+}
+
+function commonThickness(room: Room): number {
+  const counts = new Map<number, number>()
+  for (const w of room.walls) counts.set(w.thickness, (counts.get(w.thickness) ?? 0) + 1)
+  let best = 100, bestN = 0
+  for (const [t, c] of counts) if (c > bestN) { best = t; bestN = c }
+  return best
+}
+
+/** A fresh room from drawn/typed corners, keeping the old room's ceiling height, surfaces and typical wall thickness. */
+export function roomFromCorners(base: Room, corners: Point[]): Room {
+  const fresh = rectangleRoom(1, 1)
+  const thickness = commonThickness(base)
+  return {
+    ...fresh,
+    ceiling_height: base.ceiling_height,
+    surfaces: base.surfaces,
+    walls: corners.map((start, i) => ({ id: `w${i + 1}`, start, thickness })),
+  }
+}
+
+/** Corners (wall ids) that share a wall. */
+export function areAdjacent(room: Room, a: string, b: string): boolean {
+  const n = room.walls.length
+  const i = room.walls.findIndex((w) => w.id === a)
+  const j = room.walls.findIndex((w) => w.id === b)
+  if (i < 0 || j < 0) return false
+  return (i + 1) % n === j || (j + 1) % n === i
+}
+
+export function moveCorner(room: Room, wallId: string, to: Point): Room {
+  return { ...room, walls: room.walls.map((w) => (w.id === wallId ? { ...w, start: to } : w)) }
+}
+
+export function addDiagonal(room: Room, a: string, b: string, length: number): Room {
+  let n = room.diagonals.length + 1
+  while (room.diagonals.some((d) => d.id === `d${n}`)) n++
+  return { ...room, diagonals: [...room.diagonals, { id: `d${n}`, a, b, length }] }
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/store.test.ts final/frontend/src/room/store.test.ts
--- base-t1/frontend/src/room/store.test.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/store.test.ts	2026-11-22 20:33:42
@@ -0,0 +1,226 @@
+import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
+import { ApiError } from '../api/client'
+import type { Project, Room } from '../api/types'
+import { rectangleRoom } from './geometry'
+
+const h = vi.hoisted(() => ({
+  get: vi.fn(),
+  put: vi.fn(),
+  post: vi.fn(),
+  del: vi.fn(),
+}))
+vi.mock('../api/client', async (orig) => ({ ...(await orig<object>()), api: h }))
+
+import { useRoomStore } from './store'
+
+const sketch0 = rectangleRoom(4000, 3000)
+const withH = (n: number): Room => ({ ...sketch0, ceiling_height: n })
+const project = (room: Room): Project => ({
+  schema_version: 1, id: 'p1', name: 'P', room, created_at: 'x', updated_at: 'x',
+})
+const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
+
+/** Mocks derive everything from their input, so a stale response is detectable. delay(path, room) => ms. */
+function wireBackend(delay: (path: string, room: Room) => number = () => 0) {
+  h.get.mockImplementation(async (path: string) => {
+    if (path.startsWith('/api/projects/')) return project(sketch0)
+    if (path === '/api/settings') return { units: 'cm' }
+    throw new Error(path)
+  })
+  h.put.mockImplementation(async (_p: string, body: { room: Room }) => project(body.room))
+  h.post.mockImplementation(async (path: string, body: { room: Room }) => {
+    const wait = delay(path, body.room)
+    if (wait) await sleep(wait)
+    const ch = body.room.ceiling_height
+    if (path === '/api/rooms/validate')
+      return { room: body.room, issues: [{ code: 'h', message: `h${ch}`, element_id: null }], walls: [] }
+    if (path === '/api/rooms/reconcile')
+      return { room: withH(ch + 1), gap_mm: ch, residuals: [] }
+    if (path === '/api/rooms/derived') return { keepout: [], keeplow: [] }
+    throw new Error(path)
+  })
+}
+
+const st = () => useRoomStore.getState()
+const callsTo = (path: string) => h.post.mock.calls.filter((c) => c[0] === path)
+
+beforeEach(() => {
+  vi.useFakeTimers()
+  Object.values(h).forEach((m) => m.mockReset())
+})
+afterEach(() => {
+  st().reset() // may flush a pending save: do it while the mocks still exist
+  vi.useRealTimers()
+})
+
+describe('room store', () => {
+  it('sketch is saved, exact is display only', async () => {
+    wireBackend()
+    await st().load('p1')
+    st().setRoom(withH(2600))
+    await vi.advanceTimersByTimeAsync(150)
+    expect(st().exact?.ceiling_height).toBe(2601)
+    expect(st().project?.room.ceiling_height).toBe(2600) // reconcile output not fed back
+    expect(st().gapMm).toBe(2600)
+    expect(st().issues[0].message).toBe('h2601')
+    await vi.advanceTimersByTimeAsync(500)
+    expect(h.put).toHaveBeenCalledTimes(1)
+    expect(h.put.mock.calls[0][1].room.ceiling_height).toBe(2600)
+  })
+
+  it('load() alone does not PUT', async () => {
+    wireBackend()
+    await st().load('p1')
+    await vi.advanceTimersByTimeAsync(3000)
+    expect(h.put).not.toHaveBeenCalled()
+    expect(st().exact).not.toBeNull()
+  })
+
+  it('coalesces rapid edits into one compute chain', async () => {
+    wireBackend()
+    await st().load('p1')
+    await vi.advanceTimersByTimeAsync(150)
+    h.post.mockClear()
+    st().setRoom(withH(2600))
+    st().setRoom(withH(2610))
+    st().setRoom(withH(2620))
+    await vi.advanceTimersByTimeAsync(150)
+    expect(h.post).toHaveBeenCalledTimes(4) // validate, reconcile, validate, derived
+    expect(st().gapMm).toBe(2620)
+  })
+
+  it('adopts the orientation-normalized sketch, reconciles it, clears selection, saves it', async () => {
+    wireBackend()
+    await st().load('p1')
+    await vi.advanceTimersByTimeAsync(150)
+    h.put.mockClear()
+    h.post.mockClear()
+    const flipped = { ...sketch0, walls: [...sketch0.walls].reverse() }
+    const normalized = withH(2501)
+    st().select({ kind: 'wall', id: 'w1' })
+    h.post.mockImplementationOnce(async () => ({ room: normalized, issues: [], walls: [] }))
+    st().setRoom(flipped)
+    await vi.advanceTimersByTimeAsync(150)
+    expect(st().project?.room).toEqual(normalized)
+    expect(st().selected).toBeNull()
+    expect(callsTo('/api/rooms/reconcile')[0][1].room).toEqual(normalized)
+    await vi.advanceTimersByTimeAsync(500)
+    expect(h.put.mock.calls.at(-1)?.[1].room).toEqual(normalized)
+  })
+
+  for (const slowPath of ['/api/rooms/validate', '/api/rooms/reconcile']) {
+    it(`a slow older ${slowPath} response does not overwrite a newer edit`, async () => {
+      wireBackend((path, room) => (path === slowPath && room.ceiling_height % 100 === 0 && room.ceiling_height === 2600 ? 400 : 0))
+      await st().load('p1')
+      await vi.advanceTimersByTimeAsync(150)
+      st().setRoom(withH(2600))
+      await vi.advanceTimersByTimeAsync(150) // older compute now in flight and slow
+      st().setRoom(withH(2700))
+      await vi.advanceTimersByTimeAsync(2000)
+      expect(st().project?.room.ceiling_height).toBe(2700)
+      expect(st().exact?.ceiling_height).toBe(2701)
+      expect(st().gapMm).toBe(2700)
+      expect(st().issues[0].message).toBe('h2701')
+    })
+  }
+
+  it('409 on save blocks and stops autosaving', async () => {
+    wireBackend()
+    await st().load('p1')
+    h.put.mockRejectedValue(new ApiError(409, 'newer file'))
+    st().setRoom(withH(2600))
+    await vi.advanceTimersByTimeAsync(700)
+    expect(st().blockedReason).toBe('newer file')
+    st().setRoom(withH(2700))
+    await vi.advanceTimersByTimeAsync(2000)
+    expect(h.put).toHaveBeenCalledTimes(1)
+  })
+
+  it('never autosaves a project that failed to load', async () => {
+    wireBackend()
+    h.get.mockImplementation(async (p: string) => {
+      if (p === '/api/settings') return { units: 'cm' }
+      throw new ApiError(409, 'unreadable')
+    })
+    await st().load('p1')
+    expect(st().blockedReason).toBe('unreadable')
+    st().setRoom(sketch0)
+    await vi.advanceTimersByTimeAsync(2000)
+    expect(h.put).not.toHaveBeenCalled()
+    expect(st().project).toBeNull()
+  })
+
+  it('a non-409 save failure sets saveError and clears on the next success', async () => {
+    wireBackend()
+    await st().load('p1')
+    h.put.mockRejectedValueOnce(new ApiError(500, 'disk full'))
+    st().setRoom(withH(2600))
+    await vi.advanceTimersByTimeAsync(700)
+    expect(st().saveError).toBe('disk full')
+    expect(st().blockedReason).toBeNull()
+    st().setRoom(withH(2700))
+    await vi.advanceTimersByTimeAsync(700)
+    expect(st().saveError).toBeNull()
+  })
+
+  it('a failed compute sets computeError, keeps previous results, and clears on success', async () => {
+    wireBackend()
+    await st().load('p1')
+    await vi.advanceTimersByTimeAsync(150)
+    const before = st().exact
+    expect(before).not.toBeNull()
+    const ok = h.post.getMockImplementation()!
+    h.post.mockImplementation(async (path: string) => {
+      if (path === '/api/rooms/reconcile') throw new Error('network down')
+      return ok(path, { room: sketch0 })
+    })
+    st().setRoom(withH(2600))
+    await vi.advanceTimersByTimeAsync(150)
+    expect(st().computeError).toBe('network down')
+    expect(st().exact).toBe(before)
+    h.post.mockImplementation(ok)
+    st().setRoom(withH(2700))
+    await vi.advanceTimersByTimeAsync(150)
+    expect(st().computeError).toBeNull()
+    expect(st().exact?.ceiling_height).toBe(2701)
+  })
+
+  it('serializes saves: an edit during an in-flight PUT is saved after it', async () => {
+    wireBackend()
+    await st().load('p1')
+    let release!: () => void
+    h.put.mockImplementationOnce(
+      (_p: string, body: { room: Room }) => new Promise((r) => { release = () => r(project(body.room)) }),
+    )
+    st().setRoom(withH(2600))
+    await vi.advanceTimersByTimeAsync(500) // PUT 1 in flight
+    st().setRoom(withH(2700))
+    void st().save() // while PUT 1 is in flight
+    await vi.advanceTimersByTimeAsync(100)
+    expect(h.put).toHaveBeenCalledTimes(1)
+    release()
+    await vi.advanceTimersByTimeAsync(10)
+    expect(h.put).toHaveBeenCalledTimes(2)
+    expect(h.put.mock.calls[1][1].room.ceiling_height).toBe(2700)
+  })
+
+  it('load(otherId) flushes an edit made less than 500 ms earlier', async () => {
+    wireBackend()
+    await st().load('p1')
+    st().setRoom(withH(2600))
+    await vi.advanceTimersByTimeAsync(200)
+    expect(h.put).not.toHaveBeenCalled()
+    await st().load('p2')
+    expect(h.put).toHaveBeenCalledTimes(1)
+    expect(h.put.mock.calls[0][0]).toBe('/api/projects/p1')
+    expect(h.put.mock.calls[0][1].room.ceiling_height).toBe(2600)
+  })
+
+  it('flush() saves a pending edit now', async () => {
+    wireBackend()
+    await st().load('p1')
+    st().setRoom(withH(2600))
+    await st().flush()
+    expect(h.put).toHaveBeenCalledTimes(1)
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/store.ts final/frontend/src/room/store.ts
--- base-t1/frontend/src/room/store.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/store.ts	2026-11-22 20:33:48
@@ -0,0 +1,201 @@
+import { create } from 'zustand'
+import { api, ApiError } from '../api/client'
+import type {
+  AppSettings, DerivedResult, Project, ReconcileResult, Residual, Room, RoomIssue,
+  Units, ValidateResult, WallDescriptor, Zone,
+} from '../api/types'
+
+export type SelectionKind = 'wall' | 'corner' | 'door' | 'window' | 'slope' | 'beam' | 'diagonal'
+export type Selection = { kind: SelectionKind; id: string } | null
+
+const COMPUTE_DEBOUNCE_MS = 150
+const AUTOSAVE_MS = 500
+
+interface RoomState {
+  /** project.room is the SKETCH: what is drawn/dragged plus measurements. It is what gets saved. */
+  project: Project | null
+  /** Latest reconcile result, for display only. Never saved, never fed back into the sketch. */
+  exact: Room | null
+  issues: RoomIssue[]
+  wallInfo: WallDescriptor[]
+  residuals: Residual[]
+  gapMm: number
+  keepout: Zone[]
+  keeplow: Zone[]
+  selected: Selection
+  unit: Units
+  blockedReason: string | null
+  loadError: string | null
+  /** Set when saving failed (not a 409); cleared by the next successful save. */
+  saveError: string | null
+  /** Set when the last compute failed; exact/issues are then stale. Cleared on the next success. */
+  computeError: string | null
+  load: (id: string) => Promise<void>
+  setRoom: (room: Room) => void
+  select: (sel: Selection) => void
+  setUnit: (unit: Units) => void
+  save: () => Promise<void>
+  /** Save any pending edit now; call on unmount. */
+  flush: () => Promise<void>
+  reset: () => void
+}
+
+const initial = {
+  project: null, exact: null, issues: [], wallInfo: [], residuals: [], gapMm: 0,
+  keepout: [], keeplow: [], selected: null, unit: 'cm' as Units,
+  blockedReason: null, loadError: null, saveError: null, computeError: null,
+}
+
+// Module-level plumbing (timers, sequence numbers) so stale work can be discarded.
+let computeSeq = 0
+let loadSeq = 0
+let computeTimer: ReturnType<typeof setTimeout> | undefined
+let saveTimer: ReturnType<typeof setTimeout> | undefined
+let savePending = false
+let inflight: Promise<void> | null = null
+let saveAgain = false
+
+const errMsg = (e: unknown) => (e instanceof ApiError ? e.detail : e instanceof Error ? e.message : String(e))
+
+function clearTimers() {
+  clearTimeout(computeTimer)
+  clearTimeout(saveTimer)
+  savePending = false
+}
+
+export const useRoomStore = create<RoomState>((set, get) => {
+  const canSave = () => {
+    const s = get()
+    return s.project !== null && s.blockedReason === null && s.loadError === null
+  }
+  const scheduleSave = () => {
+    clearTimeout(saveTimer)
+    savePending = false
+    if (!canSave()) return
+    savePending = true
+    saveTimer = setTimeout(() => void get().save(), AUTOSAVE_MS)
+  }
+
+  async function compute(seq: number, sketch: Room) {
+    try {
+      // 1. orientation: adopt validate's normalized sketch
+      const v1 = await api.post<ValidateResult>('/api/rooms/validate', { room: sketch })
+      if (seq !== computeSeq) return
+      const normalized = v1.room
+      if (JSON.stringify(normalized) !== JSON.stringify(sketch)) {
+        // wall ids may now name different physical walls: drop the selection
+        set((s) => (s.project ? { project: { ...s.project, room: normalized }, selected: null } : {}))
+        scheduleSave()
+      }
+      // 2. reconcile the sketch (display only)
+      const rec = await api.post<ReconcileResult>('/api/rooms/reconcile', { room: normalized })
+      if (seq !== computeSeq) return
+      // 3. issues + derived zones on the exact room
+      const [v2, der] = await Promise.all([
+        api.post<ValidateResult>('/api/rooms/validate', { room: rec.room }),
+        api.post<DerivedResult>('/api/rooms/derived', { room: rec.room }),
+      ])
+      if (seq !== computeSeq) return
+      set({
+        exact: rec.room, gapMm: rec.gap_mm, residuals: rec.residuals,
+        issues: v2.issues, wallInfo: v2.walls, keepout: der.keepout, keeplow: der.keeplow,
+        computeError: null,
+      })
+    } catch (e) {
+      if (seq === computeSeq) set({ computeError: errMsg(e) })
+    }
+  }
+
+  return {
+    ...initial,
+
+    reset: () => {
+      // don't lose an edit made just before leaving: start its PUT now (it captures the current room)
+      if (savePending && canSave()) void get().save()
+      clearTimers()
+      computeSeq++
+      loadSeq++
+      saveAgain = false
+      inflight = null
+      set({ ...initial })
+    },
+
+    load: async (id) => {
+      get().reset()
+      const seq = loadSeq
+      try {
+        const [project, settings] = await Promise.all([
+          api.get<Project>(`/api/projects/${id}`),
+          api.get<AppSettings>('/api/settings').catch(() => null),
+        ])
+        if (seq !== loadSeq) return
+        set({ project, ...(settings ? { unit: settings.units } : {}) })
+        get().setRoom(project.room)
+        clearTimeout(saveTimer) // loading alone is not an edit
+        savePending = false
+      } catch (e) {
+        if (seq !== loadSeq) return
+        const detail = e instanceof ApiError ? e.detail : String(e)
+        set({ loadError: detail, blockedReason: e instanceof ApiError && e.status === 409 ? detail : null })
+      }
+    },
+
+    setRoom: (room) => {
+      const s = get()
+      if (!s.project) return
+      set({ project: { ...s.project, room } })
+      const seq = ++computeSeq
+      clearTimeout(computeTimer)
+      computeTimer = setTimeout(() => void compute(seq, room), COMPUTE_DEBOUNCE_MS)
+      scheduleSave()
+    },
+
+    select: (selected) => set({ selected }),
+    setUnit: (unit) => set({ unit }),
+
+    save: () => {
+      clearTimeout(saveTimer)
+      savePending = false
+      if (!canSave()) return inflight ?? Promise.resolve()
+      if (inflight) {
+        saveAgain = true
+        return inflight
+      }
+      const id = get().project!.id
+      const mine: Promise<void> = (async () => {
+        try {
+          do {
+            saveAgain = false
+            const p = get().project
+            if (!p || p.id !== id || !canSave()) break
+            try {
+              const saved = await api.put<Project>(`/api/projects/${id}`, { room: p.room })
+              // keep the local sketch; only take the server's timestamp
+              set((s) => (s.project?.id === id ? { project: { ...s.project, updated_at: saved.updated_at }, saveError: null } : {}))
+            } catch (e) {
+              if (e instanceof ApiError && e.status === 409) {
+                set({ blockedReason: e.detail })
+                saveAgain = false
+              } else {
+                set({ saveError: errMsg(e) })
+                saveAgain = false
+              }
+            }
+          } while (saveAgain)
+        } finally {
+          saveAgain = false
+        }
+      })()
+      inflight = mine
+      void mine.then(() => {
+        if (inflight === mine) inflight = null
+      })
+      return mine
+    },
+
+    flush: async () => {
+      if (savePending || saveAgain) await get().save()
+      else if (inflight) await inflight
+    },
+  }
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/units.test.ts final/frontend/src/room/units.test.ts
--- base-t1/frontend/src/room/units.test.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/units.test.ts	2026-11-22 22:18:15
@@ -0,0 +1,58 @@
+import { describe, expect, it } from 'vitest'
+import { formatLength, LengthParseError, parseLength } from './units'
+
+describe('parseLength', () => {
+  it('uses the current unit when none is given', () => {
+    expect(parseLength('350', 'cm')).toBe(3500)
+    expect(parseLength('138', 'in')).toBe(3505)
+  })
+  it('accepts comma decimals and explicit units', () => {
+    expect(parseLength('3,5 m', 'cm')).toBe(3500)
+    expect(parseLength('35 cm', 'in')).toBe(350)
+    expect(parseLength('1200mm', 'in')).toBe(1200)
+  })
+  it('lets an explicit unit override the current one', () => {
+    expect(parseLength('3.5m', 'in')).toBe(3500)
+    expect(parseLength('138in', 'cm')).toBe(3505)
+  })
+  it('parses feet and inches', () => {
+    expect(parseLength('11\' 6"', 'cm')).toBe(3505)
+    expect(parseLength('11′ 6″', 'cm')).toBe(3505)
+    expect(parseLength('11ft 6in', 'cm')).toBe(3505)
+    expect(parseLength("11'", 'cm')).toBe(3353)
+    expect(parseLength('5.5ft', 'cm')).toBe(1676)
+    expect(parseLength('6"', 'cm')).toBe(152)
+  })
+  it('rejects garbage, empty, zero and negatives', () => {
+    for (const bad of ['abc', '', '  ', '-5', '0', '0 cm', '5 parsecs', '1.2.3', '12 cm 5']) {
+      expect(() => parseLength(bad, 'cm'), bad).toThrow(LengthParseError)
+    }
+  })
+})
+
+describe('formatLength', () => {
+  it('formats inches as feet and inches', () => {
+    expect(formatLength(3505, 'in')).toBe('11′ 6″')
+  })
+  it('formats cm with one decimal', () => {
+    expect(formatLength(3503, 'cm')).toBe('350.3 cm')
+    expect(formatLength(3500, 'cm')).toBe('350.0 cm')
+  })
+  it('rounds to the nearest eighth and uses fraction glyphs', () => {
+    expect(formatLength(3505 - 3, 'in')).toBe('11′ 5⅞″')
+    expect(formatLength(3505 + 3, 'in')).toBe('11′ 6⅛″')
+    expect(formatLength(3048, 'in')).toBe('10′ 0″')
+    expect(formatLength(254, 'in')).toBe('10″')
+  })
+  it('carries 11 7/8+ into the next foot', () => {
+    expect(formatLength(3657, 'in')).toBe('12′ 0″')
+  })
+})
+
+describe('parseLength allowZero', () => {
+  it('accepts 0 only when allowed; negatives always rejected', () => {
+    expect(parseLength('0', 'cm', { allowZero: true })).toBe(0)
+    expect(() => parseLength('0', 'cm')).toThrow()
+    expect(() => parseLength('-5', 'cm', { allowZero: true })).toThrow()
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/room/units.ts final/frontend/src/room/units.ts
--- base-t1/frontend/src/room/units.ts	1969-12-31 19:00:00
+++ final/frontend/src/room/units.ts	2026-11-22 22:18:15
@@ -0,0 +1,57 @@
+import type { Units } from '../api/types'
+
+export class LengthParseError extends Error {
+  constructor(message: string) {
+    super(message)
+    this.name = 'LengthParseError'
+  }
+}
+
+const MM_PER_INCH = 25.4
+const MM_PER_FOOT = 304.8
+const NUM = String.raw`(\d+(?:\.\d+)?|\.\d+)`
+const FEET_INCHES = new RegExp(String.raw`^${NUM}\s*(?:ft|'|′)\s*(?:${NUM}\s*(?:in|"|″)?)?$`)
+const SINGLE = new RegExp(String.raw`^${NUM}\s*(mm|cm|m|in|ft|"|″|'|′)?$`)
+
+const UNIT_MM: Record<string, number> = {
+  mm: 1,
+  cm: 10,
+  m: 1000,
+  in: MM_PER_INCH,
+  '"': MM_PER_INCH,
+  '″': MM_PER_INCH,
+  ft: MM_PER_FOOT,
+  "'": MM_PER_FOOT,
+  '′': MM_PER_FOOT,
+}
+
+/** Parse user text into integer mm. An explicit unit in the text overrides `unit`. */
+export function parseLength(text: string, unit: Units, opts: { allowZero?: boolean } = {}): number {
+  const s = text.trim().toLowerCase().replace(',', '.')
+  if (s === '') throw new LengthParseError('Enter a length')
+
+  let mm: number
+  const fi = FEET_INCHES.exec(s)
+  if (fi) {
+    mm = parseFloat(fi[1]) * MM_PER_FOOT + (fi[2] ? parseFloat(fi[2]) * MM_PER_INCH : 0)
+  } else {
+    const m = SINGLE.exec(s)
+    if (!m) throw new LengthParseError(`Can't read "${text.trim()}" as a length`)
+    mm = parseFloat(m[1]) * UNIT_MM[m[2] ?? (unit === 'cm' ? 'cm' : 'in')]
+  }
+  const out = Math.round(mm)
+  if (!Number.isFinite(out) || out < 0 || (out === 0 && !opts.allowZero)) throw new LengthParseError(opts.allowZero ? 'Length cannot be negative' : 'Length must be greater than zero')
+  return out
+}
+
+const FRACTIONS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞']
+
+export function formatLength(mm: number, unit: Units): string {
+  if (unit === 'cm') return `${(mm / 10).toFixed(1)} cm`
+  const sign = mm < 0 ? '-' : ''
+  const eighths = Math.round((Math.abs(mm) / MM_PER_INCH) * 8)
+  const feet = Math.floor(eighths / 96)
+  const rem = eighths % 96
+  const inches = `${Math.floor(rem / 8)}${FRACTIONS[rem % 8]}″`
+  return sign + (feet > 0 ? `${feet}′ ${inches}` : inches)
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/settings/ProviderForm.test.tsx final/frontend/src/settings/ProviderForm.test.tsx
--- base-t1/frontend/src/settings/ProviderForm.test.tsx	1969-12-31 19:00:00
+++ final/frontend/src/settings/ProviderForm.test.tsx	2026-11-22 20:14:50
@@ -0,0 +1,34 @@
+import { cleanup, render, screen } from '@testing-library/react'
+import userEvent from '@testing-library/user-event'
+import { afterEach, describe, expect, it, vi } from 'vitest'
+import ProviderForm from './ProviderForm'
+
+function setup() {
+  render(<ProviderForm onSaved={vi.fn()} onCancel={vi.fn()} />)
+  return userEvent.setup()
+}
+
+afterEach(cleanup)
+
+describe('ProviderForm', () => {
+  it('prefills base url when type changes', async () => {
+    const user = setup()
+    await user.selectOptions(screen.getByLabelText('Type'), 'openrouter')
+    expect(screen.getByLabelText('Base URL')).toHaveProperty('value', 'https://openrouter.ai/api/v1')
+  })
+
+  it('requires base url for openai_compatible', async () => {
+    const user = setup()
+    await user.type(screen.getByLabelText('Name'), 'Local')
+    await user.selectOptions(screen.getByLabelText('Type'), 'openai_compatible')
+    await user.click(screen.getByRole('button', { name: 'Save' }))
+    expect(screen.getByText('Base URL is required')).toBeTruthy()
+  })
+
+  it('hides key field for ollama by default', async () => {
+    const user = setup()
+    expect(screen.queryByLabelText('API key')).toBeNull()
+    await user.click(screen.getByLabelText('Uses a key'))
+    expect(screen.getByLabelText('API key')).toBeTruthy()
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/settings/ProviderForm.tsx final/frontend/src/settings/ProviderForm.tsx
--- base-t1/frontend/src/settings/ProviderForm.tsx	1969-12-31 19:00:00
+++ final/frontend/src/settings/ProviderForm.tsx	2026-11-22 20:14:43
@@ -0,0 +1,123 @@
+import { useState } from 'react'
+import { api, ApiError } from '../api/client'
+import {
+  DEFAULT_BASE_URLS,
+  PROVIDER_TYPES,
+  type ProfileResult,
+  type ProviderProfile,
+  type ProviderType,
+} from '../api/types'
+
+interface Props {
+  initial?: ProviderProfile
+  onSaved: (result: ProfileResult) => void
+  onCancel: () => void
+}
+
+export default function ProviderForm({ initial, onSaved, onCancel }: Props) {
+  const editing = initial !== undefined
+  const [name, setName] = useState(initial?.name ?? '')
+  const [type, setType] = useState<ProviderType>(initial?.type ?? 'ollama')
+  const [baseUrl, setBaseUrl] = useState(initial?.base_url ?? DEFAULT_BASE_URLS.ollama ?? '')
+  const [usesKey, setUsesKey] = useState(initial?.has_api_key ?? false)
+  const [apiKey, setApiKey] = useState('')
+  const [error, setError] = useState<string | null>(null)
+  const [busy, setBusy] = useState(false)
+
+  const showKey = type !== 'ollama' || usesKey
+
+  function changeType(next: ProviderType) {
+    setType(next)
+    setBaseUrl(DEFAULT_BASE_URLS[next] ?? '')
+  }
+
+  async function submit(e: React.FormEvent) {
+    e.preventDefault()
+    if (!name.trim()) return setError('Name is required')
+    if (!baseUrl.trim()) return setError('Base URL is required')
+    setError(null)
+    setBusy(true)
+    try {
+      let result: ProfileResult
+      if (editing) {
+        const body: { name: string; base_url: string; api_key?: string } = {
+          name: name.trim(),
+          base_url: baseUrl.trim(),
+        }
+        if (!showKey) body.api_key = '' // key no longer used: remove it
+        else if (apiKey) body.api_key = apiKey // blank = keep saved key
+        result = await api.put<ProfileResult>(`/api/providers/${initial.id}`, body)
+      } else {
+        result = await api.post<ProfileResult>('/api/providers', {
+          name: name.trim(),
+          type,
+          base_url: baseUrl.trim(),
+          api_key: showKey && apiKey ? apiKey : null,
+        })
+      }
+      onSaved(result)
+    } catch (err) {
+      setError(err instanceof ApiError ? err.detail : 'Could not save the provider')
+    } finally {
+      setBusy(false)
+    }
+  }
+
+  return (
+    <form className="provider-form" onSubmit={submit} noValidate>
+      <label>
+        Name
+        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
+      </label>
+      <label>
+        Type
+        <select
+          value={type}
+          disabled={editing}
+          onChange={(e) => changeType(e.target.value as ProviderType)}
+        >
+          {PROVIDER_TYPES.map((t) => (
+            <option key={t} value={t}>
+              {t}
+            </option>
+          ))}
+        </select>
+      </label>
+      <label>
+        Base URL
+        <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
+      </label>
+      {type === 'ollama' && (
+        <label className="inline">
+          <input type="checkbox" checked={usesKey} onChange={(e) => setUsesKey(e.target.checked)} />
+          Uses a key
+        </label>
+      )}
+      {showKey && (
+        <label>
+          API key
+          <input
+            type="password"
+            autoComplete="off"
+            value={apiKey}
+            placeholder={initial?.has_api_key ? 'Saved (leave blank to keep)' : ''}
+            onChange={(e) => setApiKey(e.target.value)}
+          />
+        </label>
+      )}
+      {error && (
+        <p className="form-error" role="alert">
+          {error}
+        </p>
+      )}
+      <div className="form-actions">
+        <button type="submit" disabled={busy}>
+          Save
+        </button>
+        <button type="button" onClick={onCancel}>
+          Cancel
+        </button>
+      </div>
+    </form>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/src/settings/SettingsPage.tsx final/frontend/src/settings/SettingsPage.tsx
--- base-t1/frontend/src/settings/SettingsPage.tsx	1969-12-31 19:00:00
+++ final/frontend/src/settings/SettingsPage.tsx	2026-11-22 20:15:01
@@ -0,0 +1,142 @@
+import { useCallback, useEffect, useState } from 'react'
+import { api, ApiError } from '../api/client'
+import type { AppSettings, ProfileResult, ProviderProfile, TestResult, Units } from '../api/types'
+import ProviderForm from './ProviderForm'
+
+const message = (err: unknown) => (err instanceof ApiError ? err.detail : 'Request failed')
+
+export default function SettingsPage() {
+  const [units, setUnits] = useState<Units | null>(null)
+  const [profiles, setProfiles] = useState<ProviderProfile[]>([])
+  const [editing, setEditing] = useState<ProviderProfile | 'new' | null>(null)
+  const [warning, setWarning] = useState<string | null>(null)
+  const [error, setError] = useState<string | null>(null)
+  const [results, setResults] = useState<Record<string, TestResult | 'testing'>>({})
+
+  const load = useCallback(async () => {
+    try {
+      const [s, p] = await Promise.all([
+        api.get<AppSettings>('/api/settings'),
+        api.get<ProviderProfile[]>('/api/providers'),
+      ])
+      setUnits(s.units)
+      setProfiles(p)
+    } catch (err) {
+      setError(message(err))
+    }
+  }, [])
+
+  useEffect(() => {
+    void load()
+  }, [load])
+
+  async function chooseUnits(next: Units) {
+    try {
+      const s = await api.put<AppSettings>('/api/settings', { units: next })
+      setUnits(s.units)
+    } catch (err) {
+      setError(message(err))
+    }
+  }
+
+  async function remove(p: ProviderProfile) {
+    if (!window.confirm(`Delete provider "${p.name}"?`)) return
+    try {
+      await api.del(`/api/providers/${p.id}`)
+      await load()
+    } catch (err) {
+      setError(message(err))
+    }
+  }
+
+  async function test(p: ProviderProfile) {
+    setResults((r) => ({ ...r, [p.id]: 'testing' }))
+    try {
+      const res = await api.post<TestResult>(`/api/providers/${p.id}/test`, {})
+      setResults((r) => ({ ...r, [p.id]: res }))
+    } catch (err) {
+      setResults((r) => ({ ...r, [p.id]: { ok: false, models: [], error: message(err) } }))
+    }
+  }
+
+  function saved(result: ProfileResult) {
+    setWarning(result.warning)
+    setEditing(null)
+    void load()
+  }
+
+  return (
+    <div className="settings-page">
+      <h1>Settings</h1>
+      {error && (
+        <p className="form-error" role="alert">
+          {error}
+        </p>
+      )}
+
+      <section>
+        <h2>Units</h2>
+        <div role="group" aria-label="Units">
+          {(['cm', 'in'] as const).map((u) => (
+            <button key={u} aria-pressed={units === u} onClick={() => chooseUnits(u)}>
+              {u}
+            </button>
+          ))}
+        </div>
+      </section>
+
+      <section>
+        <h2>AI providers</h2>
+        {warning && <p className="form-warning">{warning}</p>}
+        <ul className="provider-list">
+          {profiles.map((p) => {
+            const res = results[p.id]
+            return (
+              <li key={p.id}>
+                <div>
+                  <strong>{p.name}</strong> <span>{p.type}</span> <code>{p.base_url}</code>
+                  {p.has_api_key && <span className="badge">key saved</span>}
+                </div>
+                <div className="form-actions">
+                  <button onClick={() => setEditing(p)}>Edit</button>
+                  <button onClick={() => remove(p)}>Delete</button>
+                  <button onClick={() => test(p)} disabled={res === 'testing'}>
+                    Test
+                  </button>
+                </div>
+                {res === 'testing' && <p>Testing…</p>}
+                {res && res !== 'testing' && !res.ok && <p className="form-error">{res.error}</p>}
+                {res && res !== 'testing' && res.ok && (
+                  <ul className="model-list">
+                    {res.models.length === 0 && <li>No models found</li>}
+                    {res.models.map((m) => (
+                      <li key={m.id}>
+                        {m.id}
+                        {m.vision === true && (
+                          <span role="img" aria-label="vision">
+                            {' '}
+                            👁
+                          </span>
+                        )}
+                      </li>
+                    ))}
+                  </ul>
+                )}
+              </li>
+            )
+          })}
+        </ul>
+        {editing ? (
+          <ProviderForm
+            key={editing === 'new' ? 'new' : editing.id}
+            initial={editing === 'new' ? undefined : editing}
+            onSaved={saved}
+            onCancel={() => setEditing(null)}
+          />
+        ) : (
+          <button onClick={() => setEditing('new')}>Add provider</button>
+        )}
+      </section>
+    </div>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/tsconfig.app.json final/frontend/tsconfig.app.json
--- base-t1/frontend/tsconfig.app.json	1969-12-31 19:00:00
+++ final/frontend/tsconfig.app.json	2026-11-22 20:09:36
@@ -0,0 +1,26 @@
+{
+  "compilerOptions": {
+    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
+    "target": "es2023",
+    "lib": ["ES2023", "DOM"],
+    "module": "esnext",
+    "types": ["vite/client"],
+    "allowArbitraryExtensions": true,
+    "skipLibCheck": true,
+
+    /* Bundler mode */
+    "moduleResolution": "bundler",
+    "allowImportingTsExtensions": true,
+    "verbatimModuleSyntax": true,
+    "moduleDetection": "force",
+    "noEmit": true,
+    "jsx": "react-jsx",
+
+    /* Linting */
+    "noUnusedLocals": true,
+    "noUnusedParameters": true,
+    "erasableSyntaxOnly": true,
+    "noFallthroughCasesInSwitch": true
+  },
+  "include": ["src"]
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/tsconfig.json final/frontend/tsconfig.json
--- base-t1/frontend/tsconfig.json	1969-12-31 19:00:00
+++ final/frontend/tsconfig.json	2026-11-22 20:09:36
@@ -0,0 +1,7 @@
+{
+  "files": [],
+  "references": [
+    { "path": "./tsconfig.app.json" },
+    { "path": "./tsconfig.node.json" }
+  ]
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/tsconfig.node.json final/frontend/tsconfig.node.json
--- base-t1/frontend/tsconfig.node.json	1969-12-31 19:00:00
+++ final/frontend/tsconfig.node.json	2026-11-22 20:09:36
@@ -0,0 +1,23 @@
+{
+  "compilerOptions": {
+    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.node.tsbuildinfo",
+    "target": "es2023",
+    "lib": ["ES2023"],
+    "types": ["node"],
+    "skipLibCheck": true,
+
+    /* Bundler mode */
+    "module": "nodenext",
+    "allowImportingTsExtensions": true,
+    "verbatimModuleSyntax": true,
+    "moduleDetection": "force",
+    "noEmit": true,
+
+    /* Linting */
+    "noUnusedLocals": true,
+    "noUnusedParameters": true,
+    "erasableSyntaxOnly": true,
+    "noFallthroughCasesInSwitch": true
+  },
+  "include": ["vite.config.ts"]
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/frontend/vite.config.ts final/frontend/vite.config.ts
--- base-t1/frontend/vite.config.ts	1969-12-31 19:00:00
+++ final/frontend/vite.config.ts	2026-11-22 22:22:55
@@ -0,0 +1,18 @@
+import react from '@vitejs/plugin-react'
+import { defineConfig } from 'vitest/config'
+
+// https://vite.dev/config/
+export default defineConfig({
+  plugins: [react()],
+  optimizeDeps: { include: ['three', '@react-three/fiber', '@react-three/drei'] },
+  server: {
+    port: 5173,
+    proxy: {
+      '/api': 'http://127.0.0.1:8000',
+    },
+  },
+  test: {
+    environment: 'jsdom',
+    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
+  },
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/scripts/dev.py final/scripts/dev.py
--- base-t1/scripts/dev.py	1969-12-31 19:00:00
+++ final/scripts/dev.py	2026-11-22 20:12:13
@@ -0,0 +1,75 @@
+"""Start backend (uvicorn) and frontend (vite) together; Ctrl-C stops both."""
+import shutil
+import signal
+import subprocess
+import sys
+import time
+from pathlib import Path
+
+ROOT = Path(__file__).resolve().parent.parent
+IS_WINDOWS = sys.platform == "win32"
+
+
+def _stop(*_args):
+    raise KeyboardInterrupt
+
+
+def _kill_tree(p: subprocess.Popen) -> None:
+    if p.poll() is not None:
+        return
+    if IS_WINDOWS:
+        # terminate() on pnpm.cmd would kill only the wrapper and orphan node/vite.
+        subprocess.run(
+            ["taskkill", "/T", "/F", "/PID", str(p.pid)],
+            stdout=subprocess.DEVNULL,
+            stderr=subprocess.DEVNULL,
+        )
+    else:
+        p.terminate()
+
+
+def _teardown(procs: list) -> None:
+    # Ignore further Ctrl-C / SIGTERM so cleanup always completes.
+    signal.signal(signal.SIGINT, signal.SIG_IGN)
+    signal.signal(signal.SIGTERM, signal.SIG_IGN)
+    for p in procs:
+        _kill_tree(p)
+    for p in procs:
+        try:
+            p.wait(timeout=10)
+        except subprocess.TimeoutExpired:
+            p.kill()
+            p.wait()
+
+
+def main() -> int:
+    pnpm = shutil.which("pnpm.cmd" if IS_WINDOWS else "pnpm")
+    if pnpm is None:
+        print("error: pnpm not found on PATH; install it first (https://pnpm.io)", file=sys.stderr)
+        return 1
+    signal.signal(signal.SIGTERM, _stop)
+    procs: list = []
+    code = 0
+    try:
+        procs.append(subprocess.Popen(
+            [sys.executable, "-m", "uvicorn", "roombuilder.main:create_app",
+             "--factory", "--reload", "--port", "8000"],
+            cwd=ROOT / "backend",
+        ))
+        procs.append(subprocess.Popen([pnpm, "dev"], cwd=ROOT / "frontend"))
+        while True:
+            for p in procs:
+                rc = p.poll()
+                if rc is not None:
+                    print(f"error: a child process exited (code {rc}); shutting down", file=sys.stderr)
+                    code = rc or 1
+                    return code
+            time.sleep(0.5)
+    except KeyboardInterrupt:
+        return 0
+    finally:
+        _teardown(procs)
+
+
+if __name__ == "__main__":
+    sys.exit(main())
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/shared/fixtures/height_cases.json final/shared/fixtures/height_cases.json
--- base-t1/shared/fixtures/height_cases.json	1969-12-31 19:00:00
+++ final/shared/fixtures/height_cases.json	2026-11-22 20:25:53
@@ -0,0 +1,548 @@
+[
+  {
+    "name": "flat ceiling",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500
+    },
+    "x": 2000,
+    "y": 1500,
+    "expected": 2500
+  },
+  {
+    "name": "slope at wall line d=0",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "slopes": [
+        {
+          "id": "s1",
+          "wall_id": "w0",
+          "knee_height": 1000,
+          "angle_deg": 45
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 0,
+    "expected": 1000
+  },
+  {
+    "name": "slope d=500",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "slopes": [
+        {
+          "id": "s1",
+          "wall_id": "w0",
+          "knee_height": 1000,
+          "angle_deg": 45
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 500,
+    "expected": 1500
+  },
+  {
+    "name": "slope d=2000 capped at ceiling",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "slopes": [
+        {
+          "id": "s1",
+          "wall_id": "w0",
+          "knee_height": 1000,
+          "angle_deg": 45
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 2000,
+    "expected": 2500
+  },
+  {
+    "name": "L-room: point behind reflex wall line ignores slope",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 2000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 2000,
+            "y": 2000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w4",
+          "start": {
+            "x": 2000,
+            "y": 4000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w5",
+          "start": {
+            "x": 0,
+            "y": 4000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "slopes": [
+        {
+          "id": "s1",
+          "wall_id": "w2",
+          "knee_height": 1000,
+          "angle_deg": 45
+        }
+      ]
+    },
+    "x": 1000,
+    "y": 3500,
+    "expected": 2500
+  },
+  {
+    "name": "slope ignored beyond the wall's ends",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 2000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 2000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "slopes": [
+        {
+          "id": "s1",
+          "wall_id": "w1",
+          "knee_height": 1000,
+          "angle_deg": 45
+        }
+      ]
+    },
+    "x": 1000,
+    "y": 3500,
+    "expected": 2500
+  },
+  {
+    "name": "beam center line",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "beams": [
+        {
+          "id": "b1",
+          "start": {
+            "x": 0,
+            "y": 1500
+          },
+          "end": {
+            "x": 4000,
+            "y": 1500
+          },
+          "width": 200,
+          "drop": 300
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 1500,
+    "expected": 2200
+  },
+  {
+    "name": "beam edge (distance = width/2)",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "beams": [
+        {
+          "id": "b1",
+          "start": {
+            "x": 0,
+            "y": 1500
+          },
+          "end": {
+            "x": 4000,
+            "y": 1500
+          },
+          "width": 200,
+          "drop": 300
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 1600,
+    "expected": 2200
+  },
+  {
+    "name": "just outside beam width",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "beams": [
+        {
+          "id": "b1",
+          "start": {
+            "x": 0,
+            "y": 1500
+          },
+          "end": {
+            "x": 4000,
+            "y": 1500
+          },
+          "width": 200,
+          "drop": 300
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 1601,
+    "expected": 2500
+  },
+  {
+    "name": "beyond beam end",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "beams": [
+        {
+          "id": "b1",
+          "start": {
+            "x": 0,
+            "y": 1500
+          },
+          "end": {
+            "x": 4000,
+            "y": 1500
+          },
+          "width": 200,
+          "drop": 300
+        }
+      ]
+    },
+    "x": 4200,
+    "y": 1500,
+    "expected": 2500
+  }
+]
