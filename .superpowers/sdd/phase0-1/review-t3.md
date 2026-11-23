# Review package: base-t3 -> head-t3 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Only in backend/roombuilder: ai
Only in backend/roombuilder/api: providers.py
Files backend/roombuilder/main.py and backend/roombuilder/main.py differ
Files backend/tests/conftest.py and backend/tests/conftest.py differ
Only in backend/tests: test_profiles.py

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t3/backend/roombuilder/ai/models.py head-t3/backend/roombuilder/ai/models.py
--- base-t3/backend/roombuilder/ai/models.py	1969-12-31 19:00:00
+++ head-t3/backend/roombuilder/ai/models.py	2026-11-22 20:11:31
@@ -0,0 +1,22 @@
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t3/backend/roombuilder/ai/profiles.py head-t3/backend/roombuilder/ai/profiles.py
--- base-t3/backend/roombuilder/ai/profiles.py	1969-12-31 19:00:00
+++ head-t3/backend/roombuilder/ai/profiles.py	2026-11-22 20:11:31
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t3/backend/roombuilder/ai/secrets.py head-t3/backend/roombuilder/ai/secrets.py
--- base-t3/backend/roombuilder/ai/secrets.py	1969-12-31 19:00:00
+++ head-t3/backend/roombuilder/ai/secrets.py	2026-11-22 20:11:31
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t3/backend/roombuilder/api/providers.py head-t3/backend/roombuilder/api/providers.py
--- base-t3/backend/roombuilder/api/providers.py	1969-12-31 19:00:00
+++ head-t3/backend/roombuilder/api/providers.py	2026-11-22 20:11:31
@@ -0,0 +1,70 @@
+import sqlite3
+from typing import Self
+
+from fastapi import APIRouter, Depends, HTTPException, Response
+from pydantic import BaseModel, Field, model_validator
+
+from roombuilder.ai.models import DEFAULT_BASE_URLS, ProviderProfile, ProviderType
+from roombuilder.ai.profiles import ProfileStore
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t3/backend/roombuilder/main.py head-t3/backend/roombuilder/main.py
--- base-t3/backend/roombuilder/main.py	2026-11-22 20:07:46
+++ head-t3/backend/roombuilder/main.py	2026-11-22 20:11:31
@@ -1,27 +1,28 @@
 import os
 from pathlib import Path
 
 from fastapi import FastAPI
 
-from roombuilder.api import settings
+from roombuilder.api import providers, settings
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
 
     @app.get("/api/health")
     def health() -> dict:
         return {"ok": True, "version": VERSION}
 
     app.include_router(settings.router, prefix="/api")
+    app.include_router(providers.router, prefix="/api")
     return app
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t3/backend/tests/conftest.py head-t3/backend/tests/conftest.py
--- base-t3/backend/tests/conftest.py	2026-11-22 20:06:55
+++ head-t3/backend/tests/conftest.py	2026-11-22 20:11:15
@@ -1,10 +1,41 @@
 import pytest
 from fastapi.testclient import TestClient
 
 from roombuilder.main import create_app
 
 
 @pytest.fixture
 def client(tmp_path):
     with TestClient(create_app(tmp_path)) as c:
         yield c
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t3/backend/tests/test_profiles.py head-t3/backend/tests/test_profiles.py
--- base-t3/backend/tests/test_profiles.py	1969-12-31 19:00:00
+++ head-t3/backend/tests/test_profiles.py	2026-11-22 20:11:15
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
