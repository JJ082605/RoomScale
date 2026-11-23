import pytest
from pydantic import ValidationError

from roombuilder.geometry.room import Point, Room, Surfaces, Wall


def test_room_defaults():
    room = Room(walls=[Wall(id="w1", start=Point(x=0, y=0))])
    assert room.ceiling_height == 2500
    assert room.walls[0].thickness == 100


def test_invalid_hex_rejected():
    with pytest.raises(ValidationError):
        Surfaces(wall_color="red")
    with pytest.raises(ValidationError):
        Surfaces(floor_color="#12345")
    assert Surfaces(ceiling_color="#abCDef").ceiling_color == "#abCDef"
