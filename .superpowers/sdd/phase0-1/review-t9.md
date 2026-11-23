# Review package: base-t9 -> head-t9 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files backend/roombuilder/api/rooms.py and backend/roombuilder/api/rooms.py differ
Only in backend/roombuilder/geometry: reconcile.py
Only in backend/tests: test_reconcile.py

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t9/backend/roombuilder/api/rooms.py head-t9/backend/roombuilder/api/rooms.py
--- base-t9/backend/roombuilder/api/rooms.py	2026-11-22 20:21:08
+++ head-t9/backend/roombuilder/api/rooms.py	2026-11-22 20:24:06
@@ -1,14 +1,15 @@
 from fastapi import APIRouter
 from pydantic import BaseModel
 
 from roombuilder.geometry.derived import Zone, keeplow_zones, keepout_zones
+from roombuilder.geometry.reconcile import ReconcileResult, reconcile
 from roombuilder.geometry.room import Room
 from roombuilder.geometry.validate import (
     RoomIssue,
     WallDescriptor,
     normalize_orientation,
     validate_room,
     wall_descriptors,
 )
 
 router = APIRouter()
@@ -32,10 +33,15 @@
 
 class DerivedResult(BaseModel):
     keepout: list[Zone]
     keeplow: list[Zone]
 
 
 @router.post("/rooms/derived")
 def derived(body: ValidateBody) -> DerivedResult:
     room = normalize_orientation(body.room)
     return DerivedResult(keepout=keepout_zones(room), keeplow=keeplow_zones(room))
+
+
+@router.post("/rooms/reconcile")
+def reconcile_room(body: ValidateBody) -> ReconcileResult:
+    return reconcile(normalize_orientation(body.room))
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t9/backend/roombuilder/geometry/reconcile.py head-t9/backend/roombuilder/geometry/reconcile.py
--- base-t9/backend/roombuilder/geometry/reconcile.py	1969-12-31 19:00:00
+++ head-t9/backend/roombuilder/geometry/reconcile.py	2026-11-22 20:24:06
@@ -0,0 +1,147 @@
+"""Reconcile tape-measured lengths with the drawn polygon.
+
+Without diagonals, a traverse walks every wall except the closure wall at its
+measured length and current direction; the closure wall absorbs the gap, which
+is reported, never hidden. With diagonals, a least-squares fit over the corner
+positions settles the shape. Assumes a counter-clockwise room (the API
+normalizes first).
+"""
+
+import math
+from typing import Literal
+
+import numpy as np
+from pydantic import BaseModel
+from scipy.optimize import least_squares
+
+from roombuilder.geometry.room import Point, Room
+from roombuilder.geometry.validate import wall_length
+
+ANGLE_PRIOR_WEIGHT = 0.05 * 1000  # residual units per radian of corner-angle change
+
+
+class Residual(BaseModel):
+    ref_id: str
+    kind: Literal["wall", "diagonal"]
+    measured: int
+    actual: float
+    delta: float
+
+
+class ReconcileResult(BaseModel):
+    room: Room
+    gap_mm: float
+    residuals: list[Residual]
+
+
+def reconcile(room: Room) -> ReconcileResult:
+    n = len(room.walls)
+    if n < 3:
+        return ReconcileResult(room=room, gap_mm=0.0, residuals=_residuals(room))
+    verts = np.array([(w.start.x, w.start.y) for w in room.walls], dtype=float)
+    if _diagonals(room):
+        new_verts = _least_squares(room, verts)
+        out = _with_vertices(room, new_verts)
+        residuals = _residuals(out)
+        gap = math.sqrt(sum(r.delta**2 for r in residuals) / len(residuals))
+    else:
+        new_verts, gap = _traverse(room, verts)
+        out = _with_vertices(room, new_verts)
+        residuals = _residuals(out)
+    return ReconcileResult(room=out, gap_mm=gap, residuals=residuals)
+
+
+def _measured_lengths(room: Room) -> list[int | None]:
+    return [room.wall_measurements.get(w.id) for w in room.walls]
+
+
+def _diagonals(room: Room) -> list[tuple[str, int, int, int]]:
+    """(id, corner index a, corner index b, length) for diagonals on known walls."""
+    index = {w.id: i for i, w in enumerate(room.walls)}
+    return [(d.id, index[d.a], index[d.b], d.length) for d in room.diagonals if d.a in index and d.b in index]
+
+
+def _traverse(room: Room, verts: np.ndarray) -> tuple[np.ndarray, float]:
+    n = len(verts)
+    ids = [w.id for w in room.walls]
+    k = ids.index(room.closure_wall_id) if room.closure_wall_id in ids else n - 1
+    measured = _measured_lengths(room)
+
+    def unit(i: int) -> np.ndarray:
+        d = verts[(i + 1) % n] - verts[i]
+        length = math.hypot(*d)
+        return d / length if length else np.zeros(2)
+
+    new = verts.copy()
+    p = verts[(k + 1) % n].copy()
+    for step in range(1, n):
+        i = (k + step) % n
+        new[i] = p
+        length = measured[i] if measured[i] is not None else math.hypot(*(verts[(i + 1) % n] - verts[i]))
+        p = p + unit(i) * length
+    new[k] = p
+    gap = 0.0
+    if measured[k] is not None:
+        gap = float(math.hypot(*(p + unit(k) * measured[k] - verts[(k + 1) % n])))
+    return new, gap
+
+
+def _least_squares(room: Room, verts: np.ndarray) -> np.ndarray:
+    """Fit corners to measured walls and diagonals.
+
+    Corner 0 is fixed and corner 1 slides along wall 0's current direction, so
+    the parameters are wall 0's length plus the free coordinates of corners
+    2..n-1 (no rigid motion left to drift).
+    """
+    n = len(verts)
+    measured = _measured_lengths(room)
+    diagonals = _diagonals(room)
+    v0 = verts[0]
+    d0 = verts[1] - v0
+    len0 = math.hypot(*d0)
+    u0 = d0 / len0 if len0 else np.array([1.0, 0.0])
+
+    def unpack(x: np.ndarray) -> np.ndarray:
+        return np.vstack([v0, v0 + x[0] * u0, x[1:].reshape(n - 2, 2)])
+
+    def turn_angles(v: np.ndarray) -> np.ndarray:
+        d_out = np.roll(v, -1, axis=0) - v
+        d_in = np.roll(d_out, 1, axis=0)
+        cross = d_in[:, 0] * d_out[:, 1] - d_in[:, 1] * d_out[:, 0]
+        dot = (d_in * d_out).sum(axis=1)
+        return np.arctan2(cross, dot)
+
+    base_angles = turn_angles(verts)
+
+    def residuals(x: np.ndarray) -> np.ndarray:
+        v = unpack(x)
+        lengths = np.hypot(*(np.roll(v, -1, axis=0) - v).T)
+        terms = [lengths[i] - m for i, m in enumerate(measured) if m is not None]
+        terms += [math.hypot(*(v[b] - v[a])) - length for _, a, b, length in diagonals]
+        delta = turn_angles(v) - base_angles
+        delta = (delta + math.pi) % (2 * math.pi) - math.pi
+        return np.concatenate([terms, ANGLE_PRIOR_WEIGHT * delta])
+
+    x0 = np.concatenate([[len0], verts[2:].ravel()])
+    return unpack(least_squares(residuals, x0).x)
+
+
+def _with_vertices(room: Room, verts: np.ndarray) -> Room:
+    walls = [
+        w.model_copy(update={"start": Point(x=round(float(x)), y=round(float(y)))})
+        for w, (x, y) in zip(room.walls, verts)
+    ]
+    return room.model_copy(update={"walls": walls})
+
+
+def _residuals(room: Room) -> list[Residual]:
+    out = [
+        Residual(ref_id=w.id, kind="wall", measured=m, actual=(actual := wall_length(room, w.id)), delta=actual - m)
+        for w in room.walls
+        if (m := room.wall_measurements.get(w.id)) is not None
+    ]
+    for diag_id, a, b, length in _diagonals(room):
+        pa, pb = room.walls[a].start, room.walls[b].start
+        actual = math.dist((pa.x, pa.y), (pb.x, pb.y))
+        out.append(Residual(ref_id=diag_id, kind="diagonal", measured=length, actual=actual, delta=actual - length))
+    return out
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t9/backend/tests/test_reconcile.py head-t9/backend/tests/test_reconcile.py
--- base-t9/backend/tests/test_reconcile.py	1969-12-31 19:00:00
+++ head-t9/backend/tests/test_reconcile.py	2026-11-22 20:23:37
@@ -0,0 +1,145 @@
+import math
+
+import numpy as np
+import pytest
+
+from roombuilder.geometry.reconcile import reconcile
+from roombuilder.geometry.room import Diagonal, Room
+from roombuilder.geometry.validate import wall_length
+
+RECT = [(0, 0), (4000, 0), (4000, 3000), (0, 3000)]
+
+
+def make_room(corners, **kw) -> Room:
+    walls = [{"id": f"w{i + 1}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(corners)]
+    return Room(walls=walls, **kw)
+
+
+def corners(room: Room) -> list[tuple[int, int]]:
+    return [(w.start.x, w.start.y) for w in room.walls]
+
+
+def direction(room: Room, i: int) -> tuple[float, float]:
+    a = room.walls[i].start
+    b = room.walls[(i + 1) % len(room.walls)].start
+    length = math.dist((a.x, a.y), (b.x, b.y))
+    return ((b.x - a.x) / length, (b.y - a.y) / length)
+
+
+def rigid_align(src, dst):
+    """Rotate and translate src onto dst (Kabsch, no scaling)."""
+    p, q = np.asarray(src, float), np.asarray(dst, float)
+    pc, qc = p - p.mean(axis=0), q - q.mean(axis=0)
+    u, _, vt = np.linalg.svd(pc.T @ qc)
+    d = np.sign(np.linalg.det(u @ vt))
+    rot = u @ np.diag([1.0, d]) @ vt
+    return pc @ rot + q.mean(axis=0)
+
+
+def residual(result, ref_id):
+    (r,) = [r for r in result.residuals if r.ref_id == ref_id]
+    return r
+
+
+def test_rectangle_closes_no_gap():
+    room = make_room(RECT, wall_measurements={"w1": 4000, "w2": 3000, "w3": 4000, "w4": 3000})
+    result = reconcile(room)
+    assert result.gap_mm == 0
+    assert corners(result.room) == RECT
+    assert all(r.delta == 0 for r in result.residuals)
+
+
+def test_gap_reported_on_closure_wall():
+    room = make_room(
+        RECT,
+        wall_measurements={"w1": 4000, "w2": 3000, "w3": 4000, "w4": 3032},
+        closure_wall_id="w4",
+    )
+    result = reconcile(room)
+    assert result.gap_mm == pytest.approx(32, abs=0.5)
+    assert corners(result.room) == RECT
+    w4 = residual(result, "w4")
+    assert w4.kind == "wall" and w4.measured == 3032
+    assert w4.actual == pytest.approx(3000)
+    assert w4.delta == pytest.approx(-32, abs=0.5)
+
+
+def test_choose_different_closure_wall():
+    room = make_room(
+        RECT,
+        wall_measurements={"w1": 4000, "w2": 3000, "w3": 4000, "w4": 3032},
+        closure_wall_id="w2",
+    )
+    result = reconcile(room)
+    out = result.room
+    assert corners(out) == [(0, -32), (4000, -32), (4000, 3000), (0, 3000)]
+    assert wall_length(out, "w2") == pytest.approx(3032, abs=0.5)
+    for i, wid, length in [(0, "w1", 4000), (2, "w3", 4000), (3, "w4", 3032)]:
+        assert wall_length(out, wid) == pytest.approx(length, abs=0.5)
+        assert direction(out, i) == pytest.approx(direction(room, i))
+    xs = [x for x, _ in corners(out)]
+    assert max(xs) - min(xs) == 4000
+    assert result.gap_mm == pytest.approx(32, abs=0.5)
+    assert residual(result, "w2").delta == pytest.approx(32, abs=0.5)
+
+
+def test_no_measurements_is_idempotent():
+    skewed = [(0, 0), (4000, 0), (4300, 3000), (0, 2800)]
+    room = make_room(skewed, closure_wall_id="w2")
+    result = reconcile(room)
+    assert result.room == room
+    assert result.gap_mm == 0
+    assert result.residuals == []
+
+
+def test_other_room_fields_untouched():
+    room = make_room(
+        RECT,
+        wall_measurements={"w4": 3032},
+        doors=[{"id": "d", "wall_id": "w1", "offset": 500, "width": 800}],
+        slopes=[{"id": "s", "wall_id": "w2", "knee_height": 1000, "angle_deg": 45}],
+        ceiling_height=2400,
+    )
+    out = reconcile(room).room
+    assert out.model_dump(exclude={"walls"}) == room.model_dump(exclude={"walls"})
+
+
+def test_diagonal_fixes_skewed_quad():
+    true = [(0, 0), (4000, 0), (4300, 3000), (0, 2800)]
+    measured = {f"w{i + 1}": round(math.dist(true[i], true[(i + 1) % 4])) for i in range(4)}
+    diagonal = Diagonal(id="d1", a="w1", b="w3", length=round(math.dist(true[0], true[2])))
+    room = make_room(RECT, wall_measurements=measured, diagonals=[diagonal])
+    result = reconcile(room)
+    aligned = rigid_align(corners(result.room), true)
+    assert np.linalg.norm(aligned - np.asarray(true, float), axis=1).max() < 5
+    assert residual(result, "d1").kind == "diagonal"
+    assert result.gap_mm < 2
+
+
+@pytest.mark.parametrize("diagonals", [[], [Diagonal(id="d1", a="w1", b="w2", length=1000)]], ids=["traverse", "least_squares"])
+def test_inconsistent_measurements_report_residuals(diagonals):
+    room = make_room(
+        [(0, 0), (1000, 0), (500, 800)],
+        wall_measurements={"w1": 1000, "w2": 1000, "w3": 3000},
+        diagonals=diagonals,
+    )
+    result = reconcile(room)
+    assert result.gap_mm > 0
+    assert any(abs(r.delta) > 1 for r in result.residuals)
+
+
+def test_reconcile_endpoint_normalizes(client):
+    cw = make_room(
+        [(0, 0), (0, 3000), (4000, 3000), (4000, 0)],
+        wall_measurements={"w1": 3032},
+        closure_wall_id="w1",
+    )
+    r = client.post("/api/rooms/reconcile", json={"room": cw.model_dump()})
+    assert r.status_code == 200
+    body = r.json()
+    assert body["gap_mm"] == pytest.approx(32, abs=0.5)
+    out = Room.model_validate(body["room"])
+    xs, ys = zip(*corners(out))
+    area2 = sum(xs[i] * ys[(i + 1) % 4] - xs[(i + 1) % 4] * ys[i] for i in range(4))
+    assert area2 > 0
+    assert [res["ref_id"] for res in body["residuals"]] == [out.closure_wall_id]
