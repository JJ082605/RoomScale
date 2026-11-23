# Task 7 report: Room validation, orientation, wall descriptors

**Status:** DONE

## Implemented
- `wall_length(room, wall_id) -> float` (Euclidean; raises `KeyError` for an unknown id).
- `normalize_orientation(room) -> Room`: returns the room unchanged if < 3 walls or signed area >= 0 (Shapely `signed_area` on a `LinearRing`). Otherwise reverses wall order (keeps `walls[0]` first: `walls[:1] + walls[:0:-1]`) and remaps doors, windows, slopes, `wall_measurements` and `closure_wall_id`. Diagonals are left alone (reasoning below). Openings/slopes/measurements that point at a wall id that does not exist are left unchanged.
- `RoomIssue(code, message, element_id)` and `validate_room(room)` with all 9 codes from the brief. Thresholds: wall < 10 mm, ceiling < 1500 mm.
  - With < 3 walls: `too_few_walls`, and the polygon checks (zero-length, self-intersection, beams) are skipped.
  - When the polygon is invalid, beam checks are skipped.
  - Beam check: the beam centerline must be `covered` by the polygon (touching a wall is fine). Beam width is ignored.
  - Overlap: doors and windows together, checked per wall. Intervals must share positive length to overlap, so openings that only touch are allowed. One issue per overlapping pair, `element_id` = the second opening.
- `WallDescriptor(wall_id, length:int, has_door, has_window, is_longest)` and `wall_descriptors(room)`. Every wall whose rounded length equals the maximum gets `is_longest` (ties all true).
- `POST /api/rooms/validate {room}` returns `{room: normalized, issues, walls}`. It normalizes first, then validates and builds descriptors on the normalized room.

## Files
- Created `/Users/pigeon/Project Heather/backend/roombuilder/geometry/validate.py`
- Created `/Users/pigeon/Project Heather/backend/roombuilder/api/rooms.py`
- Modified `/Users/pigeon/Project Heather/backend/roombuilder/main.py` (imports `rooms`, mounts the router at `/api`)
- Created `/Users/pigeon/Project Heather/backend/tests/test_validate.py` (13 tests: the brief's 7 plus 6 extra)

## TDD
- RED: `ModuleNotFoundError: No module named 'roombuilder.geometry.validate'`. Collection error, 0 tests run.
- GREEN: `tests/test_validate.py`: 13 passed in 0.04s. Full suite: 45 passed in 0.17s, no warnings.

Extra tests beyond the brief:
- `test_touching_openings_do_not_overlap`
- `test_other_issue_codes`: too_few_walls, zero_length_wall, slope_wall_missing, beam inside/outside, ceiling at 1499 and 1500
- `test_wall_length`
- `test_normalize_cw_moves_all_wall_attachments`: window offset mirror, slope, every measurement, closure_wall_id, start corners kept per id, diagonals unchanged and their length still matches the corners
- `test_normalize_ccw_unchanged`
- `test_validate_endpoint_normalizes`

## Remap reasoning
In the old clockwise room, wall i has id ids[i] and start v[i], and runs v[i] -> v[i+1]. The new order is the reverse sequence, so wall ids[j] (start v[j]) is followed by ids[j-1] and now runs v[j] -> v[j-1].

So the physical segment v[i]–v[i+1] now belongs to id ids[i+1], running in the opposite direction. The mapping is `moved[ids[i]] = ids[(i+1) % n]`, applied to:
- opening `wall_id`
- slope `wall_id`
- `wall_measurements` keys
- `closure_wall_id`

Openings measured from the new start corner v[i+1] cover [L-offset-width, L-offset]. That gives offset' = L - offset - width, and the door hinge flips start<->end so the hinge stays at the same physical point.

Every id keeps its start point, so corner ids do not change and diagonals (a/b = wall start corners) need no remap. A test checks this: each id has the same start before and after, and math.dist between the diagonal's corners equals its length.

### Normalize test geometry (the ruling)
The brief has the door at offset 500 with hinge `start`. The ruling requires the physical range [500, 1400], the hinge at x=500, and the flag to go start->end. All three hold only if, before normalizing, the y=0 wall runs in the +x direction. In a clockwise room that means the interior lies at y<0.

So the test room is the 4000×3000 rectangle (0,0),(4000,0),(4000,-3000),(0,-3000), which has signed area -12e6.

After normalizing:
- The door is on `w2`, which now runs (4000,0) -> (0,0).
- offset = 2600 and hinge = `end`.
- The physical range is [500, 1400] and the hinge is at x=500.
- `wall_measurements[w2] == 4001`, the old w1 value.

If you build the "same" room as (0,0)..(4000,3000), the physical hinge cannot be at x=500 with offset 500 and a start->end swap.

## Self-review
- Matches the brief's names, codes, thresholds and response shape. Tasks 8 and 9 can import `normalize_orientation` and `wall_length` from `roombuilder.geometry.validate`.
- `normalize_orientation` is pure: it uses `model_copy`, so the input room is not changed.
- `validate_room` does not normalize the room itself; the API does that first. Offset range and overlap checks give the same result in either orientation.
- YAGNI: no response_model decorators beyond the return annotation, and no extra endpoints.

## Concerns
1. For walls that are not axis-aligned, L is a float, so offset' is rounded to whole mm. A diagonal wall's opening can move by up to 0.5 mm per normalization. This is negligible, and it only happens once because the result is CCW.
2. Ties in `is_longest`: all tied walls are marked longest, compared on rounded mm. Change this if the frontend wants exactly one.
3. Beam containment checks only the centerline, not the beam's width footprint.
4. Bowtie and other self-intersecting polygons: the area sign is not meaningful, so normalization may or may not reverse them. This does no harm, because `self_intersection` is reported either way.

## Fix round 1: wall thickness now follows its physical segment

**Finding (Important):** `normalize_orientation` left `Wall.thickness` on the Wall object, but after the reorder the wall with id ids[j] covers the segment old wall ids[j-1] covered. As a result, thickness ended up on the wrong segment.

**Change:** in `/Users/pigeon/Project Heather/backend/roombuilder/geometry/validate.py`, `normalize_orientation` now builds each wall as `w.model_copy(update={"thickness": room.walls[j - 1].thickness})` before reordering. When j=0, `room.walls[-1]` gives the wrap-around from the last wall.

A comment at the reorder explains the rule for future fields. Fields tied to a corner, such as `start`, stay on their id. Fields tied to a segment, such as `thickness` and any future ones, must shift by one. Today `Wall` has only `id`, `start` and `thickness`, so no other field needed this change.

**Test added:** `test_normalize_cw_thickness_follows_physical_segment`. It uses the clockwise test room with thicknesses 300/150/200/250 on w1..w4 and checks the thickness of each physical segment after normalizing, using `_wall_on`.

**Commands and output:**
- RED, `../venv/bin/python -m pytest tests/test_validate.py -v`: 1 failed, 13 passed (`assert 150 == 300`, the y=0 segment had picked up w2's thickness).
- GREEN, same command: 14 passed in 0.02s.
- Full suite, `../venv/bin/python -m pytest`: 63 passed in 0.19s. This includes `tests/test_derived.py`, which imports `normalize_orientation`.
- I did not touch `derived.py` or `api/rooms.py`.
