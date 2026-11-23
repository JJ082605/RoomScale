### Task 4: Provider adapters and test connection

**Files:**
- Create: `backend/roombuilder/ai/providers/{__init__,base,openai_compat,anthropic,ollama}.py`
- Modify: `backend/roombuilder/api/providers.py` (add the test endpoint)
- Test: `backend/tests/test_providers.py`

**Interfaces:**
- Consumes: `ProviderProfile`, `secrets.get_api_key` (Task 3).
- Produces:
  - `ModelInfo(BaseModel)`: `id: str`, `vision: bool | None` (None means unknown).
  - `TestResult(BaseModel)`: `ok: bool`, `models: list[ModelInfo] = []`, `error: str | None = None`.
  - `class Provider(Protocol)`: `def list_models(self) -> list[ModelInfo]`. Raises `ProviderError(message: str)` on any failure.
  - `make_provider(profile: ProviderProfile, api_key: str | None, client: httpx.Client | None = None) -> Provider`.
  - `POST /api/providers/{id}/test -> TestResult`. It always returns HTTP 200 for a known id. Failures go in `error`.
- Behavior per adapter (use a 10 s timeout):
  - **OpenAI-compatible** (`openai`, `google`, `openrouter`, `openai_compatible`): `GET {base_url}/models` with `Authorization: Bearer <key>` when a key exists → `data[].id`, with `vision=None`.
  - **Anthropic:** `GET {base_url}/v1/models` with headers `x-api-key` and `anthropic-version: 2023-06-01` → `data[].id`, with `vision=True`.
  - **Ollama:** `GET {base_url}/api/tags` → `models[].name`. For each model, `POST {base_url}/api/show {"model": name}`: `vision = "vision" in capabilities` if the `capabilities` key exists, otherwise `None`.
  - Error messages:

    | Failure | Message |
    |---|---|
    | Connection error | `Can't reach {base_url}. Is the server running and reachable on your network?` |
    | Timeout | `{base_url} didn't respond within 10 s.` |
    | 401 or 403 | `The server rejected the API key (HTTP {code}).` |
    | Other non-2xx | `HTTP {code}: {first 200 chars of body}` |
    | Unexpected JSON shape | `Unexpected response from server.` |

- [ ] **Step 1: Write failing tests** using `httpx.MockTransport`:
  - `test_openai_compat_lists_models`: `{"data":[{"id":"gpt-x"}]}` → `[ModelInfo(id="gpt-x", vision=None)]`, and the bearer header is sent.
  - `test_anthropic_headers_and_models`.
  - `test_ollama_tags_and_vision`: tags `[llava, llama3]`, with show returning `capabilities` `["completion","vision"]` and `["completion"]` respectively → vision `True` and `False`.
  - `test_ollama_show_without_capabilities_is_unknown` → `None`.
  - **Review Focus 3:** `test_connect_error_readable`, `test_timeout_readable`, `test_401_readable`, and `test_endpoint_returns_200_with_error` (the API endpoint with a failing transport → status 200, `ok` False, `error` non-empty).
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_providers.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** the adapters and the endpoint. The endpoint builds the provider through `make_provider` and catches `ProviderError` into `TestResult`. Allow injecting the transport into the app (e.g. `app.state.http_transport`) for testing.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 8 passed.

