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
