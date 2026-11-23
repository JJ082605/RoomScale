### Task 5: Settings page UI

**Files:**
- Create: `frontend/src/settings/SettingsPage.tsx`, `frontend/src/settings/ProviderForm.tsx`, `frontend/src/api/types.ts` (provider types)
- Test: `frontend/src/settings/ProviderForm.test.tsx`

**Interfaces:**
- Consumes: the `/api/settings` and `/api/providers*` endpoints (Tasks 1, 3 and 4).
- Produces:
  - TS types `ProviderType`, `ProviderProfile`, `ModelInfo`, `TestResult` that mirror the backend exactly.
  - SettingsPage sections:
    - **Units:** a cm/in toggle that PUTs to `/api/settings`.
    - **AI providers:** a list of profiles showing name, type, base_url and a "key saved" badge, with Edit, Delete (with confirm) and **Test** buttons. Test shows either the model list with 👁 marked on vision models, or the error text.
  - ProviderForm:
    - **Type selector:** pre-fills `base_url` from `DEFAULT_BASE_URLS` (mirrored in TS).
    - **API key field:** a password input. It's hidden for `ollama` but can be shown via an "uses a key" checkbox.
    - **Saving:** a server warning is shown inline.
- [ ] **Step 1: Write failing tests** with Vitest + jsdom + @testing-library/react (add it as a dev dependency):
  - `prefills base url when type changes`: select `openrouter`, expect the input value `https://openrouter.ai/api/v1`.
  - `requires base url for openai_compatible`: submitting an empty value shows "Base URL is required".
  - `hides key field for ollama by default`.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd frontend && pnpm vitest run src/settings`. Expected: FAIL.
- [ ] **Step 3: Implement** both components.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 3 passed.
- [ ] **Step 5: Manual check.** With `scripts/dev.py` running, add an Ollama profile at `http://localhost:11434` and press Test. Expected: either models listed or the readable "Can't reach…" error, with no blank screen and no console errors.

---

## Phase 1 — Room drawer

