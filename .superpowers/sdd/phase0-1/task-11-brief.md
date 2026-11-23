### Task 11: 2D plan editor with exact lengths and the closure gap

**Files:**
- Create: `frontend/src/room/PlanEditor.tsx`, `frontend/src/room/ClosureBanner.tsx`, `frontend/src/room/panels/WallPanel.tsx`, `frontend/src/room/ProjectPage.tsx`
- Test: `frontend/src/room/ClosureBanner.test.tsx`

**Interfaces:**
- Consumes: `useRoomStore`, `geometry.ts`, `units.ts` (Task 10).
- Produces UI behavior:
  - **PlanEditor:** an SVG with pan (drag on empty space) and zoom (wheel), scaled to fit the room on load.
    - Walls are drawn with their thickness (outward). Length labels use `formatLength`, with an "M" badge when the wall has a measurement.
    - Doors are drawn with swing arcs, windows as double lines, slopes as hatched bands, and beams as dashed rectangles.
    - Keep-out zones are drawn faint red, keep-low zones faint blue.
    - Issues highlight the offending element in red.
  - **Two ways to start:**
    - **Rectangle:** a width × length form → `rectangleRoom`.
    - **Draw:** click corners using `snapPoint`, with angle snap on by default and Shift to disable it. Clicking the first corner closes the shape. Esc cancels.
  - **Editing:** drag a corner to move it (snapped). Double-click a wall to insert a corner at its midpoint. Delete removes the selected corner (minimum 3 walls).
  - **WallPanel** (when a wall is selected):
    - A length input that parses with `parseLength` and sets `wall_measurements[id]`; reconcile then moves the geometry.
    - Thickness input.
    - "Use this wall to absorb the gap" (sets `closure_wall_id`).
    - "Clear measurement".
  - **Diagonal tool:** pick two corners, type a length → added to `room.diagonals`. Diagonals are listed with their residuals and can be deleted.
  - **ClosureBanner:**
    - Hidden when `gapMm < 0.5`.
    - Otherwise shows `The walls don't meet by {formatLength(gap)}.` plus buttons: "Choose which wall absorbs it" (enters a wall-pick mode) and "Add a diagonal measurement".
    - When residuals exist, it lists any whose `|delta| ≥ 5 mm` as `Wall {n}: tape {measured}, drawing {actual}`.
  - **ProjectPage layout:** toolbar | PlanEditor (left) | 3D view placeholder (right) | side panels. It shows a red banner when `blockedReason` is set (autosave stopped).
- [ ] **Step 1: Write failing tests** in `ClosureBanner.test.tsx`:
  - `hidden when gap below 0.5mm`.
  - `shows gap formatted in cm`: gap 32 → text contains `3.2 cm`.
  - `shows gap in inches when unit is in`.
  - `lists residuals at or above 5mm only`.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd frontend && pnpm vitest run src/room/ClosureBanner.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** the components above.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 4 passed.
- [ ] **Step 5: Manual check.**
  - Create a project and type 4000/3000/4000/3032 into the four walls. Expected: the banner says 3.2 cm.
  - Choose wall 2 to absorb. Expected: the shape updates.
  - Draw an L-shape with the Draw tool. Expected: right angles snap.

