### Task 3: Provider profiles and keyring secrets

**Files:**
- Create: `backend/roombuilder/ai/{__init__,models,secrets,profiles}.py`, `backend/roombuilder/api/providers.py`
- Test: `backend/tests/test_profiles.py`, plus an in-memory keyring fixture in `backend/tests/conftest.py`

**Interfaces:**
- Produces:
  - `ProviderType = Literal["ollama","openai","anthropic","google","openrouter","openai_compatible"]`.
  - `DEFAULT_BASE_URLS: dict[ProviderType, str | None]`:

    | Type | Default base URL |
    |---|---|
    | ollama | `http://localhost:11434` |
    | openai | `https://api.openai.com/v1` |
    | anthropic | `https://api.anthropic.com` |
    | google | `https://generativelanguage.googleapis.com/v1beta/openai` |
    | openrouter | `https://openrouter.ai/api/v1` |
    | openai_compatible | `None` (the user must supply one) |

  - `ProviderProfile(BaseModel)`: `id: str` (uuid4 hex), `name: str` (1–60 chars), `type: ProviderType`, `base_url: str`, `has_api_key: bool` (computed from the keyring on read).
  - `secrets.set_api_key(profile_id: str, key: str) -> None`, `get_api_key(profile_id) -> str | None`, `delete_api_key(profile_id) -> None`. A keyring failure raises `SecretStoreError(str)`.
  - `ProfileStore(conn)` with `list() -> list[ProviderProfile]`, `get(id) -> ProviderProfile` (raises `KeyError`), `create(name, type, base_url: str | None, api_key: str | None) -> tuple[ProviderProfile, str | None]` (the second element is a warning), `update(id, name?, base_url?, api_key?) -> tuple[ProviderProfile, str | None]`, and `delete(id)`, which also deletes the key.
  - Endpoints:
    - `GET /api/providers`.
    - `POST /api/providers` with body `{name, type, base_url?, api_key?}` → `{profile, warning}`.
    - `PUT /api/providers/{id}`.
    - `DELETE /api/providers/{id}` → 204.
    - An unknown id returns 404. `openai_compatible` without a `base_url` returns 422.
    - API keys never appear in any response.

- [ ] **Step 1: Write failing tests:**
  - `test_create_uses_default_base_url`: an ollama profile gets base_url `http://localhost:11434`.
  - `test_openai_compatible_requires_base_url` → 422.
  - `test_api_key_stored_in_keyring_not_db`: after creating with `api_key="sk-test"`, the response has `has_api_key is True`; `"sk-test"` is not in the response text; and `"sk-test"` is not in `catalog.db`'s bytes.
  - `test_delete_removes_key`.
  - `test_unknown_id_404`.
  - `test_keyring_failure_saves_profile_with_warning` (**Review Focus 5**): monkeypatch the keyring to raise. POST with a key → 200, `has_api_key is False`, and `warning` contains `"keyring"`.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd backend && ../venv/bin/python -m pytest tests/test_profiles.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** the modules above. The conftest provides an autouse in-memory `keyring.backend.KeyringBackend` subclass so tests never touch the real OS keychain.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 6 passed.

