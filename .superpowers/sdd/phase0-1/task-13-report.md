# Task 13 report: Live 3D view

**Status:** DONE_WITH_CONCERNS (all automated checks pass; the visual check in step 5 still needs a browser).

## What I built
- `buildRoomMesh(room, {ceilingGridMm?})` returns a `RoomMesh`: `{floor, walls: WallMesh[], ceiling, beams}`. It is pure, needs no WebGL, works in meters with y up, and maps plan (x, y) at height h to three (x/1000, h/1000, −y/1000).
- `Room3D` is an R3F `<Canvas>` with:
  - drei `OrbitControls`
  - ambient light (0.65) plus a directional light (0.9)
  - walls in `FrontSide`, facing into the room (dollhouse view)
  - the ceiling hidden by default, with a "Show ceiling" checkbox (ceiling drawn `DoubleSide`, so it shows from above)
  - colors from `surfaces` (floor, walls, ceiling; beams use the ceiling color)
  - beams drawn as boxes
- `Room3D` subscribes to `exact ?? project.room`, so it redraws on every store change.
- `ProjectPage` replaces only the placeholder, with `React.lazy(() => import('./Room3D'))` inside a `<Suspense>`, so three.js is a separate chunk.

## Files
- Created `frontend/src/room/buildRoomMesh.ts` (237 lines)
- Created `frontend/src/room/Room3D.tsx` (117 lines)
- Created `frontend/src/room/buildRoomMesh.test.ts` (98 lines)
- Modified `frontend/src/room/ProjectPage.tsx`: lazy import and Suspense in place of the placeholder div. Nothing else touched.
- Modified `frontend/src/App.css`: replaced `.view3d-placeholder` with `.view3d`, `.view3d-bar` and `.view3d-msg`.
- Modified `frontend/src/room/ProjectPage.test.tsx`: added one line, `vi.mock('./Room3D', () => ({ default: () => <div>3D view</div> }))`.
  - Without it, the lazy import loads R3F's CJS build under vitest, which prints a `THREE_CJS_DEPRECATED` warning (not pristine output).
  - jsdom also has no ResizeObserver or WebGL.
  - The existing assertion `getByText('3D view')` is unchanged and still passes. The real Room3D and the Suspense fallback also show a "3D view" caption.
- Not touched: panels/, PlanEditor.tsx, PlanScene.tsx, openings.ts.

## TDD
- **RED.** First run failed on the missing module. I then added a stub that throws, and all 5 failed:
  ```
  × floor area matches polygon / × wall count equals walls / × door makes a hole /
  × wall top follows slope / × ceiling vertices match heightAt   → Error: not implemented
  ```
- **GREEN.** `pnpm vitest run src/room/buildRoomMesh.test.ts` gives 5 passed (5).
- **Full suite.** `pnpm vitest run` gives 12 files and 83 tests passed, with clean output.
- **Build.** `pnpm build` is clean (tsc plus vite).
- **Lint.** `pnpm lint` reports nothing in the new or changed files.
- **What the tests check:**
  - **Floor:** the area of a 4000×3000 room is 12.0 ± 0.001.
  - **Walls:** the wall ids match `room.walls` in order.
  - **Door:**
    - The w1 interior-face area (triangles in the plane z = 0) is 10.0 m² without a door.
    - A 0.8 × 2.0 door reduces it by 1.6 ± 1%.
  - **Wall tops:** on all 4 walls, every top vertex of the interior face matches `heightAt/1000`.
    - w1 is 1.0 everywhere.
    - w3 is min(2.5, 4.0) = 2.5.
  - **Ceiling:** checked with a slope plus a beam.
    - Every vertex y matches `heightAt/1000` within 0.001.
    - There are at least 17×13 vertices, so the grid subdivision really happens.
    - The projected area is 12.0.
- **Extra check (temporary file, deleted afterwards):** an L-shaped room with invalid openings built without crashing and gave finite values. The openings were a door past the wall end, overlapping doors, a door taller than the wall, a window overlapping a door, a window taller than the wall, and a slope with knee 0.

## Geometry notes
- **Walls:**
  - Each wall's outline is a CCW contour in wall-local (u along the wall, v up). The bottom edge has door notches. The top edge is sampled from `heightAt` on the interior face every `ceilingGridMm`, plus the endpoint.
  - Windows are clockwise hole paths. The shape is triangulated with `ShapeUtils.triangulateShape`.
  - The result is a closed slab: interior face (w = 0), exterior face (w = thickness, outward = right-hand side of travel), and a side quad on every contour and hole edge (top, bottom, ends, reveals). Side quads have their own vertices, so shading stays crisp.
  - Doors are notches in the outline rather than holes because they touch the bottom edge, and earcut needs holes strictly inside the outline.
- **Openings are clamped, not trusted:**
  - u is clamped to [1, L−1] mm.
  - The opening's top is clamped to the lowest wall top over its span, minus 1 mm.
  - Openings narrower than 1 mm, or overlapping an opening already accepted, are skipped. Doors are placed first, then windows.
- **Winding:** every triangle is wound against a target normal (computed from its cross product), so the z-flip in the coordinate mapping can't turn faces the wrong way.
  - Both vertical faces of each wall face into the room. That makes the nearest walls back-facing from outside, which gives the dollhouse view with `FrontSide`. A properly closed slab would have its exterior face pointing outward and would block the view.
  - The floor faces up, the ceiling faces down, and the side quads face away from the wall material.
- **Ceiling:** the polygon is clipped (Sutherland–Hodgman) to each grid cell and each piece triangulated with `triangulateShape`.
  - Vertices are shared by a key rounded to 1 µm, so pieces in neighbouring cells meet on the same boundary vertices, with no T-junctions or cracks.
  - Each vertex's y comes from `heightAt`.
  - Cells that clip down to slivers (area under 1e-3 mm²) are skipped.
- **Beams:**
  - `center` is the midpoint at height (ceiling − drop/2).
  - `size` is [length, drop, width] on the box's local x, y, z axes. The brief wrote `[w,d,h]`; I documented my reading in the type.
  - `rotationY = atan2(dy, dx)`.
- **Camera:** framed from the first room, then fixed, so editing doesn't make the view jump.
- **Fallbacks:** the page still works without ResizeObserver (shows a message) or without WebGL (an error boundary shows a message).

## Bundle size
- Main chunk: `index-*.js` is 302.81 kB (96.48 kB gzip).
- Lazy chunk: `Room3D-*.js` is 940.30 kB (249.42 kB gzip). This is three, fiber and drei OrbitControls. three is imported narrowly with named imports.
- Vite warns that the Room3D chunk is over 500 kB. It only loads when a project page opens.

## Needs a browser (step 5, not done)
- Add a slope and a door in the plan. Check that the 3D view updates within about 200 ms, that the slope shows with "Show ceiling" on, and that the door is a hole.
- Also check the camera framing, the light levels, and that the dollhouse culling looks right from different orbit angles.

## Concerns
1. **Exterior corners aren't mitered.** Each wall is extruded on its own, so a convex outer corner is missing a thickness × thickness square, and a reflex corner overlaps. This only shows in the wall-top strips, because exterior faces are culled in the dollhouse view.
2. **Reveals of the nearest wall can float.** When the nearest wall is culled, the side quads of its doors and windows, and its top strip, can still show as thin strips.
3. **Kinks between samples are smoothed.** Wall tops and the ceiling are linear between grid samples, so where two slopes meet, or at a beam edge, the corner falls between samples (at most 250 mm off by default). A plain linear slope comes out exact.
4. **Beam color and visibility:** beams use the ceiling color and show even when the ceiling is hidden (they float in the dollhouse view). This is my choice; the brief doesn't say.
5. **Bundle-size warning:** the Room3D chunk is over 500 kB (see above).
