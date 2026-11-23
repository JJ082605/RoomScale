# Review package: base-t4 -> head-t4 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files backend/roombuilder/ai/models.py and backend/roombuilder/ai/models.py differ
Only in backend/roombuilder/ai: providers
Files backend/roombuilder/api/providers.py and backend/roombuilder/api/providers.py differ
Only in backend/tests: test_providers.py

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t4/backend/roombuilder/ai/models.py head-t4/backend/roombuilder/ai/models.py
--- base-t4/backend/roombuilder/ai/models.py	2026-11-22 20:11:31
+++ head-t4/backend/roombuilder/ai/models.py	2026-11-22 20:13:35
@@ -13,10 +13,23 @@
     "openai_compatible": None,
 }
 
 
 class ProviderProfile(BaseModel):
     id: str
     name: str = Field(min_length=1, max_length=60)
     type: ProviderType
     base_url: str
     has_api_key: bool
+
+
+class ModelInfo(BaseModel):
+    id: str
+    vision: bool | None = None  # None means unknown
+
+
+class TestResult(BaseModel):
+    __test__ = False  # not a pytest class
+
+    ok: bool
+    models: list[ModelInfo] = []
+    error: str | None = None
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t4/backend/roombuilder/ai/providers/__init__.py head-t4/backend/roombuilder/ai/providers/__init__.py
--- base-t4/backend/roombuilder/ai/providers/__init__.py	1969-12-31 19:00:00
+++ head-t4/backend/roombuilder/ai/providers/__init__.py	2026-11-22 20:13:35
@@ -0,0 +1,19 @@
+import httpx
+
+from roombuilder.ai.models import ProviderProfile
+from roombuilder.ai.providers.anthropic import AnthropicProvider
+from roombuilder.ai.providers.base import Provider, ProviderError
+from roombuilder.ai.providers.ollama import OllamaProvider
+from roombuilder.ai.providers.openai_compat import OpenAICompatProvider
+
+__all__ = ["Provider", "ProviderError", "make_provider"]
+
+
+def make_provider(
+    profile: ProviderProfile, api_key: str | None, client: httpx.Client | None = None
+) -> Provider:
+    if profile.type == "ollama":
+        return OllamaProvider(profile.base_url, api_key, client)
+    if profile.type == "anthropic":
+        return AnthropicProvider(profile.base_url, api_key, client)
+    return OpenAICompatProvider(profile.base_url, api_key, client)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t4/backend/roombuilder/ai/providers/anthropic.py head-t4/backend/roombuilder/ai/providers/anthropic.py
--- base-t4/backend/roombuilder/ai/providers/anthropic.py	1969-12-31 19:00:00
+++ head-t4/backend/roombuilder/ai/providers/anthropic.py	2026-11-22 20:13:35
@@ -0,0 +1,17 @@
+from roombuilder.ai.models import ModelInfo
+from roombuilder.ai.providers.base import HttpProvider, shape_error
+
+
+class AnthropicProvider(HttpProvider):
+    def __init__(self, base_url, api_key, client=None):
+        headers = {"anthropic-version": "2023-06-01"}
+        if api_key:
+            headers["x-api-key"] = api_key
+        super().__init__(base_url, headers, client)
+
+    def list_models(self) -> list[ModelInfo]:
+        data = self.request("GET", "/v1/models")
+        try:
+            return [ModelInfo(id=m["id"], vision=True) for m in data["data"]]
+        except (KeyError, TypeError):
+            raise shape_error() from None
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t4/backend/roombuilder/ai/providers/base.py head-t4/backend/roombuilder/ai/providers/base.py
--- base-t4/backend/roombuilder/ai/providers/base.py	1969-12-31 19:00:00
+++ head-t4/backend/roombuilder/ai/providers/base.py	2026-11-22 20:13:35
@@ -0,0 +1,53 @@
+from typing import Any, Protocol
+
+import httpx
+
+from roombuilder.ai.models import ModelInfo
+
+TIMEOUT_SECONDS = 10
+BAD_SHAPE = "Unexpected response from server."
+
+
+class ProviderError(Exception):
+    pass
+
+
+class Provider(Protocol):
+    def list_models(self) -> list[ModelInfo]: ...
+
+
+class HttpProvider:
+    """Shared HTTP plumbing: maps every transport/HTTP failure to a ProviderError."""
+
+    def __init__(self, base_url: str, headers: dict[str, str], client: httpx.Client | None):
+        self.base_url = base_url.rstrip("/")
+        self.headers = headers
+        self.client = client or httpx.Client()
+
+    def request(self, method: str, path: str, json: Any = None) -> Any:
+        try:
+            resp = self.client.request(
+                method,
+                self.base_url + path,
+                headers=self.headers,
+                json=json,
+                timeout=TIMEOUT_SECONDS,
+            )
+        except httpx.TimeoutException:
+            raise ProviderError(f"{self.base_url} didn't respond within {TIMEOUT_SECONDS} s.") from None
+        except httpx.TransportError:
+            raise ProviderError(
+                f"Can't reach {self.base_url}. Is the server running and reachable on your network?"
+            ) from None
+        if resp.status_code in (401, 403):
+            raise ProviderError(f"The server rejected the API key (HTTP {resp.status_code}).")
+        if not resp.is_success:
+            raise ProviderError(f"HTTP {resp.status_code}: {resp.text[:200]}")
+        try:
+            return resp.json()
+        except ValueError:
+            raise ProviderError(BAD_SHAPE) from None
+
+
+def shape_error() -> ProviderError:
+    return ProviderError(BAD_SHAPE)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t4/backend/roombuilder/ai/providers/ollama.py head-t4/backend/roombuilder/ai/providers/ollama.py
--- base-t4/backend/roombuilder/ai/providers/ollama.py	1969-12-31 19:00:00
+++ head-t4/backend/roombuilder/ai/providers/ollama.py	2026-11-22 20:13:35
@@ -0,0 +1,20 @@
+from roombuilder.ai.models import ModelInfo
+from roombuilder.ai.providers.base import HttpProvider, shape_error
+
+
+class OllamaProvider(HttpProvider):
+    def __init__(self, base_url, api_key=None, client=None):
+        super().__init__(base_url, {}, client)
+
+    def list_models(self) -> list[ModelInfo]:
+        tags = self.request("GET", "/api/tags")
+        try:
+            names = [m["name"] for m in tags["models"]]
+            return [ModelInfo(id=n, vision=self._vision(n)) for n in names]
+        except (KeyError, TypeError):
+            raise shape_error() from None
+
+    def _vision(self, name: str) -> bool | None:
+        info = self.request("POST", "/api/show", json={"model": name})
+        caps = info.get("capabilities") if isinstance(info, dict) else None
+        return None if caps is None else "vision" in caps
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t4/backend/roombuilder/ai/providers/openai_compat.py head-t4/backend/roombuilder/ai/providers/openai_compat.py
--- base-t4/backend/roombuilder/ai/providers/openai_compat.py	1969-12-31 19:00:00
+++ head-t4/backend/roombuilder/ai/providers/openai_compat.py	2026-11-22 20:13:35
@@ -0,0 +1,15 @@
+from roombuilder.ai.models import ModelInfo
+from roombuilder.ai.providers.base import HttpProvider, shape_error
+
+
+class OpenAICompatProvider(HttpProvider):
+    def __init__(self, base_url, api_key, client=None):
+        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
+        super().__init__(base_url, headers, client)
+
+    def list_models(self) -> list[ModelInfo]:
+        data = self.request("GET", "/models")
+        try:
+            return [ModelInfo(id=m["id"], vision=None) for m in data["data"]]
+        except (KeyError, TypeError):
+            raise shape_error() from None
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t4/backend/roombuilder/api/providers.py head-t4/backend/roombuilder/api/providers.py
--- base-t4/backend/roombuilder/api/providers.py	2026-11-22 20:11:31
+++ head-t4/backend/roombuilder/api/providers.py	2026-11-22 20:13:35
@@ -1,18 +1,21 @@
 import sqlite3
 from typing import Self
 
-from fastapi import APIRouter, Depends, HTTPException, Response
+import httpx
+from fastapi import APIRouter, Depends, HTTPException, Request, Response
 from pydantic import BaseModel, Field, model_validator
 
-from roombuilder.ai.models import DEFAULT_BASE_URLS, ProviderProfile, ProviderType
+from roombuilder.ai.models import DEFAULT_BASE_URLS, ProviderProfile, ProviderType, TestResult
 from roombuilder.ai.profiles import ProfileStore
+from roombuilder.ai.providers import ProviderError, make_provider
+from roombuilder.ai.secrets import SecretStoreError, get_api_key
 from roombuilder.api.settings import get_conn
 
 router = APIRouter()
 
 
 class ProfileCreate(BaseModel):
     name: str = Field(min_length=1, max_length=60)
     type: ProviderType
     base_url: str | None = None
     api_key: str | None = None
@@ -61,10 +64,27 @@
     return ProfileResult(profile=profile, warning=warning)
 
 
 @router.delete("/providers/{id}", status_code=204)
 def delete_provider(id: str, store: ProfileStore = Depends(get_store)) -> Response:
     try:
         store.delete(id)
     except KeyError:
         raise HTTPException(404, "Unknown provider profile") from None
     return Response(status_code=204)
+
+
+@router.post("/providers/{id}/test")
+def test_provider(id: str, request: Request, store: ProfileStore = Depends(get_store)) -> TestResult:
+    try:
+        profile = store.get(id)
+    except KeyError:
+        raise HTTPException(404, "Unknown provider profile") from None
+    try:
+        api_key = get_api_key(id)
+        # app.state.http_transport lets tests inject httpx.MockTransport.
+        transport = getattr(request.app.state, "http_transport", None)
+        with httpx.Client(transport=transport) as client:
+            models = make_provider(profile, api_key, client).list_models()
+    except (ProviderError, SecretStoreError) as exc:
+        return TestResult(ok=False, error=str(exc))
+    return TestResult(ok=True, models=models)
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t4/backend/tests/test_providers.py head-t4/backend/tests/test_providers.py
--- base-t4/backend/tests/test_providers.py	1969-12-31 19:00:00
+++ head-t4/backend/tests/test_providers.py	2026-11-22 20:13:20
@@ -0,0 +1,126 @@
+import httpx
+import pytest
+
+from roombuilder.ai.models import ModelInfo, ProviderProfile
+from roombuilder.ai.providers import ProviderError, make_provider
+
+
+def profile(type_: str, base_url: str = "http://host") -> ProviderProfile:
+    return ProviderProfile(id="p1", name="n", type=type_, base_url=base_url, has_api_key=True)
+
+
+def client_for(handler) -> httpx.Client:
+    return httpx.Client(transport=httpx.MockTransport(handler))
+
+
+def test_openai_compat_lists_models():
+    seen = {}
+
+    def handler(request: httpx.Request) -> httpx.Response:
+        seen["auth"] = request.headers.get("authorization")
+        seen["url"] = str(request.url)
+        return httpx.Response(200, json={"data": [{"id": "gpt-x"}]})
+
+    p = make_provider(profile("openai"), "sk-1", client_for(handler))
+    assert p.list_models() == [ModelInfo(id="gpt-x", vision=None)]
+    assert seen == {"auth": "Bearer sk-1", "url": "http://host/models"}
+
+
+def test_anthropic_headers_and_models():
+    seen = {}
+
+    def handler(request: httpx.Request) -> httpx.Response:
+        seen["key"] = request.headers.get("x-api-key")
+        seen["ver"] = request.headers.get("anthropic-version")
+        seen["url"] = str(request.url)
+        return httpx.Response(200, json={"data": [{"id": "claude-x"}]})
+
+    p = make_provider(profile("anthropic"), "k", client_for(handler))
+    assert p.list_models() == [ModelInfo(id="claude-x", vision=True)]
+    assert seen == {"key": "k", "ver": "2023-06-01", "url": "http://host/v1/models"}
+
+
+def ollama_handler(show_bodies: dict):
+    def handler(request: httpx.Request) -> httpx.Response:
+        if request.url.path == "/api/tags":
+            return httpx.Response(200, json={"models": [{"name": n} for n in show_bodies]})
+        import json
+
+        name = json.loads(request.content)["model"]
+        return httpx.Response(200, json=show_bodies[name])
+
+    return handler
+
+
+def test_ollama_tags_and_vision():
+    h = ollama_handler(
+        {"llava": {"capabilities": ["completion", "vision"]}, "llama3": {"capabilities": ["completion"]}}
+    )
+    models = make_provider(profile("ollama"), None, client_for(h)).list_models()
+    assert models == [ModelInfo(id="llava", vision=True), ModelInfo(id="llama3", vision=False)]
+
+
+def test_ollama_show_without_capabilities_is_unknown():
+    h = ollama_handler({"old": {"details": {}}})
+    models = make_provider(profile("ollama"), None, client_for(h)).list_models()
+    assert models == [ModelInfo(id="old", vision=None)]
+
+
+def error_of(handler) -> str:
+    with pytest.raises(ProviderError) as exc:
+        make_provider(profile("openai", "http://host"), "secret-key", client_for(handler)).list_models()
+    return str(exc.value)
+
+
+def test_connect_error_readable():
+    def handler(request):
+        raise httpx.ConnectError("boom")
+
+    assert error_of(handler) == "Can't reach http://host. Is the server running and reachable on your network?"
+
+
+def test_timeout_readable():
+    def handler(request):
+        raise httpx.ReadTimeout("slow")
+
+    assert error_of(handler) == "http://host didn't respond within 10 s."
+
+
+def test_401_readable():
+    msg = error_of(lambda request: httpx.Response(401, text="nope"))
+    assert msg == "The server rejected the API key (HTTP 401)."
+    assert "secret-key" not in msg
+
+
+def test_other_http_error_truncates_body():
+    assert error_of(lambda request: httpx.Response(500, text="x" * 300)) == "HTTP 500: " + "x" * 200
+
+
+def test_unexpected_shape_readable():
+    assert error_of(lambda request: httpx.Response(200, json={"nope": 1})) == "Unexpected response from server."
+    assert error_of(lambda request: httpx.Response(200, text="not json")) == "Unexpected response from server."
+
+
+def test_endpoint_returns_200_with_error(client):
+    def handler(request):
+        raise httpx.ConnectError("boom")
+
+    client.app.state.http_transport = httpx.MockTransport(handler)
+    created = client.post(
+        "/api/providers", json={"name": "a", "type": "openai", "api_key": "sk-secret"}
+    ).json()["profile"]
+    r = client.post(f"/api/providers/{created['id']}/test")
+    assert r.status_code == 200
+    body = r.json()
+    assert body["ok"] is False and body["error"]
+    assert "sk-secret" not in r.text
+
+
+def test_endpoint_success_and_unknown_id(client):
+    client.app.state.http_transport = httpx.MockTransport(
+        lambda request: httpx.Response(200, json={"data": [{"id": "m"}]})
+    )
+    created = client.post("/api/providers", json={"name": "a", "type": "openai"}).json()["profile"]
+    r = client.post(f"/api/providers/{created['id']}/test")
+    assert r.json() == {"ok": True, "models": [{"id": "m", "vision": None}], "error": None}
+    assert client.post("/api/providers/nope/test").status_code == 404
