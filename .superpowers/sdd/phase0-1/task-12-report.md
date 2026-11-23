# Task 12 report: DONE_WITH_CONCERNS (minor)
Implemented: OpeningsPanel (add door/window centered, offset/width/height/sill, hinge+swing toggles, delete, inline errors), plan dragging of doors/windows (clamped via slideOpening), CeilingPanel (height, slopes with knee/angle + rise-over-depth helper, beams via two-click 'beam' tool + width/drop), SurfacesPanel (3 color pickers + floor material).
Files: new src/room/openings.ts (pure helpers), panels/{LengthField,OpeningsPanel,CeilingPanel,SurfacesPanel}.tsx, panels/OpeningsPanel.test.tsx; modified PlanEditor.tsx (beam tool, opening drag), PlanScene.tsx (onOpeningDown prop), ProjectPage.tsx.
TDD: RED = suite failed (missing modules); GREEN = panels 7 passed; full 78 passed, pnpm build clean.
Needs browser: opening drag feel, beam two-click tool, color pickers.
Concerns: no unit tests for openings.ts helpers beyond panel tests; beam defaults width 100/drop 200, slope defaults knee 1000/angle 30 on add; offset error text mentions "door/window" generically; no PlanEditor test for drag.

## Fix round 1
1 hinge labels now "Right/Left (seen from inside)" with comment + test. 2 "Use this angle" shows setAngle error, disabled when helper angle outside (0,90). 3 SlopeEditor keyed by slope id (typed text/rise/depth cannot leak); test added. 4 negative offset/sill: parseLength already rejects <=0 inline ("Can't read ..."), explicit mm<0 checks kept; tests added. NOTE: this means offset 0 / sill 0 cannot be typed (parseLength rejects 0): concern for Task 2 owner.
5 Slopes and beams were already selectable; beam fill changed to transparent so its interior is clickable. 6 WallPanel now uses LengthField (its 4 tests pass). 7 addOpening returns null when wall shorter than opening; panel shows "too short" message; test added.
ProjectPage.tsx unchanged (3D changes intact).
Commands: pnpm vitest run (12 files, 87 passed); pnpm build clean.

## Fix round 2
parseLength(text, unit, {allowZero}) added (default unchanged; negatives always rejected); LengthField allowZero prop used for opening offset and window sill only; redundant mm<0 guards removed. Tests: units allowZero test, OpeningsPanel "offset 0 commits". pnpm vitest run: 12 files, 89 passed; pnpm build clean.
