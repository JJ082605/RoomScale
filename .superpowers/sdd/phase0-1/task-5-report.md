# Task 5 report: Settings page UI
Status: DONE
## Implemented
- frontend/src/api/types.ts: types mirroring backend (ProviderType, ProviderProfile, ModelInfo, TestResult, ProfileResult, DEFAULT_BASE_URLS, Units).
- frontend/src/settings/ProviderForm.tsx: type selector prefilling base_url, "Base URL is required" / name validation, password key field hidden for ollama unless "Uses a key" checked, inline server errors; edit sends api_key only when typed ("" when key unused).
- frontend/src/settings/SettingsPage.tsx: cm/in toggle (PUT), provider list (name/type/base_url/"key saved"), Edit, Delete w/ confirm, Test (models with eye on vision, or error), inline warning after save. Old src/pages/SettingsPage.tsx removed; App.tsx import updated. Small CSS added to App.css.
- Tests: frontend/src/settings/ProviderForm.test.tsx (3). Dev deps added: @testing-library/react, /dom, /user-event.
## TDD
RED: first run failed (ProviderForm module not found); after implementing, a run showed 2 failures because RTL cleanup wasn't registered (vitest no globals) - added afterEach(cleanup). GREEN: 3/3 settings; full vitest 5/5; pnpm build and oxlint clean; no warnings.
## Manual check (temp ROOMBUILDER_DATA_DIR)
dev.py started; POST ollama profile OK; /test returned ok:true with model qwen3.5:4b (vision true) - a real local Ollama exists; /api/settings returned cm. Ports 8000/5173 free after stopping. No browser used, so UI behavior is untested visually.
## Concerns
- SettingsPage itself has no automated tests (not required by brief).
- Type is locked when editing (backend update doesn't accept type).
