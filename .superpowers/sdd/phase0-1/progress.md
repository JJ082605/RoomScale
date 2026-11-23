# SDD ledger — plan: docs/superpowers/plans/2026-11-22-phase0-1-skeleton-room-drawer.md

Spec: docs/superpowers/specs/2026-11-22-room-builder-design.md
Workspace: .superpowers/sdd/phase0-1/  (helpers: bin/snap LABEL, bin/pkg BASE HEAD OUT)

Ruling: No git anywhere (user rule "never commit or push", no git init). Diffs come from rsync snapshots (base-tN before task N, head-tN after) diffed by bin/pkg; implementers are told not to commit. — Why: standing user rule outranks the skill's commit steps. — Cost if wrong: none to the code; review packages exclude lockfiles and node_modules/venv.

## Pre-flight scan

| Pair / Task | Produces vs consumes | Finding |
|---|---|---|
| T1 ↔ T3 | T1 `db.connect` "creates settings and provider_profiles tables"; T3 owns ProviderProfile fields | Conflict: T1 can't know the profile columns. Ruling below. |
| T3 ↔ T4 | File map puts ModelInfo/TestResult in ai/models.py; T4 Produces defines them | T4 adds ModelInfo/TestResult to ai/models.py. Consistent once ruled. |
| T1 ↔ T2 | T2 dev.py runs `uvicorn ... create_app --factory`; T1 `create_app(data_dir=None)` | OK (zero-arg works). |
| T2 ↔ T5/T10/T11 | T2 placeholders for SettingsPage/ProjectList/ProjectPage; later tasks replace | OK. |
| T5 | needs @testing-library/react + jsdom env | T5 adds the dev dependency and sets the vitest environment (per-file or config). OK. |
| T6 ↔ T10 | backend default rectangle ids w1..w4 and coordinates = TS `rectangleRoom` | OK, same values in both. |
| T6 ↔ T7 | Room models → normalize/validate | OK. |
| T7 ↔ T8/T9 | T8/T9 assume a normalized room; the endpoints receive raw rooms | Gap. Ruling below. |
| T8 ↔ T10 | shared/fixtures/height_cases.json read by pytest + vitest at `../../../shared/...` from frontend/src/room | Path checks out. OK. |
| T9 ↔ T10 | Residual/ReconcileResult mirrored in TS; the store calls reconcile/validate/derived | Order unspecified. Ruling below. |
| T10 ↔ T11/T12 | store actions, units, geometry | OK. |
| T12 ↔ T6 | door default width 800 / window 1000 come from the UI; models have no width default | OK, consistent. |
| T13 ↔ T10 | heightAt in mm; mesh in meters, y-up | OK. |
| T14 ↔ T2 | webServer `python scripts/dev.py`; on the Mac `python` may not be the venv | Ruling below. |
| T1 self | 5 tests listed / "5 passed" | OK |
| T3 self | 6 / 6 | OK |
| T4 self | 8 / 8 | OK |
| T6 self | 7 / 7 | OK |
| T7 self | 7 / 7; normalize test wording "or mirrored equivalent" is loose | Ruling below. |
| T9 self | worked the traverse examples by hand: closure w4 → gap 32, delta -32; closure w2 → w2 length 3032 | OK |
| T13 self | 5 tests / 5 | OK |

Ruling: T1 creates only the `settings` table; T3 creates `provider_profiles` (idempotent CREATE IF NOT EXISTS in ProfileStore or db.connect extended in T3). — Why: T3 owns the schema. — Cost if wrong: trivial.
Ruling: `/api/rooms/derived` and `/api/rooms/reconcile` call `normalize_orientation` on input before computing. — Why: T8/T9 assume CCW; the API must not trust the client. — Cost if wrong: one extra pass per call.
Ruling: the frontend store order is reconcile first, then validate + derived on the reconciled room. — Why: reconcile moves geometry; validating the pre-reconcile room would show stale issues. — Cost if wrong: an extra round trip.
Ruling: the Playwright webServer command uses the venv interpreter (`../venv/bin/python ../scripts/dev.py` from frontend/) with `reuseExistingServer: false`. — Why: system `python` on macOS isn't the venv. — Cost if wrong: Windows users run e2e differently (README notes it).
Ruling: T7 normalize test must assert the door's physical x-range is [500,1400] and the physical hinge point stays at x=500 (hinge flag swaps start→end). — Why: removes "or mirrored equivalent" ambiguity. — Cost if wrong: none.

## Progress
Task 1: dispatched (implementer sonnet, base snapshot base-t1)
Ruling: Do not install `httpx2` (permission classifier denied it; package legitimacy unverified). Silence only the specific StarletteDeprecationWarning about httpx via pytest `filterwarnings` in backend/pyproject.toml. — Why: no unvetted deps; keeps output pristine. — Cost if wrong: revisit when Starlette drops httpx support in TestClient.
Task 1: minor (deferred): health route inline in create_app with bare dict return type
Task 1: minor (deferred): sqlite connect has no timeout/WAL pragma (fine for single-user)
Task 1: minor (deferred): no test for ROOMBUILDER_DATA_DIR env path or PUT response body
Task 1: fix round 1/5 dispatched for re-review (warning filter; head-t1..head-t1-fix1)
Task 2: dispatched (implementer sonnet, base snapshot base-t2)
Task 1: fix round 1/5 (1 addressed, 0 open; head-t1..head-t1-fix1)
Task 1: complete (snapshots base-t1..head-t1-fix1, review clean)
Task 2: implementer DONE; review dispatched (base-t2..head-t2)
Ruling: Task 3 implementer runs in parallel with Task 2's review (frontend vs backend, no shared files); any Task 2 fix round waits until Task 3's implementer finishes, and Task 3's review package is filtered to backend/. — Why: saves wall-clock without implementer overlap. — Cost if wrong: a T2 fix could show up in T3's diff; mitigated by the filter.
Task 3: dispatched (implementer sonnet, base snapshot base-t3)
Task 2: review → Needs fixes (3 Important: dev.py spawn leak, exit code always 0, cleanup not signal-safe)
Ruling: Task 2 fix round 1 also includes the Windows process-tree kill (taskkill /T) and removal of leftover Vite template files, both reported as Minor. — Why: the user runs on a Windows PC, an orphaned vite would hold ports, and both are cheap. — Cost if wrong: slightly larger fix diff.
Task 2: minor (deferred): client.ts non-JSON 2xx body throws SyntaxError not ApiError
Task 2: minor (deferred): client tests cover only 2 cases (no put/post/del/204/array detail)
Task 2: minor (deferred): App.tsx `!cancelled && setOk()` expression statement; red-dot flash before first poll
Task 2: fix round 1 dispatched (resume implementer)
Task 3: implementer DONE (7 tests, suite 12); review dispatched (base-t3..head-t3)
Task 3: minor (deferred): key-delete failure on profile delete silently swallowed (orphan keyring entry possible)
Task 3: minor (deferred): _store_key warning text wrong when the failed op was key removal
Task 3: minor (deferred): no tests for update key semantics (None/"") or keyring failure on delete/list
Task 3: minor (deferred): conftest mid-file imports, keyring.errors not explicitly imported
Task 3: minor (deferred): ProfileStore runs CREATE TABLE per request
Task 3: complete (snapshots base-t3..head-t3, review clean; ai/__init__.py verified present)
Task 2: fix round 1 implementer DONE; re-review dispatched (head-t3..head-t2-fix1)
Task 4: dispatched (implementer sonnet, base snapshot base-t4)
Task 2: fix round 1/5 (5 addressed, 0 open; head-t3..head-t2-fix1)
Task 2: minor (deferred): microsecond signal race before SIG_IGN in finally / between Popen and append
Task 2: minor (deferred, FLAG FOR FINAL REVIEW): on Windows the backend (uvicorn --reload) is stopped with terminate() not _kill_tree, so the reload worker could be orphaned and hold :8000
Task 2: complete (snapshots base-t2..head-t2-fix1, review clean)
Task 4: implementer DONE (11 tests, suite 23); review dispatched (base-t4..head-t4)
Task 5: dispatched (implementer sonnet, base snapshot base-t5; parallel with T4 review)
Task 4: minor (deferred, FLAG FOR FINAL REVIEW): Ollama adapter ignores api_key even though the T5 UI lets an Ollama profile store one ("uses a key")
Task 4: minor (deferred): HttpProvider creates an unclosed httpx.Client when client=None (latent)
Task 4: minor (deferred): non-2xx body echo resp.text[:200] could reflect sensitive headers from odd servers (brief-mandated format)
Task 4: minor (deferred): no tests for SecretStoreError → 200 error, or Ollama /api/show non-2xx
Task 4: ⚠️ resolved — get_api_key wraps keyring errors as SecretStoreError (verified in Task 3 review, secrets.py)
Task 4: complete (snapshots base-t4..head-t4, review clean)
Task 5: implementer DONE (3 tests; suite 5; build clean; real local Ollama answered test)
Task 5: review dispatched (base-t5..head-t5)
Task 6: dispatched (implementer sonnet, base snapshot base-t6; parallel with T5 review)
Task 5: minor (deferred, FLAG FOR FINAL REVIEW): no way to remove a saved API key on non-ollama profiles (blank = keep)
Task 5: minor (deferred): submit path untested (PUT body key rules, ApiError display, warning display)
Task 5: minor (deferred): stale UI state (warning, old test results, top-level error, form open after delete)
Task 5: minor (deferred): PROVIDER_TYPES hand-kept duplicate of union; test error lacks role=alert
Task 5: complete (snapshots base-t5..head-t5, review clean)
Task 6: implementer DONE (9 tests; suite 32); review dispatched (base-t6..head-t6)
Task 7: dispatched (implementer opus — orientation remap is subtle; base snapshot base-t7; parallel with T6 review)
Task 6: review → Approved with 3 Important items
Ruling: T6 Important #2 (strict ints): keep Pydantic lax mode. 12.7 is already rejected; accepting 12.0/"12" is harmless and the frontend sends ints. Strict mode would break datetime parsing. — Why: no correctness loss. — Cost if wrong: a non-integer-looking value could sneak into a file; low.
Ruling: T6 Important #3 (concurrent PUT lost update): accepted for a single-user local app; no locking. — Why: spec is local-first, one user per machine. — Cost if wrong: two browser tabs editing one project could lose edits; revisit if multi-tab use appears.
Task 6: fix round 1 queued (Important #1: OSError mislabeled as invalid JSON); waits for T7 implementer to finish (no parallel implementers)
Task 6: minor (deferred): migration loop untested; validation error message gives count not field paths; no fsync; list includes non-hex stems
Task 7: implementer DONE (13 tests; suite 45); review dispatched (base-t7..head-t7)
Task 6: fix round 1 dispatched (resume implementer)
Task 6: fix round 1 implementer DONE; re-review dispatched (head-t7..head-t6-fix1)
Task 8: dispatched (implementer sonnet, base snapshot base-t8)
Task 6: fix round 1/5 (1 addressed, 0 open; head-t7..head-t6-fix1)
Task 6: complete (snapshots base-t6..head-t6-fix1, review clean)
Task 7: review → Needs fixes (Important: Wall.thickness stays on the object, not the physical segment, after CW normalization)
Task 7: minor (deferred): zero-area/collinear polygon reported as self_intersection "walls cross"
Task 7: minor (deferred, FLAG FOR FINAL REVIEW): duplicate wall ids not detected (wall_length uses the first match; remap collapses)
Task 7: minor (deferred): opening width <= 0 not flagged; beam check centerline only; long lines / untyped helper
Task 7: fix round 1 queued; waits for T8 implementer
Task 8: implementer DONE (16 tests; suite 62); review dispatched (base-t8..head-t8)
Task 8 note for T10 TS port: a slope point with d<0 clamps to d=0 (knee height); a beam edge at exactly width/2 counts as inside
Task 7: fix round 1 dispatched (resume implementer)
Task 7: fix round 1 implementer DONE; re-review dispatched (head-t8..head-t7-fix1)
Task 9: dispatched (implementer opus, base snapshot base-t9)
Task 7: fix round 1/5 (1 addressed, 0 open; head-t8..head-t7-fix1)
Task 7: complete (snapshots base-t7..head-t7-fix1, review clean)
Task 8: review → Needs fixes (Important: d<0 clamp lowers whole wings of L-rooms to knee height; /derived 500s on missing/degenerate wall refs that /validate only flags)
Ruling: a slope applies only where the point projects onto the wall's span (0 ≤ t ≤ L) AND d ≥ −1 mm; elsewhere it doesn't apply. Not an infinite plane. — Why: a slope is "attached to a wall" (spec §4); limiting it to the span prevents phantom low ceilings in other wings of non-convex rooms. — Cost if wrong: an attic whose roof plane really continues past the wall's ends needs a second slope on an adjacent wall; documented in the docstring and pinned in the fixture.
Ruling: include T8 Minor #3 (door-swing polygon always CCW regardless of hinge) and Minor #4 (clip door/window zones to the room polygon with Shapely) in fix round 1. — Why: project convention is CCW, and the later solver consumes these zones; both are cheap. — Cost if wrong: slightly larger fix.
Task 8: minor (deferred): Zone.kind could be Literal; tests lack slope on non-w0/diagonal wall and diagonal beam; endpoint test checks y only
Task 8: fix round 1 queued; waits for T9 implementer (both touch api/rooms.py)
Task 9: implementer DONE (9 tests; suite 72); review dispatched (base-t9..head-t9)
Task 8: fix round 1 dispatched (resume implementer)
Task 8: fix round 1 implementer DONE (23 tests; suite 79); re-review dispatched (head-t9..head-t8-fix1)
Task 10: dispatched (implementer sonnet, base snapshot base-t10)
Task 8: fix round 1/5 (4 addressed, 0 open; head-t9..head-t8-fix1)
Task 8: minor (deferred): post-clip int rounding has no validity check (thin slivers); invalid rooms return unclipped zones
Task 8: complete (snapshots base-t8..head-t8-fix1, review clean)
Task 9: review → Needs fixes (Important, plan-mandated: feeding reconcile output back each edit makes gap/absorb history-dependent; idempotence claims untested/false with measurements)
Ruling: Sketch is the source of truth. project.room = the room as drawn plus its measurements (saved). The reconciled room (`exact`) is display-only, recomputed from the sketch on every change, and never saved or fed back. Normalization (CW→CCW) is the one transform adopted back into the sketch. Later phases (photo capture, AI) call reconcile(room) to get exact geometry. — Why: reconcile becomes a pure function of user input, so the gap and absorb choice are stable and there's no rounding creep. — Cost if wrong: two rooms in the frontend store; downstream consumers must remember to reconcile. Sent to the T10 implementer mid-task.
Ruling: T9 fix round adds validate issues `unknown_closure_wall`, `diagonal_corner_missing`, `measurement_wall_missing` (T9 Minor #3), plus purity/determinism tests and a docstring for the sketch contract. Does NOT change the ReconcileResult shape (no converged flag; log non-convergence instead). — Why: a stale closure id silently changes which wall absorbs the gap, which is user-visible; keeping the shape avoids churning the TS mirror. — Cost if wrong: non-convergence only appears in logs.
Task 9: minor (deferred): least_squares non-convergence not surfaced in API (log only); zero-length edge cases untested; impossible inputs can flatten to zero-area under LS
Task 9: fix round 1 queued; waits for T10 implementer
Task 10: implementer DONE (36 tests; build clean; report transcribed by controller); review dispatched (base-t10..head-t10)
Task 9: fix round 1 dispatched (resume implementer)
Task 9: fix round 1 implementer DONE (suite 89); re-review dispatched (head-t10..head-t9-fix1)
Task 9: fix round 1/5 (4 addressed, 0 open; head-t10..head-t9-fix1)
Task 9: complete (snapshots base-t9..head-t9-fix1, review clean)
Task 10: review → Needs fixes (Important: race test can't detect a missing guard; save/compute errors swallowed; reset/load drops a pending autosave)
Ruling: T10 fix round 1 also includes Minor #4 (scheduleSave after adopting normalization), #6 (Selection.kind literal union, clear selection on adoption), #7 (snap projects onto the ray) and #8 (missing store tests). — Why: T11–13 build on the store and snap; all cheap; #4 and #6 prevent wrong-wall edits and an unsaved orientation fix. — Cost if wrong: larger fix diff.
Task 10: minor (deferred): JSON.stringify equality for normalization detection; ProjectList untested; formatLength NaN/-0.0 edge; parseLength no upper bound; reset during in-flight PUT may allow 2 concurrent PUTs
Task 10: fix round 1 dispatched (resume implementer)
Task 10: fix round 1 implementer DONE (45 tests; build clean); re-review dispatched (head-t9-fix1..head-t10-fix1)
Task 10: fix round 1/5 (7 addressed, 0 open; head-t9-fix1..head-t10-fix1)
Task 10: minor (deferred): reset during in-flight PUT + quick reload of same id could overlap PUTs; edit queued during a failed PUT waits for next edit; microtask window in save loop
Task 10: complete (snapshots base-t10..head-t10-fix1, review clean)
Task 11: dispatched (implementer sonnet, base snapshot base-t11)
Task 11: implementer DONE_WITH_CONCERNS (60 tests; build clean; no browser check); review dispatched (base-t11..head-t11)
Ruling (plan defect, found by controller): reconcile's gap is nonzero only when the closure wall itself is measured, and it stays nonzero after the user picks an absorbing wall (that wall's tape length still disagrees with the drawing). So (a) T14's e2e step "type 410 on wall 1 → banner 10.0 cm" is wrong: with only w1 measured the gap is 0. (b) "pick wall 3 → banner hidden" is wrong too. Changes: when the user has explicitly set closure_wall_id and the gap is ≥ 0.5 mm, ClosureBanner switches to an "absorbed" state: "Wall {n} absorbs the {gap} gap (tape {measured}, drawing {actual})." with a "Choose a different wall" button, replacing the "walls don't meet" copy. The T14 e2e becomes: rectangle 400×300 → type 400/300/400/303.2 on walls 1–4 → banner "3.2 cm" → pick wall 2 → banner shows "Wall 2 absorbs the 3.2 cm gap" → add a door on wall 1 → reload → wall 1 labeled 400.0 cm with the M badge, 1 door, closure state persisted, canvas visible. — Why: honest display (spec §4: never fudge silently) and consistency with the reconcile semantics. — Cost if wrong: banner copy differs from the plan; easy to change.
Task 11: review → Needs fixes (Important: blur commits phantom/re-rounded measurements; removeCorner drops openings on a surviving wall; insertCorner leaves openings past the split, and dblclick on a door splits its wall; Draw/Rectangle wipe measurements without confirm)
Ruling: T11 fix round 1 also includes the absorbed-state ClosureBanner (controller ruling above) and Minors: render the sketch during a drag, hitWall over the full wall band, refit + Fit button, DRY geometry helpers, Draw duplicate-click guard, diagonal tool rejects adjacent corners, keep existing thickness for new rooms. — Why: same component set; cheap; UX the user will notice immediately. — Cost if wrong: larger fix diff.
Task 11: minor (deferred): door gap line hard-coded color (dark mode); ProjectPage subscribes to the whole store; diagonal residuals only visible inside banner; wallFrame/moveCorner untested
Task 11: fix round 1 dispatched (resume implementer)
Ruling (user instruction): every dispatch carries a TIME BUDGET (~15 min implementer, ~10 min reviewer) and stops with partial results when it runs out; T12/T13 are split smaller if needed. Sent a budget to the running T11 fix implementer.
User instruction: hard ceiling of 1 hour per subagent (stop it and take partial results if it gets near that).
User instruction: controller chooses each budget per task size (under 1 h). Plan: T11 fix 15, re-reviews 5–10, T12 25, T13 35, T14 25, task reviews 15–20, final review 40 (minutes).
Ruling: on corner insert, a slope is copied onto both halves of the split wall (implementer's deviation from "move") — Why: a slope runs along its whole wall, and both halves keep the same slope plane. — Cost if wrong: the user deletes one copy.
Task 11: fix round 1 implementer DONE (75 tests; build clean); re-review dispatched (head-t11..head-t11-fix1, budget 10 min)
Task 11: fix round 1/5 (10 addressed, 0 open; head-t11..head-t11-fix1)
Task 11: minor (deferred): closure_wall_id alone doesn't trigger the removeCorner confirm; PlanScene JSX indentation; exported distToSegment unused; no UI tests for confirms / Fit / drag-follow / duplicate-click
Task 11: complete (snapshots base-t11..head-t11-fix1, review clean)
Task 12: dispatched (implementer sonnet, budget 25 min, base snapshot base-t12)
Task 12: implementer DONE_WITH_CONCERNS (78 tests; build clean); review dispatched (budget 15 min)
Ruling: T12 new-element defaults accepted (beam width 100 / drop 200, slope knee 1000 / angle 30). — Why: plausible, editable. — Cost if wrong: trivial.
Task 13: dispatched in parallel with T12 review (implementer opus, budget 35 min, base snapshot base-t13; touches only the 3D placeholder in ProjectPage)
Task 12: review → Needs fixes (Important: hinge label inverted; "Use this angle" swallows error; stale angle text can apply to another slope; negative offset/sill accepted)
Ruling: Door.hinge "start" is labelled "Right (seen from inside)" and "end" is "Left". — Why: CCW polygon puts the interior to the left of the wall direction, so a person inside facing the wall has the start corner on their right. — Cost if wrong: labels swapped; covered by a comment and a test.
Ruling: T12 fix round 1 also includes making slopes selectable in the plan (so they can be edited/deleted after creation), folding WallPanel onto LengthField (DRY), rejecting an opening wider than its wall on add, and resetting rise/depth on selection change. — Why: cheap; prevents uneditable elements and duplicated logic. — Cost if wrong: larger fix.
Task 12: minor (deferred): wall length for validation uses exact while drag clamps to sketch; per-pointermove setRoom; ceiling height has no sanity bounds; sill+height not checked against ceiling
Task 12: fix round 1 queued; waits for T13 implementer
Task 13: implementer DONE_WITH_CONCERNS (83 tests; build clean; Room3D lazy chunk 940 kB); review dispatched (budget 20 min)
Task 12: fix round 1 dispatched (resume implementer, budget 15 min)
Task 12: fix round 1 implementer DONE_WITH_CONCERNS (87 tests); found that parseLength rejects 0, so offset 0 / sill 0 can't be entered
Ruling: parseLength gains opts {allowZero} (default unchanged: ≤0 rejected); used only for opening offset and window sill. — Why: a door at a corner and a floor-length window are real; other lengths must stay > 0. — Cost if wrong: tiny API widening in units.ts.
Task 12: fix round 2 dispatched (allowZero; budget 10 min); a single re-review will cover rounds 1+2
Task 12: fix round 2 implementer DONE (89 tests); re-review dispatched for rounds 1+2 (head-t13..head-t12-fix2, budget 10 min)
Task 12: fix rounds 1–2 of 5 (7 addressed, 0 open; head-t13..head-t12-fix2)
Task 12: minor (deferred): stale "too short" addErr after a wall change; negative input shows "Can't read" not the negative-specific message; no plan-selection test for slopes/beams
Task 12: complete (snapshots base-t12..head-t12-fix2, review clean)
Task 13: minor (deferred): unmitred near-corner posts / visible end quads in dollhouse view
Task 13: minor (deferred, FLAG FOR FINAL REVIEW): beams double-counted (heightAt dips the ceiling/wall tops AND a box is drawn from flat ceiling_height, so it pokes through slopes); beams render with the ceiling hidden
Task 13: minor (deferred, FLAG FOR FINAL REVIEW): GlBoundary catches any render error as "WebGL unavailable" and never resets
Task 13: minor (deferred): sub-grid notches in concave rooms untested; 940 kB chunk warning; 250 mm sampling kinks
Task 13: complete (snapshots base-t13..head-t13, review clean)
Task 14: dispatched (implementer sonnet, budget 25 min, base snapshot base-t14; e2e per closure-banner ruling)
Task 14: implementer DONE_WITH_CONCERNS (backend 89 / vitest 89 / e2e 1); review dispatched (budget 15 min)
Ruling (app bugs found by T14): (1) WallPanel length field must record a measurement when the typed tape value equals the drawn length on an UNMEASURED wall (that's the user confirming the length). Compare against the stored measurement, not the displayed drawn length. (2) Vite runtime dep discovery reloads the page when the lazy 3D chunk first loads, wiping unsaved edits: add three/@react-three/fiber/@react-three/drei to optimizeDeps.include. Both go into T14 fix round 1, and the e2e drops its throwaway-value workaround. — Why: silent data loss and an unconfirmable measurement are user-facing. — Cost if wrong: small.
Task 14: review → Approved (Minors: temp dir never removed; README Mac `python3` → `python3.14`; win32 path switch)
Task 14: fix round 1 dispatched (resume implementer, budget 15 min): the 2 ruled app bugs + remove e2e workarounds + minors
Task 14: fix round 1 implementer DONE (vitest 90, e2e 1 x4, backend 89, build ok); re-review dispatched (budget 8 min)
Task 14: fix round 1/5 (4 addressed, 0 open; head-t14..head-t14-fix1)
Task 14: minor (deferred): teardown deletes a user-preset ROOMBUILDER_E2E_DATA_DIR; Windows EBUSY risk on rmSync during teardown
Task 14: complete (snapshots base-t14..head-t14-fix1, review clean)
Final review: Yes after fixes. Important: (1) project id vs filename mismatch can open/delete/overwrite the original; (2) beams double-counted in the 3D mesh; (3) Ollama ignores api_key. Minor: InvalidURL 500; api_key echoed in 422; diagonal/door id collision; panel crash on a wall missing from exact; no length cap; no Host check; no pagehide flush; camera not re-framed between projects.
Ruling: the final fix wave covers all 3 Important plus Minors 4–10 (InvalidURL, 422 key echo, id collision, panel crash, 100 m length cap, TrustedHost, pagehide keepalive flush). Deferred: camera re-frame between projects; T5 remove-key button; T7 duplicate wall ids; GlBoundary reset/wording. — Why: Minors 5 and 9 are secret/security hygiene, 7 and 10 prevent blank pages and lost edits, all cheap; the deferred ones have workarounds or no realistic trigger. — Cost if wrong: a larger single fix wave.
Final fix wave dispatched (implementer sonnet, budget 30 min, base snapshot base-finalfix)
Final fix wave: implementer DONE (backend 96 / vitest 98 / e2e 1); deviations: diagonal ids unique across non-wall elements only; a CeilingPanel test adjusted for the 100 m cap. Reported a new issue: sqlite3.ProgrammingError (thread check) in get_conn during e2e.
Final fix wave: scoped re-review dispatched (budget 15 min)
Final fix wave: re-review → all 10 addressed, no new breakage.
Residual (load-bearing, surfaced to the user per the no-second-fix-wave rule): sqlite3 check_same_thread error from get_conn (sync generator dependency across threadpool threads) → intermittent 500s on /api/settings and /api/providers under concurrent requests. Minimal fix: check_same_thread=False in storage/db.py connect.
Residual minor: a long beam along a slope can poke through at its low end (box flat at the midpoint height); backend reachable only via localhost/127.0.0.1 (TrustedHost).
Residual fixed by controller at user's request (user hit the bug live): storage/db.py connect uses check_same_thread=False, timeout=5; tests/test_db_threads.py added (2 tests, RED then GREEN); backend suite 98 passed.
Post-handoff bug (user report: New project does nothing): root cause native window.prompt/confirm blocked in the user's browser (server log showed no POST /api/projects). Fixed by controller: in-app ConfirmHost/confirmAction (src/ui/confirm.tsx), inline new-project form, all 5 window.confirm call sites replaced; e2e now fails on any native dialog. Tests: vitest 104, backend 98, e2e 1 passed.
