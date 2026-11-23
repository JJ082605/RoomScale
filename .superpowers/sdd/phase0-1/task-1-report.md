# Task 1 Report

Status: DONE_WITH_CONCERNS

## Implemented
- backend/pyproject.toml (setuptools, deps per brief, dev=pytest, pytest testpaths)
- roombuilder/main.py: create_app(data_dir=None) (env ROOMBUILDER_DATA_DIR or ~/RoomBuilder, creates projects/ and catalog.db), app.state.data_dir, GET /api/health
- roombuilder/storage/db.py: connect (creates only `settings` table, per controller ruling), get_setting, set_setting (upsert)
- roombuilder/api/settings.py: per-request connection dependency (closed in finally); GET/PUT /api/settings, units Literal["cm","in"] (422 otherwise)
- tests/conftest.py (client fixture), tests/test_settings_api.py (5 tests)

## TDD
RED: `cd backend && ../venv/bin/python -m pytest tests/test_settings_api.py`
  -> `ModuleNotFoundError: No module named 'roombuilder.main'` (conftest import error)
GREEN: same command with -v -> 5 passed, 1 warning in 0.05s

Install: all deps (fastapi 0.165, shapely 2.2.0, numpy 2.5.5, scipy 1.18.1, etc.) installed on Python 3.14.6 without issue.

## Self-review
Matches brief; no extra features. Tests check real behavior (persistence via separate per-request connections, file/dir existence).

## Concerns
- Output not pristine: 1 warning, `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead` (from fastapi/testclient.py import). I tried `pip install httpx2`; the permission classifier denied it, so I did not work around it. Options: allow installing httpx2 (and add to dev deps), or add a pytest filterwarnings ignore for that message. Controller to decide.

## Fix round 1
Change: added to `[tool.pytest.ini_options]` in backend/pyproject.toml a `filterwarnings` entry ignoring only
"Using `httpx` with `starlette.testclient` is deprecated" (category starlette.exceptions.StarletteDeprecationWarning).
Command: `cd backend && ../venv/bin/python -m pytest -v`
Output: `5 passed in 0.05s` (zero warnings). The earlier concern is resolved.
