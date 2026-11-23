# Review package: head-t8 -> head-t7-fix1 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files backend/roombuilder/geometry/validate.py and backend/roombuilder/geometry/validate.py differ
Files backend/tests/test_validate.py and backend/tests/test_validate.py differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t8/backend/roombuilder/geometry/validate.py head-t7-fix1/backend/roombuilder/geometry/validate.py
--- head-t8/backend/roombuilder/geometry/validate.py	2026-11-22 20:18:46
+++ head-t7-fix1/backend/roombuilder/geometry/validate.py	2026-11-22 20:21:57
@@ -67,22 +67,29 @@
     ]
     windows = [
         w.model_copy(update={"wall_id": moved[w.wall_id], "offset": mirrored_offset(w)})
         if w.wall_id in moved else w
         for w in room.windows
     ]
     slopes = [
         s.model_copy(update={"wall_id": moved[s.wall_id]}) if s.wall_id in moved else s
         for s in room.slopes
     ]
+    # Each id keeps its start corner (a per-corner field), but wall ids[j] now
+    # covers the segment old wall ids[j-1] covered. Per-segment fields
+    # (thickness today, and any future ones) must shift by one to follow it.
+    walls = [
+        w.model_copy(update={"thickness": room.walls[j - 1].thickness})
+        for j, w in enumerate(room.walls)
+    ]
     return room.model_copy(update={
-        "walls": room.walls[:1] + room.walls[:0:-1],
+        "walls": walls[:1] + walls[:0:-1],
         "doors": doors,
         "windows": windows,
         "slopes": slopes,
         "wall_measurements": {moved.get(k, k): v for k, v in room.wall_measurements.items()},
         "closure_wall_id": moved.get(room.closure_wall_id, room.closure_wall_id),
     })
 
 
 def validate_room(room: Room) -> list[RoomIssue]:
     issues: list[RoomIssue] = []
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t8/backend/tests/test_validate.py head-t7-fix1/backend/tests/test_validate.py
--- head-t8/backend/tests/test_validate.py	2026-11-22 20:18:18
+++ head-t7-fix1/backend/tests/test_validate.py	2026-11-22 20:21:51
@@ -189,20 +189,32 @@
     starts_before = {w.id: (w.start.x, w.start.y) for w in room.walls}
     starts_after = {w.id: (w.start.x, w.start.y) for w in out.walls}
     assert starts_after == starts_before
     assert out.diagonals == room.diagonals
     g = out.diagonals[0]
     assert math.dist(starts_after[g.a], starts_after[g.b]) == g.length
     # Lengths per physical segment are unchanged.
     assert wall_length(out, top) == 4000 and wall_length(out, right) == 3000
 
 
+def test_normalize_cw_thickness_follows_physical_segment():
+    room = _cw_rect()
+    for w, t in zip(room.walls, (300, 150, 200, 250)):
+        w.thickness = t
+    out = normalize_orientation(room)
+    thickness = {w.id: w.thickness for w in out.walls}
+    assert thickness[_wall_on(out, (0, 0), (4000, 0))] == 300
+    assert thickness[_wall_on(out, (4000, 0), (4000, -3000))] == 150
+    assert thickness[_wall_on(out, (4000, -3000), (0, -3000))] == 200
+    assert thickness[_wall_on(out, (0, -3000), (0, 0))] == 250
+
+
 def test_normalize_ccw_unchanged():
     room = _rect(doors=[Door(id="d1", wall_id="w1", offset=500, width=900)])
     assert normalize_orientation(room) == room
 
 
 def test_validate_endpoint_normalizes(client):
     room = _cw_rect(doors=[Door(id="d1", wall_id="w1", offset=3500, width=900)])
     r = client.post("/api/rooms/validate", json={"room": room.model_dump()})
     assert r.status_code == 200
     body = r.json()
