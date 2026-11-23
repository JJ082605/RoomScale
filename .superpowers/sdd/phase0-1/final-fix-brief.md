# Final-review fix wave (Phases 0–1) — one dispatch, all items

Project: /Users/pigeon/Project Heather (quote paths). NO GIT. Read /Users/pigeon/Project Heather/.superpowers/sdd/phase0-1/global.md for conventions and rulings (sketch is source of truth; int mm; CCW; keys only in keyring).

## Important (must fix, each with a test)
1. Project id vs filename mismatch → wrong file opened/deleted/overwritten.
   - backend/roombuilder/storage/projects.py: list_projects must report `path.stem` as the id (not p.id); load_project must treat the filename stem as authoritative — if the JSON's internal id differs, overwrite it with the stem in the returned Project (don't reject; a hand-copied file should become its own project). Non-hex stems (e.g. "<id> copy") are listed with an error like "File name isn't a valid project id — rename it to a new 32-character id" and are not openable (the API's id regex already 404s them), so they can't alias the original.
   - Tests: a copy "<id> copy.json" doesn't produce a duplicate id in the list; a hex-named file whose internal id differs loads with id == stem; PUT/DELETE on it affect only that file.
2. Beams double-counted in 3D (frontend/src/room/buildRoomMesh.ts): build wall tops and the ceiling with a SLOPES-ONLY height function (add `heightAtSlopesOnly(room,x,y)` or an option on heightAt in geometry.ts — keep the default heightAt (with beams) unchanged and fixture-tested); place each beam box under the slope-aware ceiling (top = slopes-only height at the beam's midpoint, or clamp so it never pokes through). Tests: a beam at x=2000 across a rectangle does not change any wall-top vertex height; ceiling vertices equal slopes-only height; beam top ≤ slopes-only ceiling at its midpoint.
3. Ollama api_key ignored: backend/roombuilder/ai/providers/ollama.py sends `Authorization: Bearer <key>` when a key is set (both /api/tags and /api/show). Test with MockTransport.

## Minor (fix now; cheap)
4. httpx.InvalidURL (and other httpx.HTTPError not already mapped) in HttpProvider.request → ProviderError("The base URL isn't valid: {base_url}") so /test returns 200 with error. Test with base_url "http://[::1".
5. API key echoed in 422: the ProfileCreate model validator's failure includes `input` (with api_key) in FastAPI's 422. Move the openai_compatible base_url check into the route (raise HTTPException(422, detail="Base URL is required for OpenAI-compatible providers.")) or otherwise ensure no 422 body contains the key. Test: POST openai_compatible without base_url with api_key "sk-secret" → 422 and "sk-secret" not in response text.
6. frontend/src/room/roomEdit.ts addDiagonal: ids must be unique across ALL room element ids (walls, doors, windows, slopes, beams, diagonals) — reuse the existing freshId/allIds helper. Test: door d1 exists → new diagonal id ≠ d1.
7. Panels crash when a wall is in the sketch but not in exact: WallPanel.tsx / OpeningsPanel.tsx (and any other panel calling wallLength(exact, id)) fall back to the sketch when the wall isn't in exact. Test: render with exact lacking the selected wall → no throw.
8. Length cap: parseLength rejects values > 100 000 mm (100 m) with a clear message. Test.
9. Backend Host check: add Starlette TrustedHostMiddleware(allowed_hosts=["127.0.0.1", "localhost", "testserver"]) in create_app (testserver keeps TestClient working). Test: request with Host "evil.example" → 400.
10. Flush on tab close: in the store/ProjectPage, on `pagehide` (and `visibilitychange` → hidden) send any pending save via `fetch(url, {method:'PUT', keepalive:true, ...})`; keep the normal save path otherwise. Test that a pagehide with a pending edit triggers a keepalive PUT (mock fetch/api).

## Verify
Run: `cd backend && ../venv/bin/python -m pytest -q`; `cd frontend && pnpm vitest run && pnpm build`; `pnpm exec playwright test`. Report exact counts.

## Report
Write to /Users/pigeon/Project Heather/.superpowers/sdd/phase0-1/final-fix-report.md: per item what changed (files), tests added, commands + outputs, anything skipped and why.
