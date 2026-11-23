# Review package: head-t9 -> head-t8-fix1 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files backend/roombuilder/geometry/derived.py and backend/roombuilder/geometry/derived.py differ
Files backend/tests/test_derived.py and backend/tests/test_derived.py differ
Files shared/fixtures/height_cases.json and shared/fixtures/height_cases.json differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t9/backend/roombuilder/geometry/derived.py head-t8-fix1/backend/roombuilder/geometry/derived.py
--- head-t9/backend/roombuilder/geometry/derived.py	2026-11-22 20:21:08
+++ head-t8-fix1/backend/roombuilder/geometry/derived.py	2026-11-22 20:25:53
@@ -1,90 +1,143 @@
 import math
 
 from pydantic import BaseModel
+from shapely import Polygon
+from shapely.geometry.polygon import orient
 
 from roombuilder.geometry.room import Point, Room
 
 WINDOW_KEEP_LOW_DEPTH_MM = 500
 DOOR_SWING_SEGMENTS = 16
 
 
 class Zone(BaseModel):
     kind: str
     element_id: str
     polygon: list[Point]
     max_height: int | None = None
 
 
 def _wall_frame(room: Room, wall_id: str):
-    """Return (start, unit direction, inward normal) of a wall of a CCW room."""
+    """Return (start, unit direction, inward normal, length) of a wall of a CCW room.
+
+    None when the wall does not exist or has zero length.
+    """
     n = len(room.walls)
     for i, w in enumerate(room.walls):
         if w.id == wall_id:
             nxt = room.walls[(i + 1) % n].start
             dx, dy = nxt.x - w.start.x, nxt.y - w.start.y
             length = math.hypot(dx, dy)
+            if length == 0:
+                return None
             ux, uy = dx / length, dy / length
-            return (w.start.x, w.start.y), (ux, uy), (-uy, ux)
-    raise KeyError(wall_id)
+            return (w.start.x, w.start.y), (ux, uy), (-uy, ux), length
+    return None
 
 
+def _room_polygon(room: Room) -> Polygon | None:
+    if len(room.walls) < 3:
+        return None
+    poly = Polygon([(w.start.x, w.start.y) for w in room.walls])
+    return poly if poly.is_valid and not poly.is_empty else None
+
+
+def _zone(room_poly: Polygon | None, coords: list[tuple[float, float]], **fields) -> Zone | None:
+    """Build a CCW integer-point zone, clipped to the room polygon when it is valid.
+
+    If clipping leaves several parts, the largest is kept; an empty result drops the zone.
+    """
+    geom = Polygon(coords)
+    if not geom.is_valid:
+        geom = geom.buffer(0)
+    if room_poly is not None:
+        geom = geom.intersection(room_poly)
+    if geom.geom_type != "Polygon":
+        parts = [g for g in getattr(geom, "geoms", []) if g.geom_type == "Polygon"]
+        geom = max(parts, key=lambda g: g.area, default=None)
+    if geom is None or geom.is_empty or geom.area == 0:
+        return None
+    geom = orient(geom, 1.0)
+    return Zone(polygon=[_pt(x, y) for x, y in geom.exterior.coords[:-1]], **fields)
+
+
 def _pt(x: float, y: float) -> Point:
     return Point(x=round(x), y=round(y))
 
 
 def _dist_to_segment(px, py, ax, ay, bx, by) -> float:
     dx, dy = bx - ax, by - ay
     len2 = dx * dx + dy * dy
     t = 0.0 if len2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len2))
     return math.hypot(px - (ax + t * dx), py - (ay + t * dy))
 
 
 def height_at(room: Room, x: float, y: float) -> float:
     """Ceiling height in mm at plan point (x, y), for a counter-clockwise room.
 
     Slopes: knee_height + d * tan(angle), d being the distance from the slope's
-    wall line toward the interior. Points on the outer side (d < 0) are clamped
-    to d = 0, so they get the knee height. A slope never raises the ceiling.
+    wall line toward the interior. A slope applies only where the point projects
+    onto the wall's span (0 <= t <= wall length) and d >= -1 mm (d in [-1, 0]
+    gives the knee height); elsewhere it is ignored, which keeps the wings of
+    non-convex rooms unaffected. Slopes on a missing or zero-length wall are
+    ignored. A slope never raises the ceiling.
     Beams: ceiling_height - drop within width / 2 of the beam's center segment.
     """
     h = float(room.ceiling_height)
     for s in room.slopes:
-        (px, py), _, (nx, ny) = _wall_frame(room, s.wall_id)
-        d = max(0.0, (x - px) * nx + (y - py) * ny)
+        frame = _wall_frame(room, s.wall_id)
+        if frame is None:
+            continue
+        (px, py), (ux, uy), (nx, ny), length = frame
+        t = (x - px) * ux + (y - py) * uy
+        d = (x - px) * nx + (y - py) * ny
+        if t < 0 or t > length or d < -1:
+            continue
+        d = max(0.0, d)
         h = min(h, s.knee_height + d * math.tan(math.radians(s.angle_deg)))
     for b in room.beams:
         if _dist_to_segment(x, y, b.start.x, b.start.y, b.end.x, b.end.y) <= b.width / 2:
             h = min(h, room.ceiling_height - b.drop)
     return h
 
 
 def keepout_zones(room: Room) -> list[Zone]:
+    room_poly = _room_polygon(room)
     zones = []
     for d in room.doors:
-        if d.swing != "in":
+        frame = _wall_frame(room, d.wall_id)
+        if d.swing != "in" or frame is None:
             continue
-        (px, py), (ux, uy), (nx, ny) = _wall_frame(room, d.wall_id)
+        (px, py), (ux, uy), (nx, ny), _ = frame
         # Hinge at the opening end nearer the wall start ("start") or farther ("end").
         if d.hinge == "start":
             hx, hy, sign = px + ux * d.offset, py + uy * d.offset, 1
         else:
             hx, hy, sign = px + ux * (d.offset + d.width), py + uy * (d.offset + d.width), -1
-        poly = [_pt(hx, hy)]
+        coords = [(hx, hy)]
         for k in range(DOOR_SWING_SEGMENTS + 1):
             a = (math.pi / 2) * k / DOOR_SWING_SEGMENTS
             along, inward = math.cos(a) * d.width, math.sin(a) * d.width
-            poly.append(_pt(hx + sign * ux * along + nx * inward, hy + sign * uy * along + ny * inward))
-        zones.append(Zone(kind="door_swing", element_id=d.id, polygon=poly))
+            coords.append((hx + sign * ux * along + nx * inward, hy + sign * uy * along + ny * inward))
+        zone = _zone(room_poly, coords, kind="door_swing", element_id=d.id)
+        if zone:
+            zones.append(zone)
     return zones
 
 
 def keeplow_zones(room: Room) -> list[Zone]:
+    room_poly = _room_polygon(room)
     zones = []
     for w in room.windows:
-        (px, py), (ux, uy), (nx, ny) = _wall_frame(room, w.wall_id)
+        frame = _wall_frame(room, w.wall_id)
+        if frame is None:
+            continue
+        (px, py), (ux, uy), (nx, ny), _ = frame
         a0, a1 = w.offset, w.offset + w.width
         depth = WINDOW_KEEP_LOW_DEPTH_MM
         corners = [(a0, 0), (a1, 0), (a1, depth), (a0, depth)]
-        poly = [_pt(px + ux * a + nx * b, py + uy * a + ny * b) for a, b in corners]
-        zones.append(Zone(kind="window", element_id=w.id, polygon=poly, max_height=w.sill_height))
+        coords = [(px + ux * a + nx * b, py + uy * a + ny * b) for a, b in corners]
+        zone = _zone(room_poly, coords, kind="window", element_id=w.id, max_height=w.sill_height)
+        if zone:
+            zones.append(zone)
     return zones
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t9/backend/tests/test_derived.py head-t8-fix1/backend/tests/test_derived.py
--- head-t9/backend/tests/test_derived.py	2026-11-22 20:21:08
+++ head-t8-fix1/backend/tests/test_derived.py	2026-11-22 20:26:16
@@ -79,10 +79,66 @@
     walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(cw)]
     # clockwise: wall w3 runs (4000,0)->(0,0)... window sits on the physical bottom edge
     body = {"room": {"walls": walls, "windows": [
         {"id": "win", "wall_id": "w3", "offset": 1000, "width": 1200}]}}
     res = client.post("/api/rooms/derived", json=body)
     assert res.status_code == 200
     data = res.json()
     assert data["keepout"] == []
     ys = [p["y"] for p in data["keeplow"][0]["polygon"]]
     assert min(ys) == 0 and max(ys) == 500
+
+
+L_CORNERS = [(0, 0), (4000, 0), (4000, 2000), (2000, 2000), (2000, 4000), (0, 4000)]
+
+
+def l_room(**kw) -> Room:
+    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(L_CORNERS)]
+    return Room(walls=walls, **kw)
+
+
+@pytest.mark.parametrize("hinge", ["start", "end"])
+def test_door_swing_is_ccw(hinge):
+    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800, hinge=hinge)])
+    (zone,) = keepout_zones(room)
+    assert Polygon([(p.x, p.y) for p in zone.polygon]).exterior.is_ccw
+
+
+def test_door_near_reflex_corner_is_clipped_to_room():
+    # w5 runs (0,4000)->(0,0); a 3000 mm door hinged at its start sweeps over
+    # the notch beyond the reflex corner (2000,2000), which is outside the room.
+    room = l_room(doors=[Door(id="d", wall_id="w5", offset=0, width=3000, hinge="start")])
+    (zone,) = keepout_zones(room)
+    poly = Polygon([(p.x, p.y) for p in zone.polygon])
+    room_poly = Polygon(L_CORNERS).buffer(1)
+    assert room_poly.covers(poly)
+    assert 0 < poly.area < 0.9 * math.pi * 3000**2 / 4
+
+
+def test_slope_behind_reflex_wall_line_ignored():
+    room = l_room(slopes=[CeilingSlope(id="s", wall_id="w2", knee_height=1000, angle_deg=45)])
+    assert height_at(room, 1000, 3500) == 2500
+
+
+def test_derived_missing_wall_references_give_200(client):
+    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(
+        [(0, 0), (4000, 0), (4000, 3000), (0, 3000)])]
+    body = {"room": {"walls": walls,
+        "doors": [{"id": "d", "wall_id": "nope", "offset": 0, "width": 800}],
+        "windows": [{"id": "win", "wall_id": "nope", "offset": 0, "width": 800}],
+        "slopes": [{"id": "s", "wall_id": "nope", "knee_height": 1000, "angle_deg": 45}]}}
+    res = client.post("/api/rooms/derived", json=body)
+    assert res.status_code == 200
+    assert res.json() == {"keepout": [], "keeplow": []}
+    room = Room.model_validate(body["room"])
+    assert height_at(room, 100, 100) == 2500
+
+
+def test_derived_zero_length_wall_gives_200(client):
+    corners = [(0, 0), (0, 0), (4000, 0), (4000, 3000), (0, 3000)]
+    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(corners)]
+    body = {"room": {"walls": walls,
+        "doors": [{"id": "d", "wall_id": "w0", "offset": 0, "width": 800}],
+        "windows": [{"id": "win", "wall_id": "w0", "offset": 0, "width": 800}]}}
+    res = client.post("/api/rooms/derived", json=body)
+    assert res.status_code == 200
+    assert res.json() == {"keepout": [], "keeplow": []}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t9/shared/fixtures/height_cases.json head-t8-fix1/shared/fixtures/height_cases.json
--- head-t9/shared/fixtures/height_cases.json	2026-11-22 20:20:40
+++ head-t8-fix1/shared/fixtures/height_cases.json	2026-11-22 20:25:53
@@ -189,21 +189,21 @@
           "knee_height": 1000,
           "angle_deg": 45
         }
       ]
     },
     "x": 2000,
     "y": 2000,
     "expected": 2500
   },
   {
-    "name": "slope outside wall line clamps to knee",
+    "name": "L-room: point behind reflex wall line ignores slope",
     "room": {
       "walls": [
         {
           "id": "w0",
           "start": {
             "x": 0,
             "y": 0
           },
           "thickness": 100
         },
@@ -212,46 +212,113 @@
           "start": {
             "x": 4000,
             "y": 0
           },
           "thickness": 100
         },
         {
           "id": "w2",
           "start": {
             "x": 4000,
+            "y": 2000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 2000,
+            "y": 2000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w4",
+          "start": {
+            "x": 2000,
+            "y": 4000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w5",
+          "start": {
+            "x": 0,
+            "y": 4000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "slopes": [
+        {
+          "id": "s1",
+          "wall_id": "w2",
+          "knee_height": 1000,
+          "angle_deg": 45
+        }
+      ]
+    },
+    "x": 1000,
+    "y": 3500,
+    "expected": 2500
+  },
+  {
+    "name": "slope ignored beyond the wall's ends",
+    "room": {
+      "walls": [
+        {
+          "id": "w0",
+          "start": {
+            "x": 0,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w1",
+          "start": {
+            "x": 2000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 2000,
             "y": 3000
           },
           "thickness": 100
         },
         {
           "id": "w3",
           "start": {
             "x": 0,
             "y": 3000
           },
           "thickness": 100
         }
       ],
       "ceiling_height": 2500,
       "slopes": [
         {
           "id": "s1",
-          "wall_id": "w0",
+          "wall_id": "w1",
           "knee_height": 1000,
           "angle_deg": 45
         }
       ]
     },
-    "x": 2000,
-    "y": -200,
-    "expected": 1000
+    "x": 1000,
+    "y": 3500,
+    "expected": 2500
   },
   {
     "name": "beam center line",
     "room": {
       "walls": [
         {
           "id": "w0",
           "start": {
             "x": 0,
             "y": 0
