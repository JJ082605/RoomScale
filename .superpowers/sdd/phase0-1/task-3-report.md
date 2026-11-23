# Task 3 report
Implemented: ai/{models,secrets,profiles}.py, api/providers.py, router mounted in main.py, in-memory autouse keyring in conftest, tests/test_profiles.py (7 tests: 6 from brief + update test).
RED: `../venv/bin/python -m pytest tests/test_profiles.py` -> 6 failed, 1 passed (404 test trivially). GREEN: 7 passed; full suite 12 passed, no warnings.
Design: provider_profiles table created idempotently in ProfileStore.__init__. get_conn imported from api/settings (no refactor). Keyring errors -> SecretStoreError("keyring unavailable (<ExcType>)") (type only, never key text). Keyring failure on create/update -> profile saved, warning contains "keyring", has_api_key False. Update: api_key None = unchanged, "" = remove key. Type not editable. 422 for openai_compatible w/o base_url via pydantic validator on create.
Self-review: keys not in responses/DB/exceptions; tests use fake keyring only.
Concerns: update with base_url "" or name "" falls back to current value (no clearing); openai_compatible update can't blank base_url. Minor.
