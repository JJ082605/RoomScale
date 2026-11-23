# Review package: head-t1 -> head-t1-fix1 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files backend/pyproject.toml and backend/pyproject.toml differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t1/backend/pyproject.toml head-t1-fix1/backend/pyproject.toml
--- head-t1/backend/pyproject.toml	2026-11-22 20:06:55
+++ head-t1-fix1/backend/pyproject.toml	2026-11-22 20:08:40
@@ -18,10 +18,13 @@
 ]
 
 [project.optional-dependencies]
 dev = ["pytest"]
 
 [tool.setuptools.packages.find]
 include = ["roombuilder*"]
 
 [tool.pytest.ini_options]
 testpaths = ["tests"]
+filterwarnings = [
+  "ignore:Using `httpx` with `starlette.testclient` is deprecated:starlette.exceptions.StarletteDeprecationWarning",
+]
