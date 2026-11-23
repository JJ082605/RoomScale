from fastapi import APIRouter
from pydantic import BaseModel

from roombuilder.geometry.derived import Zone, keeplow_zones, keepout_zones
from roombuilder.geometry.reconcile import ReconcileResult, reconcile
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


class DerivedResult(BaseModel):
    keepout: list[Zone]
    keeplow: list[Zone]


@router.post("/rooms/derived")
def derived(body: ValidateBody) -> DerivedResult:
    room = normalize_orientation(body.room)
    return DerivedResult(keepout=keepout_zones(room), keeplow=keeplow_zones(room))


@router.post("/rooms/reconcile")
def reconcile_room(body: ValidateBody) -> ReconcileResult:
    return reconcile(normalize_orientation(body.room))
