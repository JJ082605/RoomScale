# Review package: base-t8 -> head-t8 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files backend/roombuilder/api/rooms.py and backend/roombuilder/api/rooms.py differ
Only in backend/roombuilder/geometry: derived.py
Only in backend/tests: test_derived.py
Only in head-t8: shared

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t8/backend/roombuilder/api/rooms.py head-t8/backend/roombuilder/api/rooms.py
--- base-t8/backend/roombuilder/api/rooms.py	2026-11-22 20:18:46
+++ head-t8/backend/roombuilder/api/rooms.py	2026-11-22 20:21:08
@@ -1,13 +1,14 @@
 from fastapi import APIRouter
 from pydantic import BaseModel
 
+from roombuilder.geometry.derived import Zone, keeplow_zones, keepout_zones
 from roombuilder.geometry.room import Room
 from roombuilder.geometry.validate import (
     RoomIssue,
     WallDescriptor,
     normalize_orientation,
     validate_room,
     wall_descriptors,
 )
 
 router = APIRouter()
@@ -20,10 +21,21 @@
 class ValidateResult(BaseModel):
     room: Room
     issues: list[RoomIssue]
     walls: list[WallDescriptor]
 
 
 @router.post("/rooms/validate")
 def validate(body: ValidateBody) -> ValidateResult:
     room = normalize_orientation(body.room)
     return ValidateResult(room=room, issues=validate_room(room), walls=wall_descriptors(room))
+
+
+class DerivedResult(BaseModel):
+    keepout: list[Zone]
+    keeplow: list[Zone]
+
+
+@router.post("/rooms/derived")
+def derived(body: ValidateBody) -> DerivedResult:
+    room = normalize_orientation(body.room)
+    return DerivedResult(keepout=keepout_zones(room), keeplow=keeplow_zones(room))
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t8/backend/roombuilder/geometry/derived.py head-t8/backend/roombuilder/geometry/derived.py
--- base-t8/backend/roombuilder/geometry/derived.py	1969-12-31 19:00:00
+++ head-t8/backend/roombuilder/geometry/derived.py	2026-11-22 20:21:08
@@ -0,0 +1,90 @@
+import math
+
+from pydantic import BaseModel
+
+from roombuilder.geometry.room import Point, Room
+
+WINDOW_KEEP_LOW_DEPTH_MM = 500
+DOOR_SWING_SEGMENTS = 16
+
+
+class Zone(BaseModel):
+    kind: str
+    element_id: str
+    polygon: list[Point]
+    max_height: int | None = None
+
+
+def _wall_frame(room: Room, wall_id: str):
+    """Return (start, unit direction, inward normal) of a wall of a CCW room."""
+    n = len(room.walls)
+    for i, w in enumerate(room.walls):
+        if w.id == wall_id:
+            nxt = room.walls[(i + 1) % n].start
+            dx, dy = nxt.x - w.start.x, nxt.y - w.start.y
+            length = math.hypot(dx, dy)
+            ux, uy = dx / length, dy / length
+            return (w.start.x, w.start.y), (ux, uy), (-uy, ux)
+    raise KeyError(wall_id)
+
+
+def _pt(x: float, y: float) -> Point:
+    return Point(x=round(x), y=round(y))
+
+
+def _dist_to_segment(px, py, ax, ay, bx, by) -> float:
+    dx, dy = bx - ax, by - ay
+    len2 = dx * dx + dy * dy
+    t = 0.0 if len2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len2))
+    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))
+
+
+def height_at(room: Room, x: float, y: float) -> float:
+    """Ceiling height in mm at plan point (x, y), for a counter-clockwise room.
+
+    Slopes: knee_height + d * tan(angle), d being the distance from the slope's
+    wall line toward the interior. Points on the outer side (d < 0) are clamped
+    to d = 0, so they get the knee height. A slope never raises the ceiling.
+    Beams: ceiling_height - drop within width / 2 of the beam's center segment.
+    """
+    h = float(room.ceiling_height)
+    for s in room.slopes:
+        (px, py), _, (nx, ny) = _wall_frame(room, s.wall_id)
+        d = max(0.0, (x - px) * nx + (y - py) * ny)
+        h = min(h, s.knee_height + d * math.tan(math.radians(s.angle_deg)))
+    for b in room.beams:
+        if _dist_to_segment(x, y, b.start.x, b.start.y, b.end.x, b.end.y) <= b.width / 2:
+            h = min(h, room.ceiling_height - b.drop)
+    return h
+
+
+def keepout_zones(room: Room) -> list[Zone]:
+    zones = []
+    for d in room.doors:
+        if d.swing != "in":
+            continue
+        (px, py), (ux, uy), (nx, ny) = _wall_frame(room, d.wall_id)
+        # Hinge at the opening end nearer the wall start ("start") or farther ("end").
+        if d.hinge == "start":
+            hx, hy, sign = px + ux * d.offset, py + uy * d.offset, 1
+        else:
+            hx, hy, sign = px + ux * (d.offset + d.width), py + uy * (d.offset + d.width), -1
+        poly = [_pt(hx, hy)]
+        for k in range(DOOR_SWING_SEGMENTS + 1):
+            a = (math.pi / 2) * k / DOOR_SWING_SEGMENTS
+            along, inward = math.cos(a) * d.width, math.sin(a) * d.width
+            poly.append(_pt(hx + sign * ux * along + nx * inward, hy + sign * uy * along + ny * inward))
+        zones.append(Zone(kind="door_swing", element_id=d.id, polygon=poly))
+    return zones
+
+
+def keeplow_zones(room: Room) -> list[Zone]:
+    zones = []
+    for w in room.windows:
+        (px, py), (ux, uy), (nx, ny) = _wall_frame(room, w.wall_id)
+        a0, a1 = w.offset, w.offset + w.width
+        depth = WINDOW_KEEP_LOW_DEPTH_MM
+        corners = [(a0, 0), (a1, 0), (a1, depth), (a0, depth)]
+        poly = [_pt(px + ux * a + nx * b, py + uy * a + ny * b) for a, b in corners]
+        zones.append(Zone(kind="window", element_id=w.id, polygon=poly, max_height=w.sill_height))
+    return zones
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t8/backend/tests/test_derived.py head-t8/backend/tests/test_derived.py
--- base-t8/backend/tests/test_derived.py	1969-12-31 19:00:00
+++ head-t8/backend/tests/test_derived.py	2026-11-22 20:21:08
@@ -0,0 +1,88 @@
+import json
+import math
+from pathlib import Path
+
+import pytest
+from shapely import Point as ShPoint
+from shapely import Polygon
+
+from roombuilder.geometry.derived import (
+    WINDOW_KEEP_LOW_DEPTH_MM,
+    height_at,
+    keeplow_zones,
+    keepout_zones,
+)
+from roombuilder.geometry.room import CeilingSlope, Door, Room, Window
+
+FIXTURE = Path(__file__).resolve().parents[2] / "shared" / "fixtures" / "height_cases.json"
+CASES = json.loads(FIXTURE.read_text())
+
+
+def rect_room(**kw) -> Room:
+    corners = [(0, 0), (4000, 0), (4000, 3000), (0, 3000)]
+    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(corners)]
+    return Room(walls=walls, **kw)
+
+
+def area(zone) -> float:
+    return Polygon([(p.x, p.y) for p in zone.polygon]).area
+
+
+@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
+def test_height_cases_fixture(case):
+    room = Room.model_validate(case["room"])
+    assert height_at(room, case["x"], case["y"]) == pytest.approx(case["expected"], abs=0.5)
+
+
+def test_fixture_has_enough_cases():
+    assert len(CASES) >= 6
+
+
+def test_slope_45deg():
+    room = rect_room(slopes=[CeilingSlope(id="s", wall_id="w0", knee_height=1000, angle_deg=45)])
+    assert height_at(room, 1000, 500) == pytest.approx(1500, abs=0.5)
+
+
+def test_door_swing_quarter_circle():
+    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800)])
+    (zone,) = keepout_zones(room)
+    assert zone.kind == "door_swing" and zone.element_id == "d"
+    assert area(zone) == pytest.approx(math.pi * 800**2 / 4, rel=0.02)
+    room_poly = Polygon([(0, 0), (4000, 0), (4000, 3000), (0, 3000)]).buffer(1)
+    assert all(room_poly.covers(ShPoint(p.x, p.y)) for p in zone.polygon)
+
+
+def test_door_swing_hinge_end_is_mirrored():
+    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800, hinge="end")])
+    (zone,) = keepout_zones(room)
+    xs = [p.x for p in zone.polygon]
+    assert min(xs) == 500 and max(xs) == 1300
+
+
+def test_out_swing_no_keepout():
+    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800, swing="out")])
+    assert keepout_zones(room) == []
+
+
+def test_window_keeplow_rect():
+    room = rect_room(windows=[Window(id="win", wall_id="w0", offset=1000, width=1200, sill_height=900)])
+    (zone,) = keeplow_zones(room)
+    assert zone.kind == "window" and zone.element_id == "win"
+    assert zone.max_height == 900
+    assert WINDOW_KEEP_LOW_DEPTH_MM == 500
+    assert area(zone) == pytest.approx(1200 * 500)
+    assert min(p.y for p in zone.polygon) == 0 and max(p.y for p in zone.polygon) == 500
+
+
+def test_derived_endpoint_normalizes_orientation(client):
+    cw = [(0, 0), (0, 3000), (4000, 3000), (4000, 0)]
+    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(cw)]
+    # clockwise: wall w3 runs (4000,0)->(0,0)... window sits on the physical bottom edge
+    body = {"room": {"walls": walls, "windows": [
+        {"id": "win", "wall_id": "w3", "offset": 1000, "width": 1200}]}}
+    res = client.post("/api/rooms/derived", json=body)
+    assert res.status_code == 200
+    data = res.json()
+    assert data["keepout"] == []
+    ys = [p["y"] for p in data["keeplow"][0]["polygon"]]
+    assert min(ys) == 0 and max(ys) == 500
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t8/shared/fixtures/height_cases.json head-t8/shared/fixtures/height_cases.json
--- base-t8/shared/fixtures/height_cases.json	1969-12-31 19:00:00
+++ head-t8/shared/fixtures/height_cases.json	2026-11-22 20:20:40
@@ -0,0 +1,481 @@
+[
+  {
+    "name": "flat ceiling",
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
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500
+    },
+    "x": 2000,
+    "y": 1500,
+    "expected": 2500
+  },
+  {
+    "name": "slope at wall line d=0",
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
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "slopes": [
+        {
+          "id": "s1",
+          "wall_id": "w0",
+          "knee_height": 1000,
+          "angle_deg": 45
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 0,
+    "expected": 1000
+  },
+  {
+    "name": "slope d=500",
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
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "slopes": [
+        {
+          "id": "s1",
+          "wall_id": "w0",
+          "knee_height": 1000,
+          "angle_deg": 45
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 500,
+    "expected": 1500
+  },
+  {
+    "name": "slope d=2000 capped at ceiling",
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
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "slopes": [
+        {
+          "id": "s1",
+          "wall_id": "w0",
+          "knee_height": 1000,
+          "angle_deg": 45
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 2000,
+    "expected": 2500
+  },
+  {
+    "name": "slope outside wall line clamps to knee",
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
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "slopes": [
+        {
+          "id": "s1",
+          "wall_id": "w0",
+          "knee_height": 1000,
+          "angle_deg": 45
+        }
+      ]
+    },
+    "x": 2000,
+    "y": -200,
+    "expected": 1000
+  },
+  {
+    "name": "beam center line",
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
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "beams": [
+        {
+          "id": "b1",
+          "start": {
+            "x": 0,
+            "y": 1500
+          },
+          "end": {
+            "x": 4000,
+            "y": 1500
+          },
+          "width": 200,
+          "drop": 300
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 1500,
+    "expected": 2200
+  },
+  {
+    "name": "beam edge (distance = width/2)",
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
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "beams": [
+        {
+          "id": "b1",
+          "start": {
+            "x": 0,
+            "y": 1500
+          },
+          "end": {
+            "x": 4000,
+            "y": 1500
+          },
+          "width": 200,
+          "drop": 300
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 1600,
+    "expected": 2200
+  },
+  {
+    "name": "just outside beam width",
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
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "beams": [
+        {
+          "id": "b1",
+          "start": {
+            "x": 0,
+            "y": 1500
+          },
+          "end": {
+            "x": 4000,
+            "y": 1500
+          },
+          "width": 200,
+          "drop": 300
+        }
+      ]
+    },
+    "x": 2000,
+    "y": 1601,
+    "expected": 2500
+  },
+  {
+    "name": "beyond beam end",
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
+            "x": 4000,
+            "y": 0
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w2",
+          "start": {
+            "x": 4000,
+            "y": 3000
+          },
+          "thickness": 100
+        },
+        {
+          "id": "w3",
+          "start": {
+            "x": 0,
+            "y": 3000
+          },
+          "thickness": 100
+        }
+      ],
+      "ceiling_height": 2500,
+      "beams": [
+        {
+          "id": "b1",
+          "start": {
+            "x": 0,
+            "y": 1500
+          },
+          "end": {
+            "x": 4000,
+            "y": 1500
+          },
+          "width": 200,
+          "drop": 300
+        }
+      ]
+    },
+    "x": 4200,
+    "y": 1500,
+    "expected": 2500
+  }
+]
