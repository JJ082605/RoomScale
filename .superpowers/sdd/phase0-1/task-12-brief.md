### Task 12: Openings, ceiling and surfaces panels

**Files:**
- Create: `frontend/src/room/panels/OpeningsPanel.tsx`, `CeilingPanel.tsx`, `SurfacesPanel.tsx`
- Modify: `frontend/src/room/PlanEditor.tsx` (drag doors/windows along walls, select them), `frontend/src/room/ProjectPage.tsx`
- Test: `frontend/src/room/panels/OpeningsPanel.test.tsx`

**Interfaces:**
- Consumes: `useRoomStore` (Task 10) and the `Door`/`Window`/`CeilingSlope`/`Beam`/`Surfaces` types.
- Produces UI behavior:
  - **OpeningsPanel:**
    - "Add door" and "Add window" add one to the selected wall (centered; defaults per Task 6, door width 800, window width 1000).
    - Fields: offset (from the wall start, with a label showing which corner), width, height, plus sill for windows. Every length field uses `parseLength`.
    - Doors also get a hinge left/right toggle and a swing in/out toggle.
  - **Dragging:** dragging an opening in the plan slides it along its wall, clamped to `[0, L - width]`.
  - **CeilingPanel:**
    - Ceiling height.
    - Slopes: pick a wall, then knee height and angle. A "rise over depth" helper converts to an angle: `atan(rise/depth)` in degrees, rounded to 0.1.
    - Beams: click two points in the plan, then enter width and drop.
  - **SurfacesPanel:** color pickers for walls, floor and ceiling, plus a floor material select.
- [ ] **Step 1: Write failing tests:**
  - `adds door centered on selected wall`: on a 4000 mm wall, a door width 800 → offset 1600.
  - `rejects offset that pushes door past wall end` shows an inline error and doesn't change the store.
  - `rise over depth converts to angle`: rise 1000, depth 1000 → 45.0.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd frontend && pnpm vitest run src/room/panels`. Expected: FAIL.
- [ ] **Step 3: Implement** the panels and the plan dragging.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 3 passed.

