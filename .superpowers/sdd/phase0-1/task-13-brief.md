### Task 13: Live 3D view

**Files:**
- Create: `frontend/src/room/buildRoomMesh.ts`, `frontend/src/room/Room3D.tsx`
- Modify: `frontend/src/room/ProjectPage.tsx` (replace the 3D placeholder)
- Test: `frontend/src/room/buildRoomMesh.test.ts`

**Interfaces:**
- Consumes: `Room`, `heightAt` (Task 10).
- Produces:
  - `buildRoomMesh(room: Room, opts?: {ceilingGridMm?: number}) -> RoomMesh`, where
    `RoomMesh = { floor: {positions: Float32Array, indices: Uint32Array}, walls: WallMesh[], ceiling: {positions, indices}, beams: {center: [x,y,z], size: [w,d,h], rotationY: number}[] }`.
    Coordinates are in **meters**, with y up (three.js convention): plan `(x, y)` maps to three `(x/1000, *, -y/1000)`.
  - `WallMesh = {wallId, positions, indices}`:
    - The wall is a vertical slab from the interior face extruded outward by its thickness.
    - Its top edge follows `heightAt` sampled every `ceilingGridMm` (default 250) along the wall.
    - Rectangular holes are cut for doors (0 → height) and windows (sill → sill + height).
  - Ceiling: the floor polygon triangulated with `THREE.ShapeUtils.triangulateShape`, subdivided on a `ceilingGridMm` grid, with each vertex's height set from `heightAt`. This gives correct slopes.
  - `Room3D`: a React Three Fiber `<Canvas>` with OrbitControls and soft ambient plus directional light.
    - Walls use `side: FrontSide` facing inward, so walls nearest the camera disappear (dollhouse view).
    - The ceiling is hidden by default, with a "show ceiling" toggle.
    - Materials use the `surfaces` colors.
    - The view re-renders on every store change.
- [ ] **Step 1: Write failing tests:**
  - `floor area matches polygon`: for a 4000×3000 room, the sum of triangle areas = 12.0 m² ± 0.001.
  - `wall count equals walls`.
  - `door makes a hole`: the wall's face area is reduced by width × height (0.8 × 2.0 m) within 1%.
  - `wall top follows slope`: knee 1000, 45° slope on w1 → the w1 wall top height is 1.0 m everywhere; the opposite wall's top height is min(2.5, ...) per `heightAt`.
  - `ceiling vertices match heightAt`: every ceiling vertex's y equals `heightAt(...)/1000` within 0.001.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd frontend && pnpm vitest run src/room/buildRoomMesh.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `buildRoomMesh` and `Room3D`. Wall holes: build each wall face as a `THREE.Shape` in wall-local 2D coordinates, with hole `Path`s and the top edge following the sampled heights, then triangulate and extrude by the thickness.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: 5 passed.
- [ ] **Step 5: Manual check.** Add a slope and a door in the plan. Expected: the 3D view updates within about 200 ms; the sloped ceiling is visible with "show ceiling" on; the door appears as a hole.

