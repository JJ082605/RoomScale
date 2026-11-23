### Task 7: Room validation, orientation and wall descriptors

**Files:**
- Create: `backend/roombuilder/geometry/validate.py`, `backend/roombuilder/api/rooms.py`
- Test: `backend/tests/test_validate.py`

**Interfaces:**
- Consumes: `Room` and friends (Task 6).
- Produces:
  - `wall_length(room, wall_id) -> float`.
  - `normalize_orientation(room) -> Room`. If the polygon is clockwise (signed area < 0), it reverses the wall order and remaps every element attached to a wall:
    - The reversed wall from old `v[i+1]` to old `v[i]` takes old wall `i+1`'s id and start point.
    - Door/window offset becomes `L - offset - width`.
    - Door hinge `start` and `end` swap.
    - Slopes keep their physical wall.
    - Wall measurements move with their physical wall.
  - `RoomIssue(code: str, message: str, element_id: str | None)`. Codes:
    - `too_few_walls` (< 3)
    - `zero_length_wall` (< 10 mm)
    - `self_intersection` (Shapely `is_valid` on the polygon)
    - `opening_wall_missing`
    - `opening_out_of_wall` (offset < 0 or offset + width > wall length)
    - `openings_overlap` (on the same wall)
    - `slope_wall_missing`
    - `beam_outside_room`
    - `ceiling_too_low` (< 1500 mm)
  - `validate_room(room) -> list[RoomIssue]`.
  - `WallDescriptor(wall_id, length: int, has_door: bool, has_window: bool, is_longest: bool)`; `wall_descriptors(room) -> list[WallDescriptor]`.
  - `POST /api/rooms/validate {room}` → `{room: <normalized>, issues: [...], walls: [WallDescriptor]}`.
- [ ] **Step 1: Write failing tests:**
  - `test_valid_rectangle_no_issues`.
  - `test_bowtie_self_intersection`.
  - `test_door_past_wall_end`: a 900 mm door at offset 3500 on a 4000 mm wall → `opening_out_of_wall`.
  - `test_overlapping_window_and_door`.
  - `test_orphan_opening` → `opening_wall_missing`.
  - `test_descriptors_longest_and_flags`.
  - **Review Focus 1:** `test_normalize_cw_preserves_openings`. Build the same 4000×3000 room clockwise, with a door at offset 500, width 900 on the bottom wall (y=0) and hinge `start`. After normalizing: the polygon is counter-clockwise; the door sits on the wall whose segment spans y=0; the door's physical x-range is still [500, 1400] (or the mirrored equivalent with the hinge swapped so the hinge's physical position is unchanged); and the wall measurement for that physical wall is preserved.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_validate.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement.** Use Shapely `Polygon` for validity and area sign. Check overlaps with interval intersection per wall.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 7 passed.

