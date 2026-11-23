# Task 4 report
Implemented: adapters (openai_compat, anthropic, ollama) on a shared HttpProvider.request helper (single HTTP/transport error -> ProviderError mapping, messages verbatim per brief); make_provider; ModelInfo/TestResult added to ai/models.py; POST /api/providers/{id}/test (404 for unknown id, else always 200). Transport injected via app.state.http_transport (getattr, default None).
Files: backend/roombuilder/ai/providers/{__init__,base,openai_compat,anthropic,ollama}.py; ai/models.py; api/providers.py; tests/test_providers.py (11 tests).
RED: `cd backend && ../venv/bin/python -m pytest tests/test_providers.py` -> ImportError: cannot import name 'ModelInfo' (collection error).
GREEN: 11 passed; full suite 23 passed.
Decisions: SecretStoreError from keyring is surfaced as TestResult.error (readable, no key text) rather than treated as no key. TestResult has `__test__ = False` to avoid pytest collection warning. Trailing slash on base_url stripped. Key only goes in request headers; never in errors/results (asserted in tests).
Concerns: brief said 8 tests expected; I added 3 (other-HTTP-error truncation, unexpected shape, endpoint success/404). Ollama /api/show failure for any model fails the whole test (N+1 calls, sequential).
