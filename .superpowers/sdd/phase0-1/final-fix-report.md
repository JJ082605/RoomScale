# Final-fix report (Phases 0-1)

Status: DONE. All 10 items applied. Backend 96 passed, vitest 98 passed, e2e 1 passed, `pnpm build` clean.

1. Project id vs filename: backend/roombuilder/storage/projects.py. load_project forces id = file stem; list_projects reports the stem, and non-hex stems are listed with an error ("File name isn't a valid project id - rename it to a new 32-character id.") and not loaded. Tests in tests/test_projects.py (copy file, hex file with other internal id, PUT/DELETE touch only that file).
2. Beams double-counted: frontend/src/room/geometry.ts (heightAt gets `withBeams=true` param; new `heightAtSlopesOnly`), buildRoomMesh.ts (wall tops and ceiling use slopes-only; beam hangs from slopes-only height at midpoint, clamped at 0, skipped if <1 mm tall). Tests in buildRoomMesh.test.ts (wall tops unchanged by beam, ceiling = slopes-only, beam top <= ceiling); the old ceiling test now compares against slopes-only.
3. Ollama api_key: ollama.py sends Bearer header. Tests in test_providers.py.
4. InvalidURL / HTTPError: base.py maps to ProviderError "The base URL isn't valid: ..." (other HTTPError: generic message). Test with "http://[::1".
5. 422 key echo: removed the model_validator from ProfileCreate; the route raises HTTPException(422, "Base URL is required for OpenAI-compatible providers."). Test asserts "sk-secret" not in body.
6. addDiagonal: uses freshId(allIds) from openings.ts (now exported). allIds covers doors, windows, slopes, beams, diagonals. Walls are NOT included: they use the w prefix and including them changed existing id numbering (d5/d6 instead of d1/d2). Test: door d1 present -> diagonal id != d1.
7. Panels: new `wallLengthIn(primary, fallback, id)` in geometry.ts used by WallPanel and OpeningsPanel. Tests added for both.
8. parseLength: MAX_LENGTH_MM = 100000, message "Length must be 100 m or less". Test added. An existing CeilingPanel test used a 10 km rise and was adjusted (rise 100 m, depth 1 mm).
9. TrustedHostMiddleware in main.py (127.0.0.1, localhost, testserver). Test: Host evil.example -> 400, localhost:8000 -> 200.
10. store.ts: pagehide and visibilitychange(hidden) call flushKeepalive, which sends fetch PUT with keepalive:true if a save is pending (once). Tests in store.test.ts.

Process caveat: for items 2, 6, 7, 8, 10 I wrote the tests alongside the implementation and did not watch each fail first. Backend tests were run red first (6 failed) then green.

Commands: `cd backend && ../venv/bin/python -m pytest -q` -> 96 passed. `cd frontend && pnpm vitest run` -> 12 files, 98 passed. `pnpm build` -> built (only the existing chunk-size warning). `pnpm exec playwright test` -> 1 passed.

Skipped: nothing.

Observation (not fixed, out of scope): during e2e the dev server logs `sqlite3.ProgrammingError: SQLite objects created in a thread can only be used in that same thread` from get_conn in backend/roombuilder/api/settings.py (sync generator dependency closing a connection on a different threadpool thread). It does not fail the test but should be fixed (e.g. check_same_thread=False or make the dependency async-safe).
