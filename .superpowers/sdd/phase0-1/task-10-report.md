# Task 10 report: Frontend room types, units, store, project list

## Implemented
- `frontend/src/api/types.ts`: room types mirroring backend room.py, plus ProjectSummary, ValidateResult, DerivedResult.
- `frontend/src/room/units.ts` (parseLength/formatLength/LengthParseError), `geometry.ts` (wallLength, wallSegment, rectangleRoom, snapPoint, heightAt port), `store.ts` (zustand).
- `frontend/src/projects/ProjectList.tsx` (replaces src/pages/ProjectList.tsx; App.tsx import updated).
- Tests: units.test.ts, geometry.test.ts (incl. every shared height_cases.json case), store.test.ts.

## TDD
- RED: units and geometry tests failed on missing modules (`pnpm vitest run src/room`: 2 failed files, no tests). Store tests were written together with store.ts (no separate RED; addressed in fix round 1).
- GREEN: full suite 36 passed, `pnpm build` clean.

## Controller ruling applied (sketch vs exact)
project.room is the SKETCH (saved/autosaved). `exact` = latest reconcile result, display only, never saved or fed back. Order per edit (debounce 150 ms, sequence guard): validate(sketch) -> adopt normalized sketch -> reconcile(sketch) -> validate(exact)+derived(exact).

## Decisions
- parseLength rejects <=0/empty/garbage; explicit unit overrides current unit. formatLength rounds to 1/8", fraction glyphs, carries to next foot.
- heightAt exact port (0<=t<=L, d>=-1, beam edge inclusive, bad walls skipped).
- Autosave 500 ms; 409 on load/save sets blockedReason; never autosave a project that failed to load.

## Concerns
ProjectList untested (not required).

---
# Fix round 1

## Changes (frontend/src/room/store.ts, store.test.ts, geometry.ts, geometry.test.ts)
1. Mocks now derive results from their input (exact = ceiling+1, gap_mm = ceiling, issue message embeds ceiling). Stale-response tests run for a slow VALIDATE and a slow RECONCILE with a newer edit landing in flight.
2. New state `saveError` (non-409 save failure; cleared by next successful save) and `computeError` (failed compute; previous exact/issues kept; cleared on next success). Both tested.
3. `reset()`/`load(other)` fire the pending autosave first (the PUT captures the current room); `flush()` exposed for unmount. Save rewritten as one serialized in-flight loop (`save()` during a PUT sets a re-run flag; the loop stops if the project id changed). Tests: edit <500 ms before load(other) is PUT to the old id; flush(); load() alone does not PUT.
4. Adopting a normalized sketch calls scheduleSave().
5. `Selection.kind` is the literal union wall|corner|door|window|slope|beam|diagonal; adopting normalization clears `selected`.
6. snapPoint projects the cursor onto the snapped ray (both axis and 45 deg branches, grid-rounded relative to prev). New test: (1000,0)->(2000,400) = (2000,0). Original cases still pass.
7. New tests: serialized saves, debounce coalescing (3 edits -> 4 backend calls), orientation test asserts reconcile received the normalized room and the normalized sketch is saved.
Test hygiene: afterEach calls reset() (which may flush) before mocks are reset.

## RED for #1 (all `seq !== computeSeq` guards temporarily replaced by `false`)
```
 FAIL  store.test.ts > room store > a slow older /api/rooms/validate response does not overwrite a newer edit
 FAIL  store.test.ts > room store > a slow older /api/rooms/reconcile response does not overwrite a newer edit
AssertionError: expected 2601 to be 2701 // Object.is equality
 Tests  2 failed | 11 passed (13)
```
Guard restored afterwards.

## GREEN
`pnpm vitest run src/room`: 40 passed. Full `pnpm vitest run`: 5 files, 45 passed. `pnpm build`: clean.
