import math

from pydantic import BaseModel

from roombuilder.geometry.room import Point, Room

WINDOW_KEEP_LOW_DEPTH_MM = 500
DOOR_SWING_SEGMENTS = 16


class Zone(BaseModel):
    kind: str
    element_id: str
    polygon: list[Point]
    max_height: int | None = None


def _wall_frame(room: Room, wall_id: str):
    """Return (start, unit direction, inward normal) of a wall of a CCW room."""
    n = len(room.walls)
    for i, w in enumerate(room.walls):
        if w.id == wall_id:
            nxt = room.walls[(i + 1) % n].start
            dx, dy = nxt.x - w.start.x, nxt.y - w.start.y
            length = math.hypot(dx, dy)
            ux, uy = dx / length, dy / length
            return (w.start.x, w.start.y), (ux, uy), (-uy, ux)
    raise KeyError(wall_id)


def _pt(x: float, y: float) -> Point:
    return Point(x=round(x), y=round(y))


def _dist_to_segment(px, py, ax, ay, bx, by) -> float:
    dx, dy = bx - ax, by - ay
    len2 = dx * dx + dy * dy
    t = 0.0 if len2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len2))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def height_at(room: Room, x: float, y: float) -> float:
    """Ceiling height in mm at plan point (x, y), for a counter-clockwise room.

    Slopes: knee_height + d * tan(angle), d being the distance from the slope's
    wall line toward the interior. Points on the outer side (d < 0) are clamped
    to d = 0, so they get the knee height. A slope never raises the ceiling.
    Beams: ceiling_height - drop within width / 2 of the beam's center segment.
    """
    h = float(room.ceiling_height)
    for s in room.slopes:
        (px, py), _, (nx, ny) = _wall_frame(room, s.wall_id)
        d = max(0.0, (x - px) * nx + (y - py) * ny)
        h = min(h, s.knee_height + d * math.tan(math.radians(s.angle_deg)))
    for b in room.beams:
        if _dist_to_segment(x, y, b.start.x, b.start.y, b.end.x, b.end.y) <= b.width / 2:
            h = min(h, room.ceiling_height - b.drop)
    return h


def keepout_zones(room: Room) -> list[Zone]:
    zones = []
    for d in room.doors:
        if d.swing != "in":
            continue
        (px, py), (ux, uy), (nx, ny) = _wall_frame(room, d.wall_id)
        # Hinge at the opening end nearer the wall start ("start") or farther ("end").
        if d.hinge == "start":
            hx, hy, sign = px + ux * d.offset, py + uy * d.offset, 1
        else:
            hx, hy, sign = px + ux * (d.offset + d.width), py + uy * (d.offset + d.width), -1
        poly = [_pt(hx, hy)]
        for k in range(DOOR_SWING_SEGMENTS + 1):
            a = (math.pi / 2) * k / DOOR_SWING_SEGMENTS
            along, inward = math.cos(a) * d.width, math.sin(a) * d.width
            poly.append(_pt(hx + sign * ux * along + nx * inward, hy + sign * uy * along + ny * inward))
        zones.append(Zone(kind="door_swing", element_id=d.id, polygon=poly))
    return zones


def keeplow_zones(room: Room) -> list[Zone]:
    zones = []
    for w in room.windows:
        (px, py), (ux, uy), (nx, ny) = _wall_frame(room, w.wall_id)
        a0, a1 = w.offset, w.offset + w.width
        depth = WINDOW_KEEP_LOW_DEPTH_MM
        corners = [(a0, 0), (a1, 0), (a1, depth), (a0, depth)]
        poly = [_pt(px + ux * a + nx * b, py + uy * a + ny * b) for a, b in corners]
        zones.append(Zone(kind="window", element_id=w.id, polygon=poly, max_height=w.sill_height))
    return zones
