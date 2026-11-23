import keyring
import pytest


def create(client, **body):
    body.setdefault("name", "Local")
    body.setdefault("type", "ollama")
    return client.post("/api/providers", json=body)


def test_create_uses_default_base_url(client):
    r = create(client)
    assert r.status_code == 200
    assert r.json()["profile"]["base_url"] == "http://localhost:11434"
    assert r.json()["warning"] is None
    assert client.get("/api/providers").json()[0]["name"] == "Local"


def test_openai_compatible_requires_base_url(client):
    assert create(client, type="openai_compatible").status_code == 422
    r = create(client, type="openai_compatible", base_url="http://x:1/v1")
    assert r.status_code == 200


def test_api_key_stored_in_keyring_not_db(client, tmp_path, memory_keyring):
    r = create(client, type="openai", api_key="sk-test")
    assert r.json()["profile"]["has_api_key"] is True
    assert "sk-test" not in r.text
    assert "sk-test" not in client.get("/api/providers").text
    assert "sk-test" not in (tmp_path / "catalog.db").read_bytes().decode("latin-1")
    assert list(memory_keyring.store.values()) == ["sk-test"]


def test_update_changes_fields_and_key(client):
    pid = create(client, api_key="a")
    pid = pid.json()["profile"]["id"]
    r = client.put(f"/api/providers/{pid}", json={"name": "New", "api_key": "b"})
    assert r.status_code == 200
    assert r.json()["profile"]["name"] == "New"
    assert r.json()["profile"]["has_api_key"] is True
    assert client.put("/api/providers/nope", json={"name": "x"}).status_code == 404


def test_delete_removes_key(client, memory_keyring):
    pid = create(client, api_key="sk-test").json()["profile"]["id"]
    assert client.delete(f"/api/providers/{pid}").status_code == 204
    assert memory_keyring.store == {}
    assert client.get("/api/providers").json() == []


def test_unknown_id_404(client):
    assert client.delete("/api/providers/nope").status_code == 404


def test_keyring_failure_saves_profile_with_warning(client, monkeypatch):
    def boom(*a, **k):
        raise keyring.errors.KeyringError("no backend")

    monkeypatch.setattr(keyring, "set_password", boom)
    monkeypatch.setattr(keyring, "get_password", boom)
    r = create(client, api_key="sk-test")
    assert r.status_code == 200
    assert r.json()["profile"]["has_api_key"] is False
    assert "keyring" in r.json()["warning"]
    assert "sk-test" not in r.text


def test_openai_compatible_422_does_not_echo_api_key(client):
    r = client.post(
        "/api/providers", json={"name": "x", "type": "openai_compatible", "api_key": "sk-secret"}
    )
    assert r.status_code == 422
    assert "sk-secret" not in r.text
    assert "Base URL is required" in r.text
