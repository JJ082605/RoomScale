# Task 9 report: Measurement reconciliation (closure gap + diagonals)

Status: DONE

## Implemented
- `reconcile(room) -> ReconcileResult(room, gap_mm, residuals)`, plus `Residual(ref_id, kind, measured, actual, delta)`.
- Traverse when there are no diagonals; least squares (`scipy.optimize.least_squares`) when there are.
- `POST /api/rooms/reconcile {room}` runs `normalize_orientation` first (controller ruling) and returns a `ReconcileResult`.

## Files
- Created: `/Users/pigeon/Project Heather/backend/roombuilder/geometry/reconcile.py`
- Modified: `/Users/pigeon/Project Heather/backend/roombuilder/api/rooms.py` (one import, plus the `reconcile_room` endpoint that reuses `ValidateBody`)
- Created: `/Users/pigeon/Project Heather/backend/tests/test_reconcile.py` (9 tests)

## TDD
- RED: `pytest tests/test_reconcile.py -v` failed at collection with `ModuleNotFoundError: No module named 'roombuilder.geometry.reconcile'` (1 error, interrupted).
- GREEN: `9 passed in 0.06s`.
- Full suite: `72 passed in 0.21s`, with no warnings.

Tests:
- The 5 brief tests:
  - rectangle no gap
  - gap on w4: 32, vertices unchanged, w4 delta −32
  - closure w2: exact corners `[(0,-32),(4000,-32),(4000,3000),(0,3000)]` from the controller hand-check, w1/w3/w4 lengths and directions kept, width 4000
  - skewed quad with diagonal: max error after Kabsch alignment < 5 mm (actual about 1 mm)
  - impossible triangle: parametrized over traverse and least squares, no crash, non-zero residuals
- Extras:
  - `test_no_measurements_reproduces_sketch` (renamed from `test_no_measurements_is_idempotent`): a skewed quad with no measurements comes back with exactly the same vertices, gap 0 and no residuals. (CORRECTED: this is "a sketch with no measurements passes through unchanged". It is not idempotence under feeding the output back in, which isn't a supported use; see fix round 1.)
  - `test_other_room_fields_untouched`: doors, slopes, ceiling and so on come back identical; only the walls change.
  - `test_reconcile_endpoint_normalizes`: a clockwise input is normalized. The measurement and closure id follow the physical segment, the gap is 32 and the output is CCW.

## Algorithm notes
- **Traverse:**
  - k is the index of `closure_wall_id`, or the last wall when it is None or unknown.
  - Start at `walls[k+1].start`. Walk walls k+1 … k−1, each with its current unit direction and its measured length (or its current length if unmeasured).
  - The end point is the new `walls[k].start`.
  - `gap_mm` is the distance from (that point + wall k's direction × wall k's measured length) to `walls[k+1].start`. It is 0 when wall k is unmeasured.
  - The gap is computed from floats, before rounding.
- **Least squares:**
  - Parameters: wall 0's length t, so v1 = v0 + t·u0 with v0 and u0 fixed, plus the free x and y of corners 2..n−1, giving 2n−3 parameters.
  - Residuals:
    - measured wall: `len − measured`
    - diagonal: `dist − length` (corners are the walls' START points)
    - corner angle: `50 × Δturn_angle` (rad), with Δ taken against the current turn angle and wrapped to [−π, π)
  - Starts from the current vertices, default TRF solver.
  - `gap_mm` is the RMS of the wall and diagonal residuals, measured on the rounded output room (the same numbers the residual list reports).
- Output vertices are rounded to whole mm. Every other field is copied unchanged.
- Residuals are always computed on the output room: `delta = actual − measured`.
- Rooms with fewer than 3 walls come back unchanged, with residuals and gap 0.

## Self-review
- Reuses `wall_length`. Orientation is handled only at the API (by the ruling); reconcile itself doesn't depend on orientation.
- The skewed-quad fit lands at `(0,0),(4000,0),(4299,3000),(-1,2800)`, with gap about 0.37 mm.
- The impossible triangle comes back with RMS gap about 316 and residuals of a few hundred mm. It does not crash.

## Concerns / decisions to flag
1. (SUPERSEDED by fix round 1; the earlier claim that "the traverse path is exactly idempotent" was WRONG. Feeding output back changes the traverse too, because the closure wall's direction is recomputed from the new vertices.) **The least-squares path isn't exactly idempotent on its first re-run.** The angle prior pulls toward the current shape, so feeding the result back in can move a corner by 1 mm once. For the skewed quad, (4299,3000) became (4300,3000), and it then stays fixed for 8+ iterations, so there is no drift. If the frontend reconciles on every edit, users may see one 1 mm settle. The traverse path is exactly idempotent.
2. (Addressed in fix round 1: `validate_room` now reports these.) **Unknown references are ignored silently.** Diagonals whose `a`/`b` aren't wall ids are skipped, and so are measurements for unknown wall ids. This avoids a 500 error; validation doesn't flag these today.
3. **Zero-length walls in the traverse** get a zero direction vector, so a measurement on a wall that is currently zero-length can't push the walk anywhere. This is an edge case and validation already flags `zero_length_wall`.
4. Openings keep their offsets even if their wall shrinks, as instructed. Validation will flag them.


---

# Fix round 1 (review outcome + controller rulings)

Ruling applied: the frontend keeps the SKETCH as the source of truth and only displays reconcile's output. The algorithm is unchanged.

## Changes
1. **Contract docstring.** The module docstring in `backend/roombuilder/geometry/reconcile.py` now says:
   - reconcile is a pure function of the sketch;
   - it never mutates its input and is deterministic;
   - callers must not feed its output back in;
   - the traverse uses the sketch's drawn directions (feeding the output back would carry the previous closure choice forward);
   - unknown references are skipped here and reported by `validate_room`.
2. **Tests (`backend/tests/test_reconcile.py`).** They use the reviewer's 5-wall room. Drawn vertices: (0,0), (4000,0), (4100,2900), (1000,3400), (-300,1750). Measurements w1..w5 = 3950/2903/3150/2251/1803. The diagonal is d1 (w1 to w3), 5000.
   - `test_does_not_mutate_input[traverse|least_squares]`: compares the room to a deep copy taken before the call.
   - `test_deterministic[traverse|least_squares]`: repeated calls, and a call on a deep copy, give identical `ReconcileResult`s.
   - `test_closure_choice_independent_of_previous_choice`: computes w2, then w5, then w2 again, all from the same sketch. The two w2 results are identical. The non-closure walls hit their measurements (±1 mm), the closure wall carries the residual, and the gap is the same for both closure choices.
   - The existing `test_no_measurements_is_idempotent` is renamed `test_no_measurements_reproduces_sketch`. The inaccurate idempotence claims in this report are corrected above.
3. **Stale references (`backend/roombuilder/geometry/validate.py`, `validate_room`).** New issue codes:
   - `unknown_closure_wall` (element_id None). Message: "The wall chosen to absorb the closure gap (X) does not exist."
   - `diagonal_corner_missing` (element_id = diagonal id). Message: "Diagonal D is measured from the corner of wall X, which does not exist." It lists every missing corner.
   - `measurement_wall_missing` (element_id = the key). Message: "There is a measurement for wall X, which does not exist."
   - Tests in `backend/tests/test_validate.py`: `test_unknown_closure_wall`, `test_diagonal_corner_missing` (valid, bad-a and bad-b cases), `test_measurement_wall_missing`.
   - reconcile still skips unknown references, so it doesn't crash.
4. **Least-squares warning.** There is a module logger, `logging.getLogger(__name__)`. If `least_squares(...).success` is False, it logs `logger.warning("Least-squares reconcile did not converge: %s", fit.message)`. `ReconcileResult`'s shape is unchanged.
   - `test_failed_fit_logs_warning` monkeypatches `least_squares` to return `success=False`. It asserts exactly one WARNING containing the solver message, and that the room comes back at the start vertices.
   - `test_no_warning_on_normal_fit` asserts no log records for the 5-wall diagonal fit or the impossible triangle.

## TDD
- RED: `pytest tests/test_reconcile.py tests/test_validate.py` gave `4 failed, 29 passed`. The failures were `test_failed_fit_logs_warning`, `test_unknown_closure_wall`, `test_diagonal_corner_missing` and `test_measurement_wall_missing`. The purity, determinism and closure-independence tests passed before any change, as the coordinator predicted.
- GREEN: `cd backend && ../venv/bin/python -m pytest tests/test_reconcile.py tests/test_validate.py -v` gave `33 passed in 0.07s`.
- Full suite: `cd backend && ../venv/bin/python -m pytest` gave `89 passed in 0.29s`, with no warnings.

## Notes
- frontend/ was not touched.
- The frontend will see the three new issue codes from `/api/rooms/validate`. They are plain `RoomIssue`s, so the shape is unchanged.
