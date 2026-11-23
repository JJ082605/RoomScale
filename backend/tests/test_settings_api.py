def test_health(client):
    assert client.get("/api/health").json() == {"ok": True, "version": "0.1.0"}


def test_settings_default_units(client):
    assert client.get("/api/settings").json()["units"] == "cm"


def test_settings_roundtrip(client):
    r = client.put("/api/settings", json={"units": "in"})
    assert r.status_code == 200
    assert client.get("/api/settings").json()["units"] == "in"


def test_settings_invalid_units(client):
    assert client.put("/api/settings", json={"units": "furlong"}).status_code == 422


def test_data_dir_created(client, tmp_path):
    assert (tmp_path / "projects").is_dir()
    assert (tmp_path / "catalog.db").exists()


def test_unknown_host_header_rejected(client):
    assert client.get("/api/health", headers={"Host": "evil.example"}).status_code == 400
    assert client.get("/api/health", headers={"Host": "localhost:8000"}).status_code == 200
