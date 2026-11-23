# Review package: head-t7 -> head-t6-fix1 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files backend/roombuilder/storage/projects.py and backend/roombuilder/storage/projects.py differ
Files backend/tests/test_projects.py and backend/tests/test_projects.py differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t7/backend/roombuilder/storage/projects.py head-t6-fix1/backend/roombuilder/storage/projects.py
--- head-t7/backend/roombuilder/storage/projects.py	2026-11-22 20:16:18
+++ head-t6-fix1/backend/roombuilder/storage/projects.py	2026-11-22 20:19:50
@@ -39,24 +39,32 @@
         os.replace(tmp, path)
     except BaseException:
         Path(tmp).unlink(missing_ok=True)
         raise
 
 
 def load_project(data_dir: Path, id: str) -> Project:
     path = project_path(data_dir, id)
     unreadable = f"This project file could not be read ({path.name})."
     try:
-        data = json.loads(path.read_text(encoding="utf-8"))
-    except (json.JSONDecodeError, UnicodeDecodeError, OSError) as e:
-        if isinstance(e, FileNotFoundError):
-            raise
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
         raise ProjectLoadError(f"{unreadable} It is not valid JSON.") from e
     if not isinstance(data, dict):
         raise ProjectLoadError(f"{unreadable} Unexpected contents.")
     version = data.get("schema_version", 1)
     if not isinstance(version, int) or isinstance(version, bool):
         raise ProjectLoadError(f"{unreadable} Invalid schema version.")
     if version > CURRENT_SCHEMA_VERSION:
         raise ProjectLoadError(
             "This project was made by a newer version of Room Builder "
             f"(file version {version}, this app supports {CURRENT_SCHEMA_VERSION}). "
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t7/backend/tests/test_projects.py head-t6-fix1/backend/tests/test_projects.py
--- head-t7/backend/tests/test_projects.py	2026-11-22 20:16:02
+++ head-t6-fix1/backend/tests/test_projects.py	2026-11-22 20:19:49
@@ -72,10 +72,20 @@
     p = _create(client)
     r = client.put(f"/api/projects/{p['id']}", json={"name": "Renamed"})
     assert r.status_code == 200 and r.json()["name"] == "Renamed"
     assert client.delete(f"/api/projects/{p['id']}").status_code == 204
     assert client.get(f"/api/projects/{p['id']}").status_code == 404
 
 
 def test_invalid_id_404(client):
     assert client.get("/api/projects/..%2Fx").status_code == 404
     assert client.get("/api/projects/nothex").status_code == 404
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
