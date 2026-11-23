"""Reconcile tape-measured lengths with the drawn polygon.

Without diagonals, a traverse walks every wall except the closure wall at its
measured length and current direction; the closure wall absorbs the gap, which
is reported, never hidden. With diagonals, a least-squares fit over the corner
positions settles the shape. Assumes a counter-clockwise room (the API
normalizes first).

Contract: ``reconcile`` is a pure function of the *sketch* (the room as drawn,
plus its measurements). It never mutates its input, and the same sketch always
gives the same result. Callers must keep the sketch as the source of truth and
only display the output; they must NOT feed the output back in as the next
input. The traverse takes each wall's direction from the sketch's drawn
vertices, so a reconciled room fed back would carry the previous closure
choice into the next result. Diagonals and measurements that reference
unknown wall ids are skipped here; ``validate_room`` reports them.
"""

import logging
import math
from typing import Literal

import numpy as np
from pydantic import BaseModel
from scipy.optimize import least_squares

from roombuilder.geometry.room import Point, Room
from roombuilder.geometry.validate import wall_length

logger = logging.getLogger(__name__)

ANGLE_PRIOR_WEIGHT = 0.05 * 1000  # residual units per radian of corner-angle change


class Residual(BaseModel):
    ref_id: str
    kind: Literal["wall", "diagonal"]
    measured: int
    actual: float
    delta: float


class ReconcileResult(BaseModel):
    room: Room
    gap_mm: float
    residuals: list[Residual]


def reconcile(room: Room) -> ReconcileResult:
    n = len(room.walls)
    if n < 3:
        return ReconcileResult(room=room, gap_mm=0.0, residuals=_residuals(room))
    verts = np.array([(w.start.x, w.start.y) for w in room.walls], dtype=float)
    if _diagonals(room):
        new_verts = _least_squares(room, verts)
        out = _with_vertices(room, new_verts)
        residuals = _residuals(out)
        gap = math.sqrt(sum(r.delta**2 for r in residuals) / len(residuals))
    else:
        new_verts, gap = _traverse(room, verts)
        out = _with_vertices(room, new_verts)
        residuals = _residuals(out)
    return ReconcileResult(room=out, gap_mm=gap, residuals=residuals)


def _measured_lengths(room: Room) -> list[int | None]:
    return [room.wall_measurements.get(w.id) for w in room.walls]


def _diagonals(room: Room) -> list[tuple[str, int, int, int]]:
    """(id, corner index a, corner index b, length) for diagonals on known walls."""
    index = {w.id: i for i, w in enumerate(room.walls)}
    return [(d.id, index[d.a], index[d.b], d.length) for d in room.diagonals if d.a in index and d.b in index]


def _traverse(room: Room, verts: np.ndarray) -> tuple[np.ndarray, float]:
    n = len(verts)
    ids = [w.id for w in room.walls]
    k = ids.index(room.closure_wall_id) if room.closure_wall_id in ids else n - 1
    measured = _measured_lengths(room)

    def unit(i: int) -> np.ndarray:
        d = verts[(i + 1) % n] - verts[i]
        length = math.hypot(*d)
        return d / length if length else np.zeros(2)

    new = verts.copy()
    p = verts[(k + 1) % n].copy()
    for step in range(1, n):
        i = (k + step) % n
        new[i] = p
        length = measured[i] if measured[i] is not None else math.hypot(*(verts[(i + 1) % n] - verts[i]))
        p = p + unit(i) * length
    new[k] = p
    gap = 0.0
    if measured[k] is not None:
        gap = float(math.hypot(*(p + unit(k) * measured[k] - verts[(k + 1) % n])))
    return new, gap


def _least_squares(room: Room, verts: np.ndarray) -> np.ndarray:
    """Fit corners to measured walls and diagonals.

    Corner 0 is fixed and corner 1 slides along wall 0's current direction, so
    the parameters are wall 0's length plus the free coordinates of corners
    2..n-1 (no rigid motion left to drift).
    """
    n = len(verts)
    measured = _measured_lengths(room)
    diagonals = _diagonals(room)
    v0 = verts[0]
    d0 = verts[1] - v0
    len0 = math.hypot(*d0)
    u0 = d0 / len0 if len0 else np.array([1.0, 0.0])

    def unpack(x: np.ndarray) -> np.ndarray:
        return np.vstack([v0, v0 + x[0] * u0, x[1:].reshape(n - 2, 2)])

    def turn_angles(v: np.ndarray) -> np.ndarray:
        d_out = np.roll(v, -1, axis=0) - v
        d_in = np.roll(d_out, 1, axis=0)
        cross = d_in[:, 0] * d_out[:, 1] - d_in[:, 1] * d_out[:, 0]
        dot = (d_in * d_out).sum(axis=1)
        return np.arctan2(cross, dot)

    base_angles = turn_angles(verts)

    def residuals(x: np.ndarray) -> np.ndarray:
        v = unpack(x)
        lengths = np.hypot(*(np.roll(v, -1, axis=0) - v).T)
        terms = [lengths[i] - m for i, m in enumerate(measured) if m is not None]
        terms += [math.hypot(*(v[b] - v[a])) - length for _, a, b, length in diagonals]
        delta = turn_angles(v) - base_angles
        delta = (delta + math.pi) % (2 * math.pi) - math.pi
        return np.concatenate([terms, ANGLE_PRIOR_WEIGHT * delta])

    x0 = np.concatenate([[len0], verts[2:].ravel()])
    fit = least_squares(residuals, x0)
    if not fit.success:
        logger.warning("Least-squares reconcile did not converge: %s", fit.message)
    return unpack(fit.x)


def _with_vertices(room: Room, verts: np.ndarray) -> Room:
    walls = [
        w.model_copy(update={"start": Point(x=round(float(x)), y=round(float(y)))})
        for w, (x, y) in zip(room.walls, verts)
    ]
    return room.model_copy(update={"walls": walls})


def _residuals(room: Room) -> list[Residual]:
    out = [
        Residual(ref_id=w.id, kind="wall", measured=m, actual=(actual := wall_length(room, w.id)), delta=actual - m)
        for w in room.walls
        if (m := room.wall_measurements.get(w.id)) is not None
    ]
    for diag_id, a, b, length in _diagonals(room):
        pa, pb = room.walls[a].start, room.walls[b].start
        actual = math.dist((pa.x, pa.y), (pb.x, pb.y))
        out.append(Residual(ref_id=diag_id, kind="diagonal", measured=length, actual=actual, delta=actual - length))
    return out
