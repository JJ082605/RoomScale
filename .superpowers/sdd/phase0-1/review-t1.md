# Review package: base-t1 -> head-t1 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Only in head-t1: backend

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/pyproject.toml head-t1/backend/pyproject.toml
--- base-t1/backend/pyproject.toml	1969-12-31 19:00:00
+++ head-t1/backend/pyproject.toml	2026-11-22 20:06:55
@@ -0,0 +1,27 @@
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/api/settings.py head-t1/backend/roombuilder/api/settings.py
--- base-t1/backend/roombuilder/api/settings.py	1969-12-31 19:00:00
+++ head-t1/backend/roombuilder/api/settings.py	2026-11-22 20:07:46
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/main.py head-t1/backend/roombuilder/main.py
--- base-t1/backend/roombuilder/main.py	1969-12-31 19:00:00
+++ head-t1/backend/roombuilder/main.py	2026-11-22 20:07:46
@@ -0,0 +1,27 @@
+import os
+from pathlib import Path
+
+from fastapi import FastAPI
+
+from roombuilder.api import settings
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
+    return app
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/roombuilder/storage/db.py head-t1/backend/roombuilder/storage/db.py
--- base-t1/backend/roombuilder/storage/db.py	1969-12-31 19:00:00
+++ head-t1/backend/roombuilder/storage/db.py	2026-11-22 20:07:46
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/conftest.py head-t1/backend/tests/conftest.py
--- base-t1/backend/tests/conftest.py	1969-12-31 19:00:00
+++ head-t1/backend/tests/conftest.py	2026-11-22 20:06:55
@@ -0,0 +1,10 @@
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
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t1/backend/tests/test_settings_api.py head-t1/backend/tests/test_settings_api.py
--- base-t1/backend/tests/test_settings_api.py	1969-12-31 19:00:00
+++ head-t1/backend/tests/test_settings_api.py	2026-11-22 20:06:55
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
