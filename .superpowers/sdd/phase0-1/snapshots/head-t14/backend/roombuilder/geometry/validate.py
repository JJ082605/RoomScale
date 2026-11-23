import math

from pydantic import BaseModel
from shapely import LinearRing, LineString, Polygon
from shapely.geometry.polygon import signed_area

from roombuilder.geometry.room import Room

MIN_WALL_LENGTH = 10
MIN_CEILING_HEIGHT = 1500


class RoomIssue(BaseModel):
    code: str
    message: str
    element_id: str | None = None


class WallDescriptor(BaseModel):
    wall_id: str
    length: int
    has_door: bool
    has_window: bool
    is_longest: bool


def _corners(room: Room) -> list[tuple[int, int]]:
    return [(w.start.x, w.start.y) for w in room.walls]


def wall_length(room: Room, wall_id: str) -> float:
    for i, w in enumerate(room.walls):
        if w.id == wall_id:
            nxt = room.walls[(i + 1) % len(room.walls)].start
            return math.dist((w.start.x, w.start.y), (nxt.x, nxt.y))
    raise KeyError(wall_id)


def normalize_orientation(room: Room) -> Room:
    """Return the room with a counter-clockwise polygon.

    For a clockwise polygon the wall order is reversed. Every wall id keeps its
    start corner, so the physical segment old wall ``i`` covered (v[i] -> v[i+1])
    is now covered by the wall with old id ``i+1``, running the other way.
    Everything attached to a wall moves to that id; openings get their offsets
    mirrored and door hinges swapped. Diagonals reference corners, which keep
    their ids, so they need no change.
    """
    n = len(room.walls)
    if n < 3 or signed_area(LinearRing(_corners(room))) >= 0:
        return room

    ids = [w.id for w in room.walls]
    moved = {ids[i]: ids[(i + 1) % n] for i in range(n)}
    lengths = {wid: wall_length(room, wid) for wid in ids}

    def mirrored_offset(opening) -> int:
        return round(lengths[opening.wall_id] - opening.offset - opening.width)

    doors = [
        d.model_copy(update={
            "wall_id": moved[d.wall_id],
            "offset": mirrored_offset(d),
            "hinge": "end" if d.hinge == "start" else "start",
        }) if d.wall_id in moved else d
        for d in room.doors
    ]
    windows = [
        w.model_copy(update={"wall_id": moved[w.wall_id], "offset": mirrored_offset(w)})
        if w.wall_id in moved else w
        for w in room.windows
    ]
    slopes = [
        s.model_copy(update={"wall_id": moved[s.wall_id]}) if s.wall_id in moved else s
        for s in room.slopes
    ]
    # Each id keeps its start corner (a per-corner field), but wall ids[j] now
    # covers the segment old wall ids[j-1] covered. Per-segment fields
    # (thickness today, and any future ones) must shift by one to follow it.
    walls = [
        w.model_copy(update={"thickness": room.walls[j - 1].thickness})
        for j, w in enumerate(room.walls)
    ]
    return room.model_copy(update={
        "walls": walls[:1] + walls[:0:-1],
        "doors": doors,
        "windows": windows,
        "slopes": slopes,
        "wall_measurements": {moved.get(k, k): v for k, v in room.wall_measurements.items()},
        "closure_wall_id": moved.get(room.closure_wall_id, room.closure_wall_id),
    })


def validate_room(room: Room) -> list[RoomIssue]:
    issues: list[RoomIssue] = []
    wall_ids = {w.id for w in room.walls}
    n = len(room.walls)

    polygon = None
    if n < 3:
        issues.append(RoomIssue(code="too_few_walls", message=f"A room needs at least 3 walls, it has {n}.", element_id=None))
    else:
        for w in room.walls:
            if wall_length(room, w.id) < MIN_WALL_LENGTH:
                issues.append(RoomIssue(code="zero_length_wall", message=f"Wall {w.id} is shorter than {MIN_WALL_LENGTH} mm.", element_id=w.id))
        polygon = Polygon(_corners(room))
        if not polygon.is_valid:
            issues.append(RoomIssue(code="self_intersection", message="The walls cross each other.", element_id=None))
            polygon = None

    by_wall: dict[str, list] = {}
    for o in [*room.doors, *room.windows]:
        if o.wall_id not in wall_ids:
            issues.append(RoomIssue(code="opening_wall_missing", message=f"Opening {o.id} is on wall {o.wall_id}, which does not exist.", element_id=o.id))
            continue
        length = wall_length(room, o.wall_id)
        if o.offset < 0 or o.offset + o.width > length:
            issues.append(RoomIssue(code="opening_out_of_wall", message=f"Opening {o.id} does not fit within wall {o.wall_id}.", element_id=o.id))
        by_wall.setdefault(o.wall_id, []).append(o)

    for wid, openings in by_wall.items():
        for i, a in enumerate(openings):
            for b in openings[i + 1:]:
                if a.offset < b.offset + b.width and b.offset < a.offset + a.width:
                    issues.append(RoomIssue(code="openings_overlap", message=f"Openings {a.id} and {b.id} overlap on wall {wid}.", element_id=b.id))

    for s in room.slopes:
        if s.wall_id not in wall_ids:
            issues.append(RoomIssue(code="slope_wall_missing", message=f"Slope {s.id} is on wall {s.wall_id}, which does not exist.", element_id=s.id))

    if polygon is not None:
        for b in room.beams:
            if not polygon.covers(LineString([(b.start.x, b.start.y), (b.end.x, b.end.y)])):
                issues.append(RoomIssue(code="beam_outside_room", message=f"Beam {b.id} goes outside the room.", element_id=b.id))

    if room.closure_wall_id is not None and room.closure_wall_id not in wall_ids:
        issues.append(RoomIssue(code="unknown_closure_wall", message=f"The wall chosen to absorb the closure gap ({room.closure_wall_id}) does not exist.", element_id=None))

    for d in room.diagonals:
        missing = [c for c in (d.a, d.b) if c not in wall_ids]
        if missing:
            issues.append(RoomIssue(code="diagonal_corner_missing", message=f"Diagonal {d.id} is measured from the corner of wall {', '.join(missing)}, which does not exist.", element_id=d.id))

    for wid in room.wall_measurements:
        if wid not in wall_ids:
            issues.append(RoomIssue(code="measurement_wall_missing", message=f"There is a measurement for wall {wid}, which does not exist.", element_id=wid))

    if room.ceiling_height < MIN_CEILING_HEIGHT:
        issues.append(RoomIssue(code="ceiling_too_low", message=f"Ceiling height is below {MIN_CEILING_HEIGHT} mm.", element_id=None))

    return issues


def wall_descriptors(room: Room) -> list[WallDescriptor]:
    lengths = [round(wall_length(room, w.id)) for w in room.walls]
    longest = max(lengths, default=0)
    door_walls = {d.wall_id for d in room.doors}
    window_walls = {w.wall_id for w in room.windows}
    return [
        WallDescriptor(
            wall_id=w.id,
            length=length,
            has_door=w.id in door_walls,
            has_window=w.id in window_walls,
            is_longest=length == longest,
        )
        for w, length in zip(room.walls, lengths)
    ]
