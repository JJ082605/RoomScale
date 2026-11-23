### Task 9: Measurement reconciliation (closure gap and diagonals)

**Files:**
- Create: `backend/roombuilder/geometry/reconcile.py`
- Modify: `backend/roombuilder/api/rooms.py` (add `POST /api/rooms/reconcile`)
- Test: `backend/tests/test_reconcile.py`

**Interfaces:**
- Consumes: `Room`, `wall_length` (Tasks 6 and 7).
- Produces:
  - `Residual(ref_id: str, kind: Literal["wall","diagonal"], measured: int, actual: float, delta: float)`.
  - `ReconcileResult(room: Room, gap_mm: float, residuals: list[Residual])`.
  - `reconcile(room: Room) -> ReconcileResult`.
  - `POST /api/rooms/reconcile {room}` → `ReconcileResult`.
- Algorithm (the tests don't fully determine it, so it's spelled out here):
  - **No diagonals (traverse):**
    1. Let `k` be the index of `closure_wall_id`, or the last wall if it's None.
    2. Each wall keeps its current direction unit vector.
    3. Starting from `walls[k+1].start` (fixed in place), walk walls `k+1, …, k-1` (mod n). Each wall's length is `wall_measurements.get(id, current length)`.
    4. The final point is the new `walls[k].start`; wall `k` closes the polygon back to `walls[k+1].start`.
    5. `gap_mm` is the distance between where wall `k` *would* end if it, too, had its measured length and direction, and `walls[k+1].start`. It is 0 if wall `k` has no measurement.
    6. Residuals: one per measured wall, with `delta = actual - measured`.
  - **Diagonals present (least squares):**
    - Use `scipy.optimize.least_squares` over all vertex coordinates. Fix `walls[0].start` and the direction of wall 0 to remove rigid motion.
    - Residual terms:
      - each measured wall: `(len - measured)`;
      - each diagonal: `(dist - length)`;
      - each corner angle relative to its current angle: `0.05 * 1000 * Δangle_rad` (a weak prior that keeps the shape near what was drawn).
    - Start from the current vertices. Round the output to whole mm.
    - `gap_mm` = the RMS of the wall and diagonal residuals.
- [ ] **Step 1: Write failing tests:**
  - `test_rectangle_closes_no_gap`: measurements 4000/3000/4000/3000 → `gap_mm == 0`.
  - `test_gap_reported_on_closure_wall`: measurements [4000, 3000, 4000, 3032] with closure wall w4 → `gap_mm == pytest.approx(32, abs=0.5)`, the vertices are an unchanged 4000×3000 rectangle, and the w4 residual `delta ≈ -32`.
  - `test_choose_different_closure_wall`: the same measurements with closure wall w2 → w2's length becomes 3032 ± 0.5. Walls w1, w3 and w4 have the right lengths and directions; the shape remains a 4000-wide room.
  - `test_diagonal_fixes_skewed_quad`: true shape (0,0), (4000,0), (4300,3000), (0,2800), drawn roughly as a rectangle. Given all 4 side lengths plus the diagonal w1→w3 → every vertex is within 5 mm of the true shape after a rigid alignment.
  - `test_inconsistent_measurements_report_residuals`: an impossible triangle 1000/1000/3000 → it does not crash and residuals are non-zero.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_reconcile.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** `reconcile` per the algorithm above.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 5 passed.
- [ ] **Step 5: Run the whole backend suite.** Run: `cd backend && ../venv/bin/python -m pytest -v`. Expected: all pass.

