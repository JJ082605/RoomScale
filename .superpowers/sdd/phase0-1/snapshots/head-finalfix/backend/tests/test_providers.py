import httpx
import pytest

from roombuilder.ai.models import ModelInfo, ProviderProfile
from roombuilder.ai.providers import ProviderError, make_provider


def profile(type_: str, base_url: str = "http://host") -> ProviderProfile:
    return ProviderProfile(id="p1", name="n", type=type_, base_url=base_url, has_api_key=True)


def client_for(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_openai_compat_lists_models():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["auth"] = request.headers.get("authorization")
        seen["url"] = str(request.url)
        return httpx.Response(200, json={"data": [{"id": "gpt-x"}]})

    p = make_provider(profile("openai"), "sk-1", client_for(handler))
    assert p.list_models() == [ModelInfo(id="gpt-x", vision=None)]
    assert seen == {"auth": "Bearer sk-1", "url": "http://host/models"}


def test_anthropic_headers_and_models():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["key"] = request.headers.get("x-api-key")
        seen["ver"] = request.headers.get("anthropic-version")
        seen["url"] = str(request.url)
        return httpx.Response(200, json={"data": [{"id": "claude-x"}]})

    p = make_provider(profile("anthropic"), "k", client_for(handler))
    assert p.list_models() == [ModelInfo(id="claude-x", vision=True)]
    assert seen == {"key": "k", "ver": "2023-06-01", "url": "http://host/v1/models"}


def ollama_handler(show_bodies: dict):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": n} for n in show_bodies]})
        import json

        name = json.loads(request.content)["model"]
        return httpx.Response(200, json=show_bodies[name])

    return handler


def test_ollama_tags_and_vision():
    h = ollama_handler(
        {"llava": {"capabilities": ["completion", "vision"]}, "llama3": {"capabilities": ["completion"]}}
    )
    models = make_provider(profile("ollama"), None, client_for(h)).list_models()
    assert models == [ModelInfo(id="llava", vision=True), ModelInfo(id="llama3", vision=False)]


def test_ollama_show_without_capabilities_is_unknown():
    h = ollama_handler({"old": {"details": {}}})
    models = make_provider(profile("ollama"), None, client_for(h)).list_models()
    assert models == [ModelInfo(id="old", vision=None)]


def error_of(handler) -> str:
    with pytest.raises(ProviderError) as exc:
        make_provider(profile("openai", "http://host"), "secret-key", client_for(handler)).list_models()
    return str(exc.value)


def test_connect_error_readable():
    def handler(request):
        raise httpx.ConnectError("boom")

    assert error_of(handler) == "Can't reach http://host. Is the server running and reachable on your network?"


def test_timeout_readable():
    def handler(request):
        raise httpx.ReadTimeout("slow")

    assert error_of(handler) == "http://host didn't respond within 10 s."


def test_401_readable():
    msg = error_of(lambda request: httpx.Response(401, text="nope"))
    assert msg == "The server rejected the API key (HTTP 401)."
    assert "secret-key" not in msg


def test_other_http_error_truncates_body():
    assert error_of(lambda request: httpx.Response(500, text="x" * 300)) == "HTTP 500: " + "x" * 200


def test_unexpected_shape_readable():
    assert error_of(lambda request: httpx.Response(200, json={"nope": 1})) == "Unexpected response from server."
    assert error_of(lambda request: httpx.Response(200, text="not json")) == "Unexpected response from server."


def test_endpoint_returns_200_with_error(client):
    def handler(request):
        raise httpx.ConnectError("boom")

    client.app.state.http_transport = httpx.MockTransport(handler)
    created = client.post(
        "/api/providers", json={"name": "a", "type": "openai", "api_key": "sk-secret"}
    ).json()["profile"]
    r = client.post(f"/api/providers/{created['id']}/test")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is False and body["error"]
    assert "sk-secret" not in r.text


def test_endpoint_success_and_unknown_id(client):
    client.app.state.http_transport = httpx.MockTransport(
        lambda request: httpx.Response(200, json={"data": [{"id": "m"}]})
    )
    created = client.post("/api/providers", json={"name": "a", "type": "openai"}).json()["profile"]
    r = client.post(f"/api/providers/{created['id']}/test")
    assert r.json() == {"ok": True, "models": [{"id": "m", "vision": None}], "error": None}
    assert client.post("/api/providers/nope/test").status_code == 404


def test_ollama_sends_bearer_key_on_tags_and_show():
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((request.url.path, request.headers.get("authorization")))
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": "m"}]})
        return httpx.Response(200, json={"capabilities": ["vision"]})

    p = make_provider(profile("ollama"), "ok-key", client_for(handler))
    assert p.list_models() == [ModelInfo(id="m", vision=True)]
    assert seen == [("/api/tags", "Bearer ok-key"), ("/api/show", "Bearer ok-key")]


def test_ollama_without_key_sends_no_auth():
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.headers.get("authorization"))
        return httpx.Response(200, json={"models": []})

    make_provider(profile("ollama"), None, client_for(handler)).list_models()
    assert seen == [None]


def test_invalid_base_url_maps_to_provider_error():
    p = make_provider(profile("openai", "http://[::1"), "k", httpx.Client())
    with pytest.raises(ProviderError, match="base URL isn't valid"):
        p.list_models()
