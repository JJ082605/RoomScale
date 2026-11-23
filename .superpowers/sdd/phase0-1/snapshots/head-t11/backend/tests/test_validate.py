import math

from roombuilder.geometry.room import (
    Beam,
    CeilingSlope,
    Diagonal,
    Door,
    Point,
    Room,
    Wall,
    Window,
)
from roombuilder.geometry.validate import (
    normalize_orientation,
    validate_room,
    wall_descriptors,
    wall_length,
)


def _room(corners, **kwargs) -> Room:
    walls = [Wall(id=f"w{i + 1}", start=Point(x=x, y=y)) for i, (x, y) in enumerate(corners)]
    return Room(walls=walls, **kwargs)


def _rect(**kwargs) -> Room:
    # CCW 4000 x 3000: w1 bottom (y=0), w2 right, w3 top, w4 left.
    return _room([(0, 0), (4000, 0), (4000, 3000), (0, 3000)], **kwargs)


def _cw_rect(**kwargs) -> Room:
    # Clockwise 4000 x 3000 lying below y=0: w1 runs (0,0)->(4000,0), w2 right side,
    # w3 bottom (y=-3000), w4 left side.
    return _room([(0, 0), (4000, 0), (4000, -3000), (0, -3000)], **kwargs)


def _codes(room):
    return [i.code for i in validate_room(room)]


def _segment(room, wall_id):
    ids = [w.id for w in room.walls]
    i = ids.index(wall_id)
    a = room.walls[i].start
    b = room.walls[(i + 1) % len(room.walls)].start
    return (a.x, a.y), (b.x, b.y)


def _wall_on(room, p, q):
    """Id of the wall whose segment joins points p and q (either direction)."""
    for w in room.walls:
        if set(_segment(room, w.id)) == {p, q}:
            return w.id
    raise AssertionError(f"no wall between {p} and {q}")


def _signed_area(room):
    pts = [(w.start.x, w.start.y) for w in room.walls]
    return sum(
        x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1])
    ) / 2


def test_valid_rectangle_no_issues():
    room = _rect(
        doors=[Door(id="d1", wall_id="w1", offset=500, width=900)],
        windows=[Window(id="n1", wall_id="w2", offset=1000, width=1200)],
    )
    assert validate_room(room) == []


def test_bowtie_self_intersection():
    room = _room([(0, 0), (4000, 3000), (4000, 0), (0, 3000)])
    assert "self_intersection" in _codes(room)


def test_door_past_wall_end():
    room = _rect(doors=[Door(id="d1", wall_id="w1", offset=3500, width=900)])
    issues = validate_room(room)
    assert [(i.code, i.element_id) for i in issues] == [("opening_out_of_wall", "d1")]


def test_overlapping_window_and_door():
    room = _rect(
        doors=[Door(id="d1", wall_id="w1", offset=500, width=900)],
        windows=[Window(id="n1", wall_id="w1", offset=1200, width=1000)],
    )
    assert _codes(room) == ["openings_overlap"]


def test_touching_openings_do_not_overlap():
    room = _rect(
        doors=[Door(id="d1", wall_id="w1", offset=500, width=900)],
        windows=[Window(id="n1", wall_id="w1", offset=1400, width=1000)],
    )
    assert validate_room(room) == []


def test_orphan_opening():
    room = _rect(windows=[Window(id="n1", wall_id="nope", offset=0, width=500)])
    issues = validate_room(room)
    assert [(i.code, i.element_id) for i in issues] == [("opening_wall_missing", "n1")]


def test_other_issue_codes():
    assert _codes(_room([(0, 0), (4000, 0)])) == ["too_few_walls"]
    assert "zero_length_wall" in _codes(_room([(0, 0), (4000, 0), (4005, 0), (4000, 3000)]))
    assert _codes(
        _rect(slopes=[CeilingSlope(id="s1", wall_id="nope", knee_height=1000, angle_deg=45)])
    ) == ["slope_wall_missing"]
    inside = Beam(id="b1", start=Point(x=0, y=1500), end=Point(x=4000, y=1500), width=200, drop=200)
    outside = Beam(id="b2", start=Point(x=0, y=1500), end=Point(x=5000, y=1500), width=200, drop=200)
    assert _codes(_rect(beams=[inside])) == []
    assert [(i.code, i.element_id) for i in validate_room(_rect(beams=[outside]))] == [
        ("beam_outside_room", "b2")
    ]
    assert _codes(_rect(ceiling_height=1499)) == ["ceiling_too_low"]
    assert _codes(_rect(ceiling_height=1500)) == []


def test_wall_length():
    room = _room([(0, 0), (3000, 0), (3000, 4000)])
    assert wall_length(room, "w1") == 3000
    assert wall_length(room, "w3") == 5000


def test_descriptors_longest_and_flags():
    room = _room(
        [(0, 0), (5000, 0), (5000, 3000), (0, 3000)],
        doors=[Door(id="d1", wall_id="w2", offset=500, width=900)],
        windows=[Window(id="n1", wall_id="w3", offset=1000, width=1200)],
    )
    descs = {d.wall_id: d for d in wall_descriptors(room)}
    assert [d.wall_id for d in wall_descriptors(room)] == ["w1", "w2", "w3", "w4"]
    assert descs["w1"].length == 5000 and descs["w2"].length == 3000
    assert [descs[w].is_longest for w in ("w1", "w2", "w3", "w4")] == [True, False, True, False]
    assert (descs["w2"].has_door, descs["w2"].has_window) == (True, False)
    assert (descs["w3"].has_door, descs["w3"].has_window) == (False, True)
    assert (descs["w1"].has_door, descs["w1"].has_window) == (False, False)


def test_normalize_cw_preserves_openings():
    room = _cw_rect(
        doors=[Door(id="d1", wall_id="w1", offset=500, width=900, hinge="start")],
        wall_measurements={"w1": 4001, "w2": 3002, "w3": 4003, "w4": 3004},
    )
    assert _signed_area(room) < 0
    # Before: physical door x-range [500, 1400], hinge at x=500.
    out = normalize_orientation(room)
    assert _signed_area(out) > 0

    bottom = _wall_on(out, (0, 0), (4000, 0))
    (sx, _), (ex, _) = _segment(out, bottom)
    door = out.doors[0]
    assert door.wall_id == bottom
    direction = 1 if ex > sx else -1
    x_a = sx + direction * door.offset
    x_b = sx + direction * (door.offset + door.width)
    assert sorted([x_a, x_b]) == [500, 1400]
    hinge_x = x_a if door.hinge == "start" else x_b
    assert door.hinge == "end"
    assert hinge_x == 500
    assert out.wall_measurements[bottom] == 4001


def test_normalize_cw_moves_all_wall_attachments():
    room = _cw_rect(
        windows=[Window(id="n1", wall_id="w2", offset=200, width=1000)],
        slopes=[CeilingSlope(id="s1", wall_id="w3", knee_height=1000, angle_deg=45)],
        wall_measurements={"w1": 4001, "w2": 3002, "w3": 4003, "w4": 3004},
        diagonals=[Diagonal(id="g1", a="w1", b="w3", length=5000)],
        closure_wall_id="w4",
    )
    out = normalize_orientation(room)
    right = _wall_on(out, (4000, 0), (4000, -3000))
    bottom = _wall_on(out, (4000, -3000), (0, -3000))
    left = _wall_on(out, (0, -3000), (0, 0))
    top = _wall_on(out, (0, 0), (4000, 0))

    # Window keeps its physical y-range: originally (4000,0)->(4000,-3000), offset 200.
    win = out.windows[0]
    assert win.wall_id == right
    assert win.offset == 3000 - 200 - 1000
    # Slope, measurements and closure wall follow their physical segment.
    assert out.slopes[0].wall_id == bottom
    assert out.wall_measurements == {top: 4001, right: 3002, bottom: 4003, left: 3004}
    assert out.closure_wall_id == left
    # Every wall id keeps its start corner, so diagonals (corner refs) are untouched.
    starts_before = {w.id: (w.start.x, w.start.y) for w in room.walls}
    starts_after = {w.id: (w.start.x, w.start.y) for w in out.walls}
    assert starts_after == starts_before
    assert out.diagonals == room.diagonals
    g = out.diagonals[0]
    assert math.dist(starts_after[g.a], starts_after[g.b]) == g.length
    # Lengths per physical segment are unchanged.
    assert wall_length(out, top) == 4000 and wall_length(out, right) == 3000


def test_normalize_cw_thickness_follows_physical_segment():
    room = _cw_rect()
    for w, t in zip(room.walls, (300, 150, 200, 250)):
        w.thickness = t
    out = normalize_orientation(room)
    thickness = {w.id: w.thickness for w in out.walls}
    assert thickness[_wall_on(out, (0, 0), (4000, 0))] == 300
    assert thickness[_wall_on(out, (4000, 0), (4000, -3000))] == 150
    assert thickness[_wall_on(out, (4000, -3000), (0, -3000))] == 200
    assert thickness[_wall_on(out, (0, -3000), (0, 0))] == 250


def test_normalize_ccw_unchanged():
    room = _rect(doors=[Door(id="d1", wall_id="w1", offset=500, width=900)])
    assert normalize_orientation(room) == room


def test_validate_endpoint_normalizes(client):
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


def test_unknown_closure_wall():
    issues = validate_room(_rect(closure_wall_id="gone"))
    assert [(i.code, i.element_id) for i in issues] == [("unknown_closure_wall", None)]
    assert "gone" in issues[0].message
    assert _codes(_rect(closure_wall_id="w2")) == []


def test_diagonal_corner_missing():
    room = _rect(diagonals=[
        Diagonal(id="ok", a="w1", b="w3", length=5000),
        Diagonal(id="bad_a", a="gone", b="w3", length=5000),
        Diagonal(id="bad_b", a="w1", b="gone", length=5000),
    ])
    issues = validate_room(room)
    assert [(i.code, i.element_id) for i in issues] == [
        ("diagonal_corner_missing", "bad_a"),
        ("diagonal_corner_missing", "bad_b"),
    ]
    assert all("gone" in i.message for i in issues)


def test_measurement_wall_missing():
    issues = validate_room(_rect(wall_measurements={"w1": 4000, "gone": 1200}))
    assert [(i.code, i.element_id) for i in issues] == [("measurement_wall_missing", "gone")]
    assert "gone" in issues[0].message
