from fastapi import APIRouter
from pydantic import BaseModel

from roombuilder.geometry.room import Room
from roombuilder.geometry.validate import (
    RoomIssue,
    WallDescriptor,
    normalize_orientation,
    validate_room,
    wall_descriptors,
)

router = APIRouter()


class ValidateBody(BaseModel):
    room: Room


class ValidateResult(BaseModel):
    room: Room
    issues: list[RoomIssue]
    walls: list[WallDescriptor]


@router.post("/rooms/validate")
def validate(body: ValidateBody) -> ValidateResult:
    room = normalize_orientation(body.room)
    return ValidateResult(room=room, issues=validate_room(room), walls=wall_descriptors(room))
