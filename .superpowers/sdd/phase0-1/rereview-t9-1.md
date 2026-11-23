# Review package: head-t10 -> head-t9-fix1 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files backend/roombuilder/geometry/reconcile.py and backend/roombuilder/geometry/reconcile.py differ
Files backend/roombuilder/geometry/validate.py and backend/roombuilder/geometry/validate.py differ
Files backend/tests/test_reconcile.py and backend/tests/test_reconcile.py differ
Files backend/tests/test_validate.py and backend/tests/test_validate.py differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t10/backend/roombuilder/geometry/reconcile.py head-t9-fix1/backend/roombuilder/geometry/reconcile.py
--- head-t10/backend/roombuilder/geometry/reconcile.py	2026-11-22 20:24:06
+++ head-t9-fix1/backend/roombuilder/geometry/reconcile.py	2026-11-22 20:29:57
@@ -1,29 +1,41 @@
 """Reconcile tape-measured lengths with the drawn polygon.
 
 Without diagonals, a traverse walks every wall except the closure wall at its
 measured length and current direction; the closure wall absorbs the gap, which
 is reported, never hidden. With diagonals, a least-squares fit over the corner
 positions settles the shape. Assumes a counter-clockwise room (the API
 normalizes first).
+
+Contract: ``reconcile`` is a pure function of the *sketch* (the room as drawn,
+plus its measurements). It never mutates its input, and the same sketch always
+gives the same result. Callers must keep the sketch as the source of truth and
+only display the output; they must NOT feed the output back in as the next
+input. The traverse takes each wall's direction from the sketch's drawn
+vertices, so a reconciled room fed back would carry the previous closure
+choice into the next result. Diagonals and measurements that reference
+unknown wall ids are skipped here; ``validate_room`` reports them.
 """
 
+import logging
 import math
 from typing import Literal
 
 import numpy as np
 from pydantic import BaseModel
 from scipy.optimize import least_squares
 
 from roombuilder.geometry.room import Point, Room
 from roombuilder.geometry.validate import wall_length
 
+logger = logging.getLogger(__name__)
+
 ANGLE_PRIOR_WEIGHT = 0.05 * 1000  # residual units per radian of corner-angle change
 
 
 class Residual(BaseModel):
     ref_id: str
     kind: Literal["wall", "diagonal"]
     measured: int
     actual: float
     delta: float
 
@@ -116,21 +128,24 @@
     def residuals(x: np.ndarray) -> np.ndarray:
         v = unpack(x)
         lengths = np.hypot(*(np.roll(v, -1, axis=0) - v).T)
         terms = [lengths[i] - m for i, m in enumerate(measured) if m is not None]
         terms += [math.hypot(*(v[b] - v[a])) - length for _, a, b, length in diagonals]
         delta = turn_angles(v) - base_angles
         delta = (delta + math.pi) % (2 * math.pi) - math.pi
         return np.concatenate([terms, ANGLE_PRIOR_WEIGHT * delta])
 
     x0 = np.concatenate([[len0], verts[2:].ravel()])
-    return unpack(least_squares(residuals, x0).x)
+    fit = least_squares(residuals, x0)
+    if not fit.success:
+        logger.warning("Least-squares reconcile did not converge: %s", fit.message)
+    return unpack(fit.x)
 
 
 def _with_vertices(room: Room, verts: np.ndarray) -> Room:
     walls = [
         w.model_copy(update={"start": Point(x=round(float(x)), y=round(float(y)))})
         for w, (x, y) in zip(room.walls, verts)
     ]
     return room.model_copy(update={"walls": walls})
 
 
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t10/backend/roombuilder/geometry/validate.py head-t9-fix1/backend/roombuilder/geometry/validate.py
--- head-t10/backend/roombuilder/geometry/validate.py	2026-11-22 20:21:57
+++ head-t9-fix1/backend/roombuilder/geometry/validate.py	2026-11-22 20:29:57
@@ -126,20 +126,32 @@
 
     for s in room.slopes:
         if s.wall_id not in wall_ids:
             issues.append(RoomIssue(code="slope_wall_missing", message=f"Slope {s.id} is on wall {s.wall_id}, which does not exist.", element_id=s.id))
 
     if polygon is not None:
         for b in room.beams:
             if not polygon.covers(LineString([(b.start.x, b.start.y), (b.end.x, b.end.y)])):
                 issues.append(RoomIssue(code="beam_outside_room", message=f"Beam {b.id} goes outside the room.", element_id=b.id))
 
+    if room.closure_wall_id is not None and room.closure_wall_id not in wall_ids:
+        issues.append(RoomIssue(code="unknown_closure_wall", message=f"The wall chosen to absorb the closure gap ({room.closure_wall_id}) does not exist.", element_id=None))
+
+    for d in room.diagonals:
+        missing = [c for c in (d.a, d.b) if c not in wall_ids]
+        if missing:
+            issues.append(RoomIssue(code="diagonal_corner_missing", message=f"Diagonal {d.id} is measured from the corner of wall {', '.join(missing)}, which does not exist.", element_id=d.id))
+
+    for wid in room.wall_measurements:
+        if wid not in wall_ids:
+            issues.append(RoomIssue(code="measurement_wall_missing", message=f"There is a measurement for wall {wid}, which does not exist.", element_id=wid))
+
     if room.ceiling_height < MIN_CEILING_HEIGHT:
         issues.append(RoomIssue(code="ceiling_too_low", message=f"Ceiling height is below {MIN_CEILING_HEIGHT} mm.", element_id=None))
 
     return issues
 
 
 def wall_descriptors(room: Room) -> list[WallDescriptor]:
     lengths = [round(wall_length(room, w.id)) for w in room.walls]
     longest = max(lengths, default=0)
     door_walls = {d.wall_id for d in room.doors}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t10/backend/tests/test_reconcile.py head-t9-fix1/backend/tests/test_reconcile.py
--- head-t10/backend/tests/test_reconcile.py	2026-11-22 20:23:37
+++ head-t9-fix1/backend/tests/test_reconcile.py	2026-11-22 20:30:02
@@ -76,21 +76,21 @@
     assert wall_length(out, "w2") == pytest.approx(3032, abs=0.5)
     for i, wid, length in [(0, "w1", 4000), (2, "w3", 4000), (3, "w4", 3032)]:
         assert wall_length(out, wid) == pytest.approx(length, abs=0.5)
         assert direction(out, i) == pytest.approx(direction(room, i))
     xs = [x for x, _ in corners(out)]
     assert max(xs) - min(xs) == 4000
     assert result.gap_mm == pytest.approx(32, abs=0.5)
     assert residual(result, "w2").delta == pytest.approx(32, abs=0.5)
 
 
-def test_no_measurements_is_idempotent():
+def test_no_measurements_reproduces_sketch():
     skewed = [(0, 0), (4000, 0), (4300, 3000), (0, 2800)]
     room = make_room(skewed, closure_wall_id="w2")
     result = reconcile(room)
     assert result.room == room
     assert result.gap_mm == 0
     assert result.residuals == []
 
 
 def test_other_room_fields_untouched():
     room = make_room(
@@ -136,10 +136,74 @@
     )
     r = client.post("/api/rooms/reconcile", json={"room": cw.model_dump()})
     assert r.status_code == 200
     body = r.json()
     assert body["gap_mm"] == pytest.approx(32, abs=0.5)
     out = Room.model_validate(body["room"])
     xs, ys = zip(*corners(out))
     area2 = sum(xs[i] * ys[(i + 1) % 4] - xs[(i + 1) % 4] * ys[i] for i in range(4))
     assert area2 > 0
     assert [res["ref_id"] for res in body["residuals"]] == [out.closure_wall_id]
+
+
+# Fix round 1: reconcile is a pure function of the sketch.
+
+PENTAGON = [(0, 0), (4000, 0), (4100, 2900), (1000, 3400), (-300, 1750)]
+PENTAGON_MEASURED = {"w1": 3950, "w2": 2903, "w3": 3150, "w4": 2251, "w5": 1803}
+PENTAGON_DIAGONAL = Diagonal(id="d1", a="w1", b="w3", length=5000)
+
+
+def pentagon(**kw) -> Room:
+    return make_room(PENTAGON, wall_measurements=PENTAGON_MEASURED, **kw)
+
+
+@pytest.mark.parametrize("diagonals", [[], [PENTAGON_DIAGONAL]], ids=["traverse", "least_squares"])
+def test_does_not_mutate_input(diagonals):
+    room = pentagon(diagonals=diagonals, closure_wall_id="w3")
+    before = room.model_copy(deep=True)
+    reconcile(room)
+    assert room == before
+
+
+@pytest.mark.parametrize("diagonals", [[], [PENTAGON_DIAGONAL]], ids=["traverse", "least_squares"])
+def test_deterministic(diagonals):
+    room = pentagon(diagonals=diagonals)
+    first = reconcile(room)
+    assert all(reconcile(room) == first for _ in range(3))
+    assert reconcile(room.model_copy(deep=True)) == first
+
+
+def test_closure_choice_independent_of_previous_choice():
+    sketch = pentagon()
+    w2_first = reconcile(sketch.model_copy(update={"closure_wall_id": "w2"}))
+    w5 = reconcile(sketch.model_copy(update={"closure_wall_id": "w5"}))
+    w2_again = reconcile(sketch.model_copy(update={"closure_wall_id": "w2"}))
+    assert w2_again == w2_first
+    assert w5.gap_mm == pytest.approx(w2_first.gap_mm, abs=1e-6)
+    for result, closure in [(w2_first, "w2"), (w5, "w5")]:
+        for wid, measured in PENTAGON_MEASURED.items():
+            if wid != closure:
+                assert wall_length(result.room, wid) == pytest.approx(measured, abs=1)
+        assert abs(residual(result, closure).delta) > 1
+
+
+def test_no_warning_on_normal_fit(caplog):
+    with caplog.at_level("WARNING", logger="roombuilder.geometry.reconcile"):
+        reconcile(pentagon(diagonals=[PENTAGON_DIAGONAL]))
+        reconcile(make_room([(0, 0), (1000, 0), (500, 800)], wall_measurements={"w3": 3000}, diagonals=[Diagonal(id="d", a="w1", b="w2", length=1000)]))
+    assert caplog.records == []
+
+
+def test_failed_fit_logs_warning(monkeypatch, caplog):
+    from scipy.optimize import OptimizeResult
+
+    import roombuilder.geometry.reconcile as mod
+
+    def failing(fun, x0, **kw):
+        return OptimizeResult(x=x0, success=False, status=0, message="max evaluations")
+
+    monkeypatch.setattr(mod, "least_squares", failing)
+    with caplog.at_level("WARNING", logger="roombuilder.geometry.reconcile"):
+        result = reconcile(pentagon(diagonals=[PENTAGON_DIAGONAL]))
+    assert corners(result.room) == PENTAGON
+    assert [r.levelname for r in caplog.records] == ["WARNING"]
+    assert "max evaluations" in caplog.records[0].getMessage()
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t10/backend/tests/test_validate.py head-t9-fix1/backend/tests/test_validate.py
--- head-t10/backend/tests/test_validate.py	2026-11-22 20:21:51
+++ head-t9-fix1/backend/tests/test_validate.py	2026-11-22 20:29:45
@@ -217,10 +217,37 @@
     room = _cw_rect(doors=[Door(id="d1", wall_id="w1", offset=3500, width=900)])
     r = client.post("/api/rooms/validate", json={"room": room.model_dump()})
     assert r.status_code == 200
     body = r.json()
     assert _signed_area(Room.model_validate(body["room"])) > 0
     assert [(i["code"], i["element_id"]) for i in body["issues"]] == [
         ("opening_out_of_wall", "d1")
     ]
     assert len(body["walls"]) == 4
     assert set(body["walls"][0]) == {"wall_id", "length", "has_door", "has_window", "is_longest"}
+
+
+def test_unknown_closure_wall():
+    issues = validate_room(_rect(closure_wall_id="gone"))
+    assert [(i.code, i.element_id) for i in issues] == [("unknown_closure_wall", None)]
+    assert "gone" in issues[0].message
+    assert _codes(_rect(closure_wall_id="w2")) == []
+
+
+def test_diagonal_corner_missing():
+    room = _rect(diagonals=[
+        Diagonal(id="ok", a="w1", b="w3", length=5000),
+        Diagonal(id="bad_a", a="gone", b="w3", length=5000),
+        Diagonal(id="bad_b", a="w1", b="gone", length=5000),
+    ])
+    issues = validate_room(room)
+    assert [(i.code, i.element_id) for i in issues] == [
+        ("diagonal_corner_missing", "bad_a"),
+        ("diagonal_corner_missing", "bad_b"),
+    ]
+    assert all("gone" in i.message for i in issues)
+
+
+def test_measurement_wall_missing():
+    issues = validate_room(_rect(wall_measurements={"w1": 4000, "gone": 1200}))
+    assert [(i.code, i.element_id) for i in issues] == [("measurement_wall_missing", "gone")]
+    assert "gone" in issues[0].message
