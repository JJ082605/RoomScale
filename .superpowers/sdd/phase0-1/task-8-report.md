# Task 8 report
Status: DONE.
Files: backend/roombuilder/geometry/derived.py (height_at, keepout_zones, keeplow_zones, Zone, WINDOW_KEEP_LOW_DEPTH_MM), backend/roombuilder/api/rooms.py (POST /api/rooms/derived, normalizes orientation first), backend/tests/test_derived.py, shared/fixtures/height_cases.json (9 cases, each {name, room, x, y, expected}).
TDD: RED = ModuleNotFoundError on roombuilder.geometry.derived at collection. GREEN = 16 passed in test_derived.py; full suite 62 passed.
Choices: slope d<0 clamps to d=0 (knee height); door swing polygon = hinge point + 17 arc points (16 segments), hinge "end" mirrors toward -wall direction; window rect polygon corners order: wall-start-side, wall-end-side, then inward; Zone.max_height is None for doors. Wall frame helper is local to derived.py (validate.py has no frame helper, only wall_length).
Self-review: fixture rooms use only default-valued fields besides walls/slopes/beams, so they parse in Pydantic and TS. Beam edge case (distance == width/2) is inclusive, covered by fixture.
Concerns: none. Zone.element_id is required str; TS port must mirror the d<0 clamp and the inclusive beam edge.

## Fix round 1
Changes (derived.py, fixture, tests; rooms.py untouched):
1. Slope applies only where projection t in [0, wall length] and d >= -1 mm (d in [-1,0] -> knee); else ignored. Docstring updated. Fixture: removed the clamp case, added "L-room: point behind reflex wall line ignores slope" (expects 2500) and "slope ignored beyond the wall's ends" (expects 2500).
2. _wall_frame returns None for missing/zero-length walls; slopes, doors, windows on them are skipped (no 500). Endpoint tests for missing wall and zero-length wall: 200, empty zones.
3. Zones always emitted CCW (shapely orient); tests for both hinges.
4. Door/window zones clipped to the room polygon (skipped if room polygon invalid or <3 walls); multi-part -> largest Polygon, empty -> dropped. Test: 3000 mm door near the L-room reflex corner stays inside and is smaller than the full sector.
Commands: `../venv/bin/python -m pytest tests/test_derived.py` -> 23 passed; full backend suite -> 79 passed (after final test tweak, see above run).
