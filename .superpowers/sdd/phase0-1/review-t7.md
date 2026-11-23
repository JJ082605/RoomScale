# Review package: base-t7 -> head-t7 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Only in backend/roombuilder/api: rooms.py
Only in backend/roombuilder/geometry: validate.py
Files backend/roombuilder/main.py and backend/roombuilder/main.py differ
Only in backend/tests: test_validate.py

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t7/backend/roombuilder/api/rooms.py head-t7/backend/roombuilder/api/rooms.py
--- base-t7/backend/roombuilder/api/rooms.py	1969-12-31 19:00:00
+++ head-t7/backend/roombuilder/api/rooms.py	2026-11-22 20:18:46
@@ -0,0 +1,29 @@
+from fastapi import APIRouter
+from pydantic import BaseModel
+
+from roombuilder.geometry.room import Room
+from roombuilder.geometry.validate import (
+    RoomIssue,
+    WallDescriptor,
+    normalize_orientation,
+    validate_room,
+    wall_descriptors,
+)
+
+router = APIRouter()
+
+
+class ValidateBody(BaseModel):
+    room: Room
+
+
+class ValidateResult(BaseModel):
+    room: Room
+    issues: list[RoomIssue]
+    walls: list[WallDescriptor]
+
+
+@router.post("/rooms/validate")
+def validate(body: ValidateBody) -> ValidateResult:
+    room = normalize_orientation(body.room)
+    return ValidateResult(room=room, issues=validate_room(room), walls=wall_descriptors(room))
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t7/backend/roombuilder/geometry/validate.py head-t7/backend/roombuilder/geometry/validate.py
--- base-t7/backend/roombuilder/geometry/validate.py	1969-12-31 19:00:00
+++ head-t7/backend/roombuilder/geometry/validate.py	2026-11-22 20:18:46
@@ -0,0 +1,149 @@
+import math
+
+from pydantic import BaseModel
+from shapely import LinearRing, LineString, Polygon
+from shapely.geometry.polygon import signed_area
+
+from roombuilder.geometry.room import Room
+
+MIN_WALL_LENGTH = 10
+MIN_CEILING_HEIGHT = 1500
+
+
+class RoomIssue(BaseModel):
+    code: str
+    message: str
+    element_id: str | None = None
+
+
+class WallDescriptor(BaseModel):
+    wall_id: str
+    length: int
+    has_door: bool
+    has_window: bool
+    is_longest: bool
+
+
+def _corners(room: Room) -> list[tuple[int, int]]:
+    return [(w.start.x, w.start.y) for w in room.walls]
+
+
+def wall_length(room: Room, wall_id: str) -> float:
+    for i, w in enumerate(room.walls):
+        if w.id == wall_id:
+            nxt = room.walls[(i + 1) % len(room.walls)].start
+            return math.dist((w.start.x, w.start.y), (nxt.x, nxt.y))
+    raise KeyError(wall_id)
+
+
+def normalize_orientation(room: Room) -> Room:
+    """Return the room with a counter-clockwise polygon.
+
+    For a clockwise polygon the wall order is reversed. Every wall id keeps its
+    start corner, so the physical segment old wall ``i`` covered (v[i] -> v[i+1])
+    is now covered by the wall with old id ``i+1``, running the other way.
+    Everything attached to a wall moves to that id; openings get their offsets
+    mirrored and door hinges swapped. Diagonals reference corners, which keep
+    their ids, so they need no change.
+    """
+    n = len(room.walls)
+    if n < 3 or signed_area(LinearRing(_corners(room))) >= 0:
+        return room
+
+    ids = [w.id for w in room.walls]
+    moved = {ids[i]: ids[(i + 1) % n] for i in range(n)}
+    lengths = {wid: wall_length(room, wid) for wid in ids}
+
+    def mirrored_offset(opening) -> int:
+        return round(lengths[opening.wall_id] - opening.offset - opening.width)
+
+    doors = [
+        d.model_copy(update={
+            "wall_id": moved[d.wall_id],
+            "offset": mirrored_offset(d),
+            "hinge": "end" if d.hinge == "start" else "start",
+        }) if d.wall_id in moved else d
+        for d in room.doors
+    ]
+    windows = [
+        w.model_copy(update={"wall_id": moved[w.wall_id], "offset": mirrored_offset(w)})
+        if w.wall_id in moved else w
+        for w in room.windows
+    ]
+    slopes = [
+        s.model_copy(update={"wall_id": moved[s.wall_id]}) if s.wall_id in moved else s
+        for s in room.slopes
+    ]
+    return room.model_copy(update={
+        "walls": room.walls[:1] + room.walls[:0:-1],
+        "doors": doors,
+        "windows": windows,
+        "slopes": slopes,
+        "wall_measurements": {moved.get(k, k): v for k, v in room.wall_measurements.items()},
+        "closure_wall_id": moved.get(room.closure_wall_id, room.closure_wall_id),
+    })
+
+
+def validate_room(room: Room) -> list[RoomIssue]:
+    issues: list[RoomIssue] = []
+    wall_ids = {w.id for w in room.walls}
+    n = len(room.walls)
+
+    polygon = None
+    if n < 3:
+        issues.append(RoomIssue(code="too_few_walls", message=f"A room needs at least 3 walls, it has {n}.", element_id=None))
+    else:
+        for w in room.walls:
+            if wall_length(room, w.id) < MIN_WALL_LENGTH:
+                issues.append(RoomIssue(code="zero_length_wall", message=f"Wall {w.id} is shorter than {MIN_WALL_LENGTH} mm.", element_id=w.id))
+        polygon = Polygon(_corners(room))
+        if not polygon.is_valid:
+            issues.append(RoomIssue(code="self_intersection", message="The walls cross each other.", element_id=None))
+            polygon = None
+
+    by_wall: dict[str, list] = {}
+    for o in [*room.doors, *room.windows]:
+        if o.wall_id not in wall_ids:
+            issues.append(RoomIssue(code="opening_wall_missing", message=f"Opening {o.id} is on wall {o.wall_id}, which does not exist.", element_id=o.id))
+            continue
+        length = wall_length(room, o.wall_id)
+        if o.offset < 0 or o.offset + o.width > length:
+            issues.append(RoomIssue(code="opening_out_of_wall", message=f"Opening {o.id} does not fit within wall {o.wall_id}.", element_id=o.id))
+        by_wall.setdefault(o.wall_id, []).append(o)
+
+    for wid, openings in by_wall.items():
+        for i, a in enumerate(openings):
+            for b in openings[i + 1:]:
+                if a.offset < b.offset + b.width and b.offset < a.offset + a.width:
+                    issues.append(RoomIssue(code="openings_overlap", message=f"Openings {a.id} and {b.id} overlap on wall {wid}.", element_id=b.id))
+
+    for s in room.slopes:
+        if s.wall_id not in wall_ids:
+            issues.append(RoomIssue(code="slope_wall_missing", message=f"Slope {s.id} is on wall {s.wall_id}, which does not exist.", element_id=s.id))
+
+    if polygon is not None:
+        for b in room.beams:
+            if not polygon.covers(LineString([(b.start.x, b.start.y), (b.end.x, b.end.y)])):
+                issues.append(RoomIssue(code="beam_outside_room", message=f"Beam {b.id} goes outside the room.", element_id=b.id))
+
+    if room.ceiling_height < MIN_CEILING_HEIGHT:
+        issues.append(RoomIssue(code="ceiling_too_low", message=f"Ceiling height is below {MIN_CEILING_HEIGHT} mm.", element_id=None))
+
+    return issues
+
+
+def wall_descriptors(room: Room) -> list[WallDescriptor]:
+    lengths = [round(wall_length(room, w.id)) for w in room.walls]
+    longest = max(lengths, default=0)
+    door_walls = {d.wall_id for d in room.doors}
+    window_walls = {w.wall_id for w in room.windows}
+    return [
+        WallDescriptor(
+            wall_id=w.id,
+            length=length,
+            has_door=w.id in door_walls,
+            has_window=w.id in window_walls,
+            is_longest=length == longest,
+        )
+        for w, length in zip(room.walls, lengths)
+    ]
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t7/backend/roombuilder/main.py head-t7/backend/roombuilder/main.py
--- base-t7/backend/roombuilder/main.py	2026-11-22 20:16:18
+++ head-t7/backend/roombuilder/main.py	2026-11-22 20:18:47
@@ -1,16 +1,16 @@
 import os
 from pathlib import Path
 
 from fastapi import FastAPI
 
-from roombuilder.api import projects, providers, settings
+from roombuilder.api import projects, providers, rooms, settings
 from roombuilder.storage import db
 
 VERSION = "0.1.0"
 
 
 def create_app(data_dir: Path | None = None) -> FastAPI:
     if data_dir is None:
         data_dir = Path(os.environ.get("ROOMBUILDER_DATA_DIR") or "~/RoomBuilder").expanduser()
     data_dir = Path(data_dir)
     (data_dir / "projects").mkdir(parents=True, exist_ok=True)
@@ -19,11 +19,12 @@
     app = FastAPI(title="Room Builder", version=VERSION)
     app.state.data_dir = data_dir
 
     @app.get("/api/health")
     def health() -> dict:
         return {"ok": True, "version": VERSION}
 
     app.include_router(settings.router, prefix="/api")
     app.include_router(providers.router, prefix="/api")
     app.include_router(projects.router, prefix="/api")
+    app.include_router(rooms.router, prefix="/api")
     return app
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t7/backend/tests/test_validate.py head-t7/backend/tests/test_validate.py
--- base-t7/backend/tests/test_validate.py	1969-12-31 19:00:00
+++ head-t7/backend/tests/test_validate.py	2026-11-22 20:18:18
@@ -0,0 +1,214 @@
+import math
+
+from roombuilder.geometry.room import (
+    Beam,
+    CeilingSlope,
+    Diagonal,
+    Door,
+    Point,
+    Room,
+    Wall,
+    Window,
+)
+from roombuilder.geometry.validate import (
+    normalize_orientation,
+    validate_room,
+    wall_descriptors,
+    wall_length,
+)
+
+
+def _room(corners, **kwargs) -> Room:
+    walls = [Wall(id=f"w{i + 1}", start=Point(x=x, y=y)) for i, (x, y) in enumerate(corners)]
+    return Room(walls=walls, **kwargs)
+
+
+def _rect(**kwargs) -> Room:
+    # CCW 4000 x 3000: w1 bottom (y=0), w2 right, w3 top, w4 left.
+    return _room([(0, 0), (4000, 0), (4000, 3000), (0, 3000)], **kwargs)
+
+
+def _cw_rect(**kwargs) -> Room:
+    # Clockwise 4000 x 3000 lying below y=0: w1 runs (0,0)->(4000,0), w2 right side,
+    # w3 bottom (y=-3000), w4 left side.
+    return _room([(0, 0), (4000, 0), (4000, -3000), (0, -3000)], **kwargs)
+
+
+def _codes(room):
+    return [i.code for i in validate_room(room)]
+
+
+def _segment(room, wall_id):
+    ids = [w.id for w in room.walls]
+    i = ids.index(wall_id)
+    a = room.walls[i].start
+    b = room.walls[(i + 1) % len(room.walls)].start
+    return (a.x, a.y), (b.x, b.y)
+
+
+def _wall_on(room, p, q):
+    """Id of the wall whose segment joins points p and q (either direction)."""
+    for w in room.walls:
+        if set(_segment(room, w.id)) == {p, q}:
+            return w.id
+    raise AssertionError(f"no wall between {p} and {q}")
+
+
+def _signed_area(room):
+    pts = [(w.start.x, w.start.y) for w in room.walls]
+    return sum(
+        x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1])
+    ) / 2
+
+
+def test_valid_rectangle_no_issues():
+    room = _rect(
+        doors=[Door(id="d1", wall_id="w1", offset=500, width=900)],
+        windows=[Window(id="n1", wall_id="w2", offset=1000, width=1200)],
+    )
+    assert validate_room(room) == []
+
+
+def test_bowtie_self_intersection():
+    room = _room([(0, 0), (4000, 3000), (4000, 0), (0, 3000)])
+    assert "self_intersection" in _codes(room)
+
+
+def test_door_past_wall_end():
+    room = _rect(doors=[Door(id="d1", wall_id="w1", offset=3500, width=900)])
+    issues = validate_room(room)
+    assert [(i.code, i.element_id) for i in issues] == [("opening_out_of_wall", "d1")]
+
+
+def test_overlapping_window_and_door():
+    room = _rect(
+        doors=[Door(id="d1", wall_id="w1", offset=500, width=900)],
+        windows=[Window(id="n1", wall_id="w1", offset=1200, width=1000)],
+    )
+    assert _codes(room) == ["openings_overlap"]
+
+
+def test_touching_openings_do_not_overlap():
+    room = _rect(
+        doors=[Door(id="d1", wall_id="w1", offset=500, width=900)],
+        windows=[Window(id="n1", wall_id="w1", offset=1400, width=1000)],
+    )
+    assert validate_room(room) == []
+
+
+def test_orphan_opening():
+    room = _rect(windows=[Window(id="n1", wall_id="nope", offset=0, width=500)])
+    issues = validate_room(room)
+    assert [(i.code, i.element_id) for i in issues] == [("opening_wall_missing", "n1")]
+
+
+def test_other_issue_codes():
+    assert _codes(_room([(0, 0), (4000, 0)])) == ["too_few_walls"]
+    assert "zero_length_wall" in _codes(_room([(0, 0), (4000, 0), (4005, 0), (4000, 3000)]))
+    assert _codes(
+        _rect(slopes=[CeilingSlope(id="s1", wall_id="nope", knee_height=1000, angle_deg=45)])
+    ) == ["slope_wall_missing"]
+    inside = Beam(id="b1", start=Point(x=0, y=1500), end=Point(x=4000, y=1500), width=200, drop=200)
+    outside = Beam(id="b2", start=Point(x=0, y=1500), end=Point(x=5000, y=1500), width=200, drop=200)
+    assert _codes(_rect(beams=[inside])) == []
+    assert [(i.code, i.element_id) for i in validate_room(_rect(beams=[outside]))] == [
+        ("beam_outside_room", "b2")
+    ]
+    assert _codes(_rect(ceiling_height=1499)) == ["ceiling_too_low"]
+    assert _codes(_rect(ceiling_height=1500)) == []
+
+
+def test_wall_length():
+    room = _room([(0, 0), (3000, 0), (3000, 4000)])
+    assert wall_length(room, "w1") == 3000
+    assert wall_length(room, "w3") == 5000
+
+
+def test_descriptors_longest_and_flags():
+    room = _room(
+        [(0, 0), (5000, 0), (5000, 3000), (0, 3000)],
+        doors=[Door(id="d1", wall_id="w2", offset=500, width=900)],
+        windows=[Window(id="n1", wall_id="w3", offset=1000, width=1200)],
+    )
+    descs = {d.wall_id: d for d in wall_descriptors(room)}
+    assert [d.wall_id for d in wall_descriptors(room)] == ["w1", "w2", "w3", "w4"]
+    assert descs["w1"].length == 5000 and descs["w2"].length == 3000
+    assert [descs[w].is_longest for w in ("w1", "w2", "w3", "w4")] == [True, False, True, False]
+    assert (descs["w2"].has_door, descs["w2"].has_window) == (True, False)
+    assert (descs["w3"].has_door, descs["w3"].has_window) == (False, True)
+    assert (descs["w1"].has_door, descs["w1"].has_window) == (False, False)
+
+
+def test_normalize_cw_preserves_openings():
+    room = _cw_rect(
+        doors=[Door(id="d1", wall_id="w1", offset=500, width=900, hinge="start")],
+        wall_measurements={"w1": 4001, "w2": 3002, "w3": 4003, "w4": 3004},
+    )
+    assert _signed_area(room) < 0
+    # Before: physical door x-range [500, 1400], hinge at x=500.
+    out = normalize_orientation(room)
+    assert _signed_area(out) > 0
+
+    bottom = _wall_on(out, (0, 0), (4000, 0))
+    (sx, _), (ex, _) = _segment(out, bottom)
+    door = out.doors[0]
+    assert door.wall_id == bottom
+    direction = 1 if ex > sx else -1
+    x_a = sx + direction * door.offset
+    x_b = sx + direction * (door.offset + door.width)
+    assert sorted([x_a, x_b]) == [500, 1400]
+    hinge_x = x_a if door.hinge == "start" else x_b
+    assert door.hinge == "end"
+    assert hinge_x == 500
+    assert out.wall_measurements[bottom] == 4001
+
+
+def test_normalize_cw_moves_all_wall_attachments():
+    room = _cw_rect(
+        windows=[Window(id="n1", wall_id="w2", offset=200, width=1000)],
+        slopes=[CeilingSlope(id="s1", wall_id="w3", knee_height=1000, angle_deg=45)],
+        wall_measurements={"w1": 4001, "w2": 3002, "w3": 4003, "w4": 3004},
+        diagonals=[Diagonal(id="g1", a="w1", b="w3", length=5000)],
+        closure_wall_id="w4",
+    )
+    out = normalize_orientation(room)
+    right = _wall_on(out, (4000, 0), (4000, -3000))
+    bottom = _wall_on(out, (4000, -3000), (0, -3000))
+    left = _wall_on(out, (0, -3000), (0, 0))
+    top = _wall_on(out, (0, 0), (4000, 0))
+
+    # Window keeps its physical y-range: originally (4000,0)->(4000,-3000), offset 200.
+    win = out.windows[0]
+    assert win.wall_id == right
+    assert win.offset == 3000 - 200 - 1000
+    # Slope, measurements and closure wall follow their physical segment.
+    assert out.slopes[0].wall_id == bottom
+    assert out.wall_measurements == {top: 4001, right: 3002, bottom: 4003, left: 3004}
+    assert out.closure_wall_id == left
+    # Every wall id keeps its start corner, so diagonals (corner refs) are untouched.
+    starts_before = {w.id: (w.start.x, w.start.y) for w in room.walls}
+    starts_after = {w.id: (w.start.x, w.start.y) for w in out.walls}
+    assert starts_after == starts_before
+    assert out.diagonals == room.diagonals
+    g = out.diagonals[0]
+    assert math.dist(starts_after[g.a], starts_after[g.b]) == g.length
+    # Lengths per physical segment are unchanged.
+    assert wall_length(out, top) == 4000 and wall_length(out, right) == 3000
+
+
+def test_normalize_ccw_unchanged():
+    room = _rect(doors=[Door(id="d1", wall_id="w1", offset=500, width=900)])
+    assert normalize_orientation(room) == room
+
+
+def test_validate_endpoint_normalizes(client):
+    room = _cw_rect(doors=[Door(id="d1", wall_id="w1", offset=3500, width=900)])
+    r = client.post("/api/rooms/validate", json={"room": room.model_dump()})
+    assert r.status_code == 200
+    body = r.json()
+    assert _signed_area(Room.model_validate(body["room"])) > 0
+    assert [(i["code"], i["element_id"]) for i in body["issues"]] == [
+        ("opening_out_of_wall", "d1")
+    ]
+    assert len(body["walls"]) == 4
+    assert set(body["walls"][0]) == {"wall_id", "length", "has_door", "has_window", "is_longest"}
