import json
import math
from pathlib import Path

import pytest
from shapely import Point as ShPoint
from shapely import Polygon

from roombuilder.geometry.derived import (
    WINDOW_KEEP_LOW_DEPTH_MM,
    height_at,
    keeplow_zones,
    keepout_zones,
)
from roombuilder.geometry.room import CeilingSlope, Door, Room, Window

FIXTURE = Path(__file__).resolve().parents[2] / "shared" / "fixtures" / "height_cases.json"
CASES = json.loads(FIXTURE.read_text())


def rect_room(**kw) -> Room:
    corners = [(0, 0), (4000, 0), (4000, 3000), (0, 3000)]
    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(corners)]
    return Room(walls=walls, **kw)


def area(zone) -> float:
    return Polygon([(p.x, p.y) for p in zone.polygon]).area


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_height_cases_fixture(case):
    room = Room.model_validate(case["room"])
    assert height_at(room, case["x"], case["y"]) == pytest.approx(case["expected"], abs=0.5)


def test_fixture_has_enough_cases():
    assert len(CASES) >= 6


def test_slope_45deg():
    room = rect_room(slopes=[CeilingSlope(id="s", wall_id="w0", knee_height=1000, angle_deg=45)])
    assert height_at(room, 1000, 500) == pytest.approx(1500, abs=0.5)


def test_door_swing_quarter_circle():
    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800)])
    (zone,) = keepout_zones(room)
    assert zone.kind == "door_swing" and zone.element_id == "d"
    assert area(zone) == pytest.approx(math.pi * 800**2 / 4, rel=0.02)
    room_poly = Polygon([(0, 0), (4000, 0), (4000, 3000), (0, 3000)]).buffer(1)
    assert all(room_poly.covers(ShPoint(p.x, p.y)) for p in zone.polygon)


def test_door_swing_hinge_end_is_mirrored():
    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800, hinge="end")])
    (zone,) = keepout_zones(room)
    xs = [p.x for p in zone.polygon]
    assert min(xs) == 500 and max(xs) == 1300


def test_out_swing_no_keepout():
    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800, swing="out")])
    assert keepout_zones(room) == []


def test_window_keeplow_rect():
    room = rect_room(windows=[Window(id="win", wall_id="w0", offset=1000, width=1200, sill_height=900)])
    (zone,) = keeplow_zones(room)
    assert zone.kind == "window" and zone.element_id == "win"
    assert zone.max_height == 900
    assert WINDOW_KEEP_LOW_DEPTH_MM == 500
    assert area(zone) == pytest.approx(1200 * 500)
    assert min(p.y for p in zone.polygon) == 0 and max(p.y for p in zone.polygon) == 500


def test_derived_endpoint_normalizes_orientation(client):
    cw = [(0, 0), (0, 3000), (4000, 3000), (4000, 0)]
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


L_CORNERS = [(0, 0), (4000, 0), (4000, 2000), (2000, 2000), (2000, 4000), (0, 4000)]


def l_room(**kw) -> Room:
    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(L_CORNERS)]
    return Room(walls=walls, **kw)


@pytest.mark.parametrize("hinge", ["start", "end"])
def test_door_swing_is_ccw(hinge):
    room = rect_room(doors=[Door(id="d", wall_id="w0", offset=500, width=800, hinge=hinge)])
    (zone,) = keepout_zones(room)
    assert Polygon([(p.x, p.y) for p in zone.polygon]).exterior.is_ccw


def test_door_near_reflex_corner_is_clipped_to_room():
    # w5 runs (0,4000)->(0,0); a 3000 mm door hinged at its start sweeps over
    # the notch beyond the reflex corner (2000,2000), which is outside the room.
    room = l_room(doors=[Door(id="d", wall_id="w5", offset=0, width=3000, hinge="start")])
    (zone,) = keepout_zones(room)
    poly = Polygon([(p.x, p.y) for p in zone.polygon])
    room_poly = Polygon(L_CORNERS).buffer(1)
    assert room_poly.covers(poly)
    assert 0 < poly.area < 0.9 * math.pi * 3000**2 / 4


def test_slope_behind_reflex_wall_line_ignored():
    room = l_room(slopes=[CeilingSlope(id="s", wall_id="w2", knee_height=1000, angle_deg=45)])
    assert height_at(room, 1000, 3500) == 2500


def test_derived_missing_wall_references_give_200(client):
    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(
        [(0, 0), (4000, 0), (4000, 3000), (0, 3000)])]
    body = {"room": {"walls": walls,
        "doors": [{"id": "d", "wall_id": "nope", "offset": 0, "width": 800}],
        "windows": [{"id": "win", "wall_id": "nope", "offset": 0, "width": 800}],
        "slopes": [{"id": "s", "wall_id": "nope", "knee_height": 1000, "angle_deg": 45}]}}
    res = client.post("/api/rooms/derived", json=body)
    assert res.status_code == 200
    assert res.json() == {"keepout": [], "keeplow": []}
    room = Room.model_validate(body["room"])
    assert height_at(room, 100, 100) == 2500


def test_derived_zero_length_wall_gives_200(client):
    corners = [(0, 0), (0, 0), (4000, 0), (4000, 3000), (0, 3000)]
    walls = [{"id": f"w{i}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(corners)]
    body = {"room": {"walls": walls,
        "doors": [{"id": "d", "wall_id": "w0", "offset": 0, "width": 800}],
        "windows": [{"id": "win", "wall_id": "w0", "offset": 0, "width": 800}]}}
    res = client.post("/api/rooms/derived", json=body)
    assert res.status_code == 200
    assert res.json() == {"keepout": [], "keeplow": []}
