import math

import numpy as np
import pytest

from roombuilder.geometry.reconcile import reconcile
from roombuilder.geometry.room import Diagonal, Room
from roombuilder.geometry.validate import wall_length

RECT = [(0, 0), (4000, 0), (4000, 3000), (0, 3000)]


def make_room(corners, **kw) -> Room:
    walls = [{"id": f"w{i + 1}", "start": {"x": x, "y": y}} for i, (x, y) in enumerate(corners)]
    return Room(walls=walls, **kw)


def corners(room: Room) -> list[tuple[int, int]]:
    return [(w.start.x, w.start.y) for w in room.walls]


def direction(room: Room, i: int) -> tuple[float, float]:
    a = room.walls[i].start
    b = room.walls[(i + 1) % len(room.walls)].start
    length = math.dist((a.x, a.y), (b.x, b.y))
    return ((b.x - a.x) / length, (b.y - a.y) / length)


def rigid_align(src, dst):
    """Rotate and translate src onto dst (Kabsch, no scaling)."""
    p, q = np.asarray(src, float), np.asarray(dst, float)
    pc, qc = p - p.mean(axis=0), q - q.mean(axis=0)
    u, _, vt = np.linalg.svd(pc.T @ qc)
    d = np.sign(np.linalg.det(u @ vt))
    rot = u @ np.diag([1.0, d]) @ vt
    return pc @ rot + q.mean(axis=0)


def residual(result, ref_id):
    (r,) = [r for r in result.residuals if r.ref_id == ref_id]
    return r


def test_rectangle_closes_no_gap():
    room = make_room(RECT, wall_measurements={"w1": 4000, "w2": 3000, "w3": 4000, "w4": 3000})
    result = reconcile(room)
    assert result.gap_mm == 0
    assert corners(result.room) == RECT
    assert all(r.delta == 0 for r in result.residuals)


def test_gap_reported_on_closure_wall():
    room = make_room(
        RECT,
        wall_measurements={"w1": 4000, "w2": 3000, "w3": 4000, "w4": 3032},
        closure_wall_id="w4",
    )
    result = reconcile(room)
    assert result.gap_mm == pytest.approx(32, abs=0.5)
    assert corners(result.room) == RECT
    w4 = residual(result, "w4")
    assert w4.kind == "wall" and w4.measured == 3032
    assert w4.actual == pytest.approx(3000)
    assert w4.delta == pytest.approx(-32, abs=0.5)


def test_choose_different_closure_wall():
    room = make_room(
        RECT,
        wall_measurements={"w1": 4000, "w2": 3000, "w3": 4000, "w4": 3032},
        closure_wall_id="w2",
    )
    result = reconcile(room)
    out = result.room
    assert corners(out) == [(0, -32), (4000, -32), (4000, 3000), (0, 3000)]
    assert wall_length(out, "w2") == pytest.approx(3032, abs=0.5)
    for i, wid, length in [(0, "w1", 4000), (2, "w3", 4000), (3, "w4", 3032)]:
        assert wall_length(out, wid) == pytest.approx(length, abs=0.5)
        assert direction(out, i) == pytest.approx(direction(room, i))
    xs = [x for x, _ in corners(out)]
    assert max(xs) - min(xs) == 4000
    assert result.gap_mm == pytest.approx(32, abs=0.5)
    assert residual(result, "w2").delta == pytest.approx(32, abs=0.5)


def test_no_measurements_reproduces_sketch():
    skewed = [(0, 0), (4000, 0), (4300, 3000), (0, 2800)]
    room = make_room(skewed, closure_wall_id="w2")
    result = reconcile(room)
    assert result.room == room
    assert result.gap_mm == 0
    assert result.residuals == []


def test_other_room_fields_untouched():
    room = make_room(
        RECT,
        wall_measurements={"w4": 3032},
        doors=[{"id": "d", "wall_id": "w1", "offset": 500, "width": 800}],
        slopes=[{"id": "s", "wall_id": "w2", "knee_height": 1000, "angle_deg": 45}],
        ceiling_height=2400,
    )
    out = reconcile(room).room
    assert out.model_dump(exclude={"walls"}) == room.model_dump(exclude={"walls"})


def test_diagonal_fixes_skewed_quad():
    true = [(0, 0), (4000, 0), (4300, 3000), (0, 2800)]
    measured = {f"w{i + 1}": round(math.dist(true[i], true[(i + 1) % 4])) for i in range(4)}
    diagonal = Diagonal(id="d1", a="w1", b="w3", length=round(math.dist(true[0], true[2])))
    room = make_room(RECT, wall_measurements=measured, diagonals=[diagonal])
    result = reconcile(room)
    aligned = rigid_align(corners(result.room), true)
    assert np.linalg.norm(aligned - np.asarray(true, float), axis=1).max() < 5
    assert residual(result, "d1").kind == "diagonal"
    assert result.gap_mm < 2


@pytest.mark.parametrize("diagonals", [[], [Diagonal(id="d1", a="w1", b="w2", length=1000)]], ids=["traverse", "least_squares"])
def test_inconsistent_measurements_report_residuals(diagonals):
    room = make_room(
        [(0, 0), (1000, 0), (500, 800)],
        wall_measurements={"w1": 1000, "w2": 1000, "w3": 3000},
        diagonals=diagonals,
    )
    result = reconcile(room)
    assert result.gap_mm > 0
    assert any(abs(r.delta) > 1 for r in result.residuals)


def test_reconcile_endpoint_normalizes(client):
    cw = make_room(
        [(0, 0), (0, 3000), (4000, 3000), (4000, 0)],
        wall_measurements={"w1": 3032},
        closure_wall_id="w1",
    )
    r = client.post("/api/rooms/reconcile", json={"room": cw.model_dump()})
    assert r.status_code == 200
    body = r.json()
    assert body["gap_mm"] == pytest.approx(32, abs=0.5)
    out = Room.model_validate(body["room"])
    xs, ys = zip(*corners(out))
    area2 = sum(xs[i] * ys[(i + 1) % 4] - xs[(i + 1) % 4] * ys[i] for i in range(4))
    assert area2 > 0
    assert [res["ref_id"] for res in body["residuals"]] == [out.closure_wall_id]


# Fix round 1: reconcile is a pure function of the sketch.

PENTAGON = [(0, 0), (4000, 0), (4100, 2900), (1000, 3400), (-300, 1750)]
PENTAGON_MEASURED = {"w1": 3950, "w2": 2903, "w3": 3150, "w4": 2251, "w5": 1803}
PENTAGON_DIAGONAL = Diagonal(id="d1", a="w1", b="w3", length=5000)


def pentagon(**kw) -> Room:
    return make_room(PENTAGON, wall_measurements=PENTAGON_MEASURED, **kw)


@pytest.mark.parametrize("diagonals", [[], [PENTAGON_DIAGONAL]], ids=["traverse", "least_squares"])
def test_does_not_mutate_input(diagonals):
    room = pentagon(diagonals=diagonals, closure_wall_id="w3")
    before = room.model_copy(deep=True)
    reconcile(room)
    assert room == before


@pytest.mark.parametrize("diagonals", [[], [PENTAGON_DIAGONAL]], ids=["traverse", "least_squares"])
def test_deterministic(diagonals):
    room = pentagon(diagonals=diagonals)
    first = reconcile(room)
    assert all(reconcile(room) == first for _ in range(3))
    assert reconcile(room.model_copy(deep=True)) == first


def test_closure_choice_independent_of_previous_choice():
    sketch = pentagon()
    w2_first = reconcile(sketch.model_copy(update={"closure_wall_id": "w2"}))
    w5 = reconcile(sketch.model_copy(update={"closure_wall_id": "w5"}))
    w2_again = reconcile(sketch.model_copy(update={"closure_wall_id": "w2"}))
    assert w2_again == w2_first
    assert w5.gap_mm == pytest.approx(w2_first.gap_mm, abs=1e-6)
    for result, closure in [(w2_first, "w2"), (w5, "w5")]:
        for wid, measured in PENTAGON_MEASURED.items():
            if wid != closure:
                assert wall_length(result.room, wid) == pytest.approx(measured, abs=1)
        assert abs(residual(result, closure).delta) > 1


def test_no_warning_on_normal_fit(caplog):
    with caplog.at_level("WARNING", logger="roombuilder.geometry.reconcile"):
        reconcile(pentagon(diagonals=[PENTAGON_DIAGONAL]))
        reconcile(make_room([(0, 0), (1000, 0), (500, 800)], wall_measurements={"w3": 3000}, diagonals=[Diagonal(id="d", a="w1", b="w2", length=1000)]))
    assert caplog.records == []


def test_failed_fit_logs_warning(monkeypatch, caplog):
    from scipy.optimize import OptimizeResult

    import roombuilder.geometry.reconcile as mod

    def failing(fun, x0, **kw):
        return OptimizeResult(x=x0, success=False, status=0, message="max evaluations")

    monkeypatch.setattr(mod, "least_squares", failing)
    with caplog.at_level("WARNING", logger="roombuilder.geometry.reconcile"):
        result = reconcile(pentagon(diagonals=[PENTAGON_DIAGONAL]))
    assert corners(result.room) == PENTAGON
    assert [r.levelname for r in caplog.records] == ["WARNING"]
    assert "max evaluations" in caplog.records[0].getMessage()
