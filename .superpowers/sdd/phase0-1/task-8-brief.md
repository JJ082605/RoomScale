### Task 8: Derived geometry (height field, keep-out and keep-low zones)

**Files:**
- Create: `backend/roombuilder/geometry/derived.py`, `shared/fixtures/height_cases.json`
- Modify: `backend/roombuilder/api/rooms.py` (add `POST /api/rooms/derived`)
- Test: `backend/tests/test_derived.py`

**Interfaces:**
- Consumes: `Room` (Task 6); a room already normalized by Task 7.
- Produces:
  - `height_at(room, x: float, y: float) -> float`: the minimum of
    - the ceiling height;
    - for each slope: `knee_height + d * tan(angle)`, where `d` is the perpendicular distance from the slope's wall line toward the inside, applying only where that value is below the ceiling;
    - for each beam: `ceiling_height - drop`, wherever the distance from the point to the beam segment is ≤ `width / 2`.
  - `keepout_zones(room) -> list[Zone(kind="door_swing", element_id, polygon: list[Point])]`: for in-swinging doors, the quarter-circle polygon (16 segments) of radius `width` centered at the hinge point, inside the room. Out-swinging doors produce nothing.
  - `keeplow_zones(room) -> list[Zone(kind="window", element_id, polygon, max_height=sill_height)]`: a rectangle `width × 500 mm` in front of each window. Define the constant `WINDOW_KEEP_LOW_DEPTH_MM = 500`.
  - `POST /api/rooms/derived {room}` → `{keepout: [...], keeplow: [...]}`.
  - Shared fixture `height_cases.json`: `[{room: Room, x, y, expected: float}]`, at least 6 cases:
    - a flat ceiling;
    - points under a slope at d = 0, 500 and 2000 (the last one capped at the ceiling);
    - on a beam's center line;
    - just outside a beam's width.
- [ ] **Step 1: Write the fixture and failing tests:**
  - `test_height_cases_fixture` (parametrized over the JSON, `abs=0.5`).
  - `test_slope_45deg`: knee 1000, 45°, d=500 → 1500.
  - `test_door_swing_quarter_circle`: an in-swinging door, width 800 → polygon area ≈ π·800²/4 within 2%, with every point inside the room.
  - `test_out_swing_no_keepout`.
  - `test_window_keeplow_rect`: area = width × 500, `max_height` = sill.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_derived.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement.** The inward normal of wall `i` on a counter-clockwise polygon is the wall direction rotated +90°.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: all pass.

