import math

from pydantic import BaseModel
from shapely import Polygon
from shapely.geometry.polygon import orient

from roombuilder.geometry.room import Point, Room

WINDOW_KEEP_LOW_DEPTH_MM = 500
DOOR_SWING_SEGMENTS = 16


class Zone(BaseModel):
    kind: str
    element_id: str
    polygon: list[Point]
    max_height: int | None = None


def _wall_frame(room: Room, wall_id: str):
    """Return (start, unit direction, inward normal, length) of a wall of a CCW room.

    None when the wall does not exist or has zero length.
    """
    n = len(room.walls)
    for i, w in enumerate(room.walls):
        if w.id == wall_id:
            nxt = room.walls[(i + 1) % n].start
            dx, dy = nxt.x - w.start.x, nxt.y - w.start.y
            length = math.hypot(dx, dy)
            if length == 0:
                return None
            ux, uy = dx / length, dy / length
            return (w.start.x, w.start.y), (ux, uy), (-uy, ux), length
    return None


def _room_polygon(room: Room) -> Polygon | None:
    if len(room.walls) < 3:
        return None
    poly = Polygon([(w.start.x, w.start.y) for w in room.walls])
    return poly if poly.is_valid and not poly.is_empty else None


def _zone(room_poly: Polygon | None, coords: list[tuple[float, float]], **fields) -> Zone | None:
    """Build a CCW integer-point zone, clipped to the room polygon when it is valid.

    If clipping leaves several parts, the largest is kept; an empty result drops the zone.
    """
    geom = Polygon(coords)
    if not geom.is_valid:
        geom = geom.buffer(0)
    if room_poly is not None:
        geom = geom.intersection(room_poly)
    if geom.geom_type != "Polygon":
        parts = [g for g in getattr(geom, "geoms", []) if g.geom_type == "Polygon"]
        geom = max(parts, key=lambda g: g.area, default=None)
    if geom is None or geom.is_empty or geom.area == 0:
        return None
    geom = orient(geom, 1.0)
    return Zone(polygon=[_pt(x, y) for x, y in geom.exterior.coords[:-1]], **fields)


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
    wall line toward the interior. A slope applies only where the point projects
    onto the wall's span (0 <= t <= wall length) and d >= -1 mm (d in [-1, 0]
    gives the knee height); elsewhere it is ignored, which keeps the wings of
    non-convex rooms unaffected. Slopes on a missing or zero-length wall are
    ignored. A slope never raises the ceiling.
    Beams: ceiling_height - drop within width / 2 of the beam's center segment.
    """
    h = float(room.ceiling_height)
    for s in room.slopes:
        frame = _wall_frame(room, s.wall_id)
        if frame is None:
            continue
        (px, py), (ux, uy), (nx, ny), length = frame
        t = (x - px) * ux + (y - py) * uy
        d = (x - px) * nx + (y - py) * ny
        if t < 0 or t > length or d < -1:
            continue
        d = max(0.0, d)
        h = min(h, s.knee_height + d * math.tan(math.radians(s.angle_deg)))
    for b in room.beams:
        if _dist_to_segment(x, y, b.start.x, b.start.y, b.end.x, b.end.y) <= b.width / 2:
            h = min(h, room.ceiling_height - b.drop)
    return h


def keepout_zones(room: Room) -> list[Zone]:
    room_poly = _room_polygon(room)
    zones = []
    for d in room.doors:
        frame = _wall_frame(room, d.wall_id)
        if d.swing != "in" or frame is None:
            continue
        (px, py), (ux, uy), (nx, ny), _ = frame
        # Hinge at the opening end nearer the wall start ("start") or farther ("end").
        if d.hinge == "start":
            hx, hy, sign = px + ux * d.offset, py + uy * d.offset, 1
        else:
            hx, hy, sign = px + ux * (d.offset + d.width), py + uy * (d.offset + d.width), -1
        coords = [(hx, hy)]
        for k in range(DOOR_SWING_SEGMENTS + 1):
            a = (math.pi / 2) * k / DOOR_SWING_SEGMENTS
            along, inward = math.cos(a) * d.width, math.sin(a) * d.width
            coords.append((hx + sign * ux * along + nx * inward, hy + sign * uy * along + ny * inward))
        zone = _zone(room_poly, coords, kind="door_swing", element_id=d.id)
        if zone:
            zones.append(zone)
    return zones


def keeplow_zones(room: Room) -> list[Zone]:
    room_poly = _room_polygon(room)
    zones = []
    for w in room.windows:
        frame = _wall_frame(room, w.wall_id)
        if frame is None:
            continue
        (px, py), (ux, uy), (nx, ny), _ = frame
        a0, a1 = w.offset, w.offset + w.width
        depth = WINDOW_KEEP_LOW_DEPTH_MM
        corners = [(a0, 0), (a1, 0), (a1, depth), (a0, depth)]
        coords = [(px + ux * a + nx * b, py + uy * a + ny * b) for a, b in corners]
        zone = _zone(room_poly, coords, kind="window", element_id=w.id, max_height=w.sill_height)
        if zone:
            zones.append(zone)
    return zones
