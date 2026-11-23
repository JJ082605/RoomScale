import json

from roombuilder.geometry.room import Point, Room, Wall
from roombuilder.storage.projects import load_project, save_project
from datetime import datetime, timezone

from roombuilder.geometry.room import Project


def _create(client, name="Attic"):
    r = client.post("/api/projects", json={"name": name})
    assert r.status_code in (200, 201)
    return r.json()


def test_create_project_default_rectangle(client):
    p = _create(client)
    walls = p["room"]["walls"]
    assert [w["id"] for w in walls] == ["w1", "w2", "w3", "w4"]
    assert [(w["start"]["x"], w["start"]["y"]) for w in walls] == [
        (0, 0), (4000, 0), (4000, 3000), (0, 3000)
    ]
    assert client.get(f"/api/projects/{p['id']}").json()["name"] == "Attic"


def test_roundtrip_save_load(tmp_path):
    (tmp_path / "projects").mkdir()
    now = datetime.now(timezone.utc)
    proj = Project(
        id="a" * 32,
        name="X",
        room=Room(walls=[Wall(id="w1", start=Point(x=1, y=2))]),
        created_at=now,
        updated_at=now,
    )
    save_project(tmp_path, proj)
    assert load_project(tmp_path, proj.id) == proj


def test_corrupt_file_returns_409(client, tmp_path):
    pid = "b" * 32
    (tmp_path / "projects" / f"{pid}.json").write_text("{not json")
    r = client.get(f"/api/projects/{pid}")
    assert r.status_code == 409
    assert "could not be read" in r.json()["detail"]


def test_newer_schema_returns_409_and_put_does_not_overwrite(client, tmp_path):
    p = _create(client)
    path = tmp_path / "projects" / f"{p['id']}.json"
    data = json.loads(path.read_text())
    data["schema_version"] = 2
    path.write_text(json.dumps(data))
    before = path.read_bytes()
    r = client.get(f"/api/projects/{p['id']}")
    assert r.status_code == 409
    assert "newer version of Room Builder" in r.json()["detail"]
    assert client.put(f"/api/projects/{p['id']}", json={"name": "New"}).status_code == 409
    assert path.read_bytes() == before


def test_list_includes_broken_files_with_error(client, tmp_path):
    good = _create(client)
    bad = "c" * 32
    (tmp_path / "projects" / f"{bad}.json").write_text("{not json")
    items = {i["id"]: i for i in client.get("/api/projects").json()}
    assert items[good["id"]]["error"] is None
    assert items[bad]["error"]


def test_put_and_delete(client):
    p = _create(client)
    r = client.put(f"/api/projects/{p['id']}", json={"name": "Renamed"})
    assert r.status_code == 200 and r.json()["name"] == "Renamed"
    assert client.delete(f"/api/projects/{p['id']}").status_code == 204
    assert client.get(f"/api/projects/{p['id']}").status_code == 404


def test_invalid_id_404(client):
    assert client.get("/api/projects/..%2Fx").status_code == 404
    assert client.get("/api/projects/nothex").status_code == 404


def test_io_error_returns_409_distinct_from_invalid_json(client, tmp_path):
    pid = "d" * 32
    (tmp_path / "projects" / f"{pid}.json").mkdir()
    r = client.get(f"/api/projects/{pid}")
    assert r.status_code == 409
    detail = r.json()["detail"]
    assert "could not be read" in detail
    assert "not valid JSON" not in detail


def test_copy_file_not_listed_as_duplicate_and_not_openable(client, tmp_path):
    p = _create(client)
    src = tmp_path / "projects" / f"{p['id']}.json"
    (tmp_path / "projects" / f"{p['id']} copy.json").write_bytes(src.read_bytes())
    items = client.get("/api/projects").json()
    ids = [i["id"] for i in items]
    assert ids.count(p["id"]) == 1
    copy = next(i for i in items if i["id"] == f"{p['id']} copy")
    assert "valid project id" in copy["error"]
    assert client.get(f"/api/projects/{p['id']} copy").status_code == 404


def test_hex_named_file_with_other_internal_id_loads_as_stem(client, tmp_path):
    p = _create(client)
    other = "c" * 32
    src = tmp_path / "projects" / f"{p['id']}.json"
    (tmp_path / "projects" / f"{other}.json").write_bytes(src.read_bytes())
    assert client.get(f"/api/projects/{other}").json()["id"] == other
    assert other in [i["id"] for i in client.get("/api/projects").json()]
    before = src.read_bytes()
    assert client.put(f"/api/projects/{other}", json={"name": "Renamed"}).json()["id"] == other
    assert src.read_bytes() == before
    assert client.delete(f"/api/projects/{other}").status_code == 204
    assert src.exists()
    assert client.get(f"/api/projects/{p['id']}").status_code == 200
