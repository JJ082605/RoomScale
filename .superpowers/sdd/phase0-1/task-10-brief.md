### Task 10: Frontend room types, units, store and project list

**Files:**
- Create: `frontend/src/room/units.ts`, `frontend/src/room/store.ts`, `frontend/src/room/geometry.ts`, `frontend/src/projects/ProjectList.tsx`
- Modify: `frontend/src/api/types.ts` (add room types)
- Test: `frontend/src/room/units.test.ts`, `frontend/src/room/geometry.test.ts`

**Interfaces:**
- Consumes: the `/api/projects*` and `/api/rooms/*` endpoints (Tasks 6–9).
- Produces:
  - TS types mirroring Task 6 exactly: `Point`, `Wall`, `Door`, `Window`, `CeilingSlope`, `Beam`, `Surfaces`, `Diagonal`, `Room`, `Project`, `RoomIssue`, `WallDescriptor`, `Residual`, `ReconcileResult`, `Zone`.
  - `parseLength(text: string, unit: "cm" | "in"): number`. It returns integer mm and throws `LengthParseError(message)`.
  - `formatLength(mm: number, unit): string`. cm shows 1 decimal (e.g. `350.0 cm`); inches show feet and inches to the nearest 1/8″ (e.g. `11′ 5⅞″`).
  - `geometry.ts`:
    - `wallLength(room, wallId): number`
    - `wallSegment(room, wallId): [Point, Point]`
    - `rectangleRoom(widthMm, lengthMm): Room` (same ids and order as the backend default)
    - `snapPoint(prev: Point, raw: Point, opts: {angleSnap: boolean, gridMm: number}): Point`
    - `heightAt(room, x, y): number` (a port of Task 8)
  - `useRoomStore` (zustand) with state `{project, issues, wallInfo: WallDescriptor[], residuals, gapMm, keepout, keeplow, selected: {kind, id} | null, unit, blockedReason: string | null}` and actions:
    - `load(id)`
    - `setRoom(room)`: optimistic; then calls validate + reconcile + derived and stores the results
    - `select(sel)`
    - `save()`: PUT; on a 409 it sets a `blockedReason` and stops autosaving
  - `ProjectList`: lists projects (broken ones show their error and can't be opened), a "New project" button (prompts for a name, then POSTs and navigates), and delete with confirm.
- [ ] **Step 1: Write failing tests:**
  - `units.test.ts` (**Review Focus 2**):
    - `parseLength("350","cm") === 3500`
    - `parseLength("3,5 m","cm") === 3500`
    - `parseLength("3.5m","in") === 3500` (an explicit unit overrides the current one)
    - `parseLength("138in","cm") === 3505`
    - `parseLength("11' 6\"","cm") === 3505`
    - `parseLength("abc","cm")` throws `LengthParseError`
    - `parseLength("-5","cm")` throws
    - `formatLength(3505,"in") === "11′ 6″"`
    - `formatLength(3503,"cm") === "350.3 cm"`
  - `geometry.test.ts`:
    - `rectangleRoom(4000,3000)` has 4 walls at the backend default coordinates.
    - With angle snap on, snapping (1000,0)→(2000,30) gives y=0.
    - Snapping (0,0)→(1000,980) gives 45° (x == y).
    - With angle snap off, the point is unchanged apart from rounding to `gridMm`.
    - `heightAt` passes every case in `../../../shared/fixtures/height_cases.json` within 0.5.
- [ ] **Step 2: Run and confirm they fail.** Run: `cd frontend && pnpm vitest run src/room`. Expected: FAIL.
- [ ] **Step 3: Implement** the modules above. Debounce the store's backend calls by 150 ms and autosave by 500 ms.
- [ ] **Step 4: Run and confirm they pass.** Same command. Expected: all pass.

