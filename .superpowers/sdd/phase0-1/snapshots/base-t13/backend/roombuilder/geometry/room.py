from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

HexColor = Annotated[str, StringConstraints(pattern=r"^#[0-9A-Fa-f]{6}$")]


class Point(BaseModel):
    x: int
    y: int


class Wall(BaseModel):
    id: str
    start: Point
    thickness: int = 100


class Door(BaseModel):
    id: str
    wall_id: str
    offset: int
    width: int
    height: int = 2000
    hinge: Literal["start", "end"] = "start"
    swing: Literal["in", "out"] = "in"


class Window(BaseModel):
    id: str
    wall_id: str
    offset: int
    width: int
    sill_height: int = 900
    height: int = 1200


class CeilingSlope(BaseModel):
    id: str
    wall_id: str
    knee_height: int
    angle_deg: float = Field(gt=0, lt=90)


class Beam(BaseModel):
    id: str
    start: Point
    end: Point
    width: int
    drop: int


class Surfaces(BaseModel):
    wall_color: HexColor = "#F2F0EB"
    floor_material: Literal["wood", "tile", "carpet", "concrete", "other"] = "wood"
    floor_color: HexColor = "#B08B5E"
    ceiling_color: HexColor = "#FFFFFF"


class Diagonal(BaseModel):
    id: str
    a: str
    b: str
    length: int


class Room(BaseModel):
    walls: list[Wall]
    ceiling_height: int = 2500
    doors: list[Door] = Field(default_factory=list)
    windows: list[Window] = Field(default_factory=list)
    slopes: list[CeilingSlope] = Field(default_factory=list)
    beams: list[Beam] = Field(default_factory=list)
    surfaces: Surfaces = Field(default_factory=Surfaces)
    wall_measurements: dict[str, int] = Field(default_factory=dict)
    diagonals: list[Diagonal] = Field(default_factory=list)
    closure_wall_id: str | None = None


class Project(BaseModel):
    schema_version: Literal[1] = 1
    id: str
    name: str
    room: Room
    created_at: datetime
    updated_at: datetime
