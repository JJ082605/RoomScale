# Task 11 report: 2D plan editor + closure gap

Status: DONE_WITH_CONCERNS (visual/interaction behavior needs a human with a browser)

## Implemented
- ClosureBanner (hidden < 0.5 mm; gap text; two buttons; residuals with |delta| >= 5 mm as "Wall n: tape X, drawing Y").
- PlanEditor (SVG): fit-to-room once per project, wheel zoom (non-passive listener), pan on empty space, walls with outward thickness, length labels + green "M" badge, doors with swing arcs, windows double lines, slopes hatched, beams dashed rectangles, keep-out red / keep-low blue, issue elements red, diagonals dashed, corner drag (snapped, Shift disables angle snap), double-click wall inserts midpoint corner, Delete/Backspace removes selected corner (min 3 walls), Draw tool (click corners, click first corner to close, Esc cancels), absorb-pick mode, diagonal corner-pick mode.
- WallPanel (length via parseLength -> wall_measurements, thickness, absorb button, clear measurement), DiagonalPanel (list with residual, delete, add after picking two corners + typed length).
- ProjectPage: toolbar (select / draw / rectangle form / units), red blockedReason banner, saveError + computeError banners, closure banner, plan | 3D placeholder | side panels (issues list; space left for Task 12). Calls reset() on unmount.
- Helpers: planView.ts (transforms, fit, zoom, hit tests), roomEdit.ts (insert/remove corner, roomFromCorners, moveCorner, addDiagonal).
- Edits always go through setRoom on the sketch; rendering uses exact ?? sketch; exact never written back.
- App.tsx now imports ./room/ProjectPage; old placeholder src/pages/ProjectPage.tsx removed. CSS appended to App.css.

## Files
frontend/src/room/{ClosureBanner.tsx, PlanEditor.tsx (391 lines), planView.ts, roomEdit.ts, ProjectPage.tsx, panels/WallPanel.tsx, panels/DiagonalPanel.tsx}, tests: ClosureBanner.test.tsx, roomEdit.test.ts, ProjectPage.test.tsx; edited App.tsx, App.css.

## TDD
RED: ClosureBanner.test.tsx failed (module ClosureBanner missing). GREEN: 4 passed. Added roomEdit/planView tests (7) and ProjectPage render tests (4, mocked api) - pass. Full `pnpm vitest run`: 8 files, 60 tests passed. `pnpm build` passes.
(@testing-library/jest-dom is not installed, so tests use plain assertions + explicit cleanup.)

## Manual check
dev.py with fresh ROOMBUILDER_DATA_DIR; created project via API; reconcile with wall_measurements 4000/3000/4000/3032 -> gap_mm = 32.0, residual on w4 = -32; with closure_wall_id=w2 the API call succeeded (gap still 32, as expected: the gap is the measurement mismatch). /project/:id served 200 via vite. dev.py stopped; ports 5173/8000 free.
NOT verified (needs a browser): actual drawing/dragging/zoom feel, right-angle snapping while drawing an L, arc sweep direction for doors, label placement, layout at real window sizes.

## Concerns
- Closure with w2 absorbing: gap_mm stays 32 by design; shape change should be visible only in the browser.
- Inserting/removing a corner drops measurements on affected walls and removes openings on removed walls; door/window offsets on a split wall are not re-assigned.
- Rectangle/Draw replace the whole room (confirm only if openings exist); ceiling height + surfaces kept.
- Corner drag snaps relative to the previous corner only; slope band depth is a fixed 400 mm visual.
- PlanEditor is 391 lines (near the 400 limit).

---
# Fix round 1

All 10 items done. `pnpm vitest run`: 10 files, 75 tests passed. `pnpm build`: clean.

1. WallPanel: fields show the stored/drawn value unless the user is editing (null edit state). Commit only if edited, text differs from the shown text, and parsed mm differs from the stored value. Tests (panels/WallPanel.test.tsx): focus+blur no setRoom; inches 3032 stays 3032; same-value no commit, new value commits; display follows geometry changes.
2. removeCorner: previous wall keeps its openings/slope; removed wall's doors/windows move onto the merged wall with offset projected along the new segment (clamped >= 0); measurements on both walls dropped; diagonals at the corner dropped; closure cleared only if it was the removed wall; removed wall's slope dropped. `removeCornerLoses` drives a window.confirm in PlanEditor (measurements, diagonals, slope). Tests cover openings on both walls.
3. insertCorner: openings starting at/after the midpoint move to the new wall (offset - half); straddling openings stay on the first wall (validation flags them; documented in the code). A slope applies to a whole wall, so the new half gets a COPY of the slope instead of moving it (deviation from "move"). Double-click on door/window/beam/slope children is ignored (data-child check). Tests: PlanEditor.test.tsx (wall dblclick splits, door dblclick doesn't) and roomEdit tests.
4. Draw-close and Rectangle confirm when `hasContent` (openings, slopes, beams, measurements, diagonals, closure). roomFromCorners keeps the most common current thickness.
5. ClosureBanner: new optional `closureWallId`; absorbed copy `Wall n absorbs the X gap (tape .., drawing ..).`, button "Choose a different wall"; tests for absorbed state and 0.5 mm boundary.
6. Sketch rendered while a corner drag is active.
7. hitWall uses the full drawn band (interior face out to thickness) plus pixel tolerance; test added.
8. Fit button + refit after Rectangle/Draw (fitSignal prop).
9. planView uses geometry's wallSegment; geometry exports distToSegment; the duplicate in planView is removed.
10. Draw ignores a click < 1 mm from the previous corner; diagonal tool rejects adjacent corners with a message (areAdjacent, tested).

Structure: rendering moved to new PlanScene.tsx (192 lines); PlanEditor.tsx is now 244 lines.
Not covered by tests: window.confirm flows in PlanEditor/ProjectPage, Fit button, drag-renders-sketch (needs a browser).
