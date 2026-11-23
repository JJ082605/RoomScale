# Task 6 report
Implemented geometry/room.py models, storage/projects.py (atomic save, migrations, ProjectLoadError, list with error), api/projects.py (5 endpoints, id regex [0-9a-f]{32} else 404), mounted in main.py.
Files: backend/roombuilder/geometry/{__init__,room}.py, storage/projects.py, api/projects.py, main.py (edit), tests/test_room_models.py, tests/test_projects.py.
RED: collection ModuleNotFoundError roombuilder.geometry. GREEN: 9 new tests pass; full suite 32 passed.
Notes: tests are 9 (brief said 7; added put/delete and invalid-id). DELETE returns 204. Missing schema_version treated as 1. Broken files listed with name=id, updated_at=None. PUT validates the existing file first (409, untouched).

## Fix round 1
Change: load_project now separates read errors. Non-FileNotFound OSError -> "This project file could not be read (I/O error: <ExcName>)."; invalid JSON/undecodable keeps "not valid JSON". FileNotFoundError still 404.
Test: test_io_error_returns_409_distinct_from_invalid_json (projects/<id>.json is a directory). RED: 1 failed (old message said not valid JSON). GREEN: test_projects.py 8 passed; full backend suite 46 passed.
