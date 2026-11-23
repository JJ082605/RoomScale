# Review package: head-t9-fix1 -> head-t10-fix1 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files frontend/src/room/geometry.test.ts and frontend/src/room/geometry.test.ts differ
Files frontend/src/room/geometry.ts and frontend/src/room/geometry.ts differ
Files frontend/src/room/store.test.ts and frontend/src/room/store.test.ts differ
Files frontend/src/room/store.ts and frontend/src/room/store.ts differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t9-fix1/frontend/src/room/geometry.test.ts head-t10-fix1/frontend/src/room/geometry.test.ts
--- head-t9-fix1/frontend/src/room/geometry.test.ts	2026-11-22 20:28:34
+++ head-t10-fix1/frontend/src/room/geometry.test.ts	2026-11-22 20:32:30
@@ -32,20 +32,23 @@
 
 describe('snapPoint', () => {
   const on = { angleSnap: true, gridMm: 10 }
   it('snaps near-horizontal to horizontal', () => {
     expect(snapPoint({ x: 1000, y: 0 }, { x: 2000, y: 30 }, on)).toEqual({ x: 2000, y: 0 })
   })
   it('snaps near-diagonal to 45 degrees', () => {
     const p = snapPoint({ x: 0, y: 0 }, { x: 1000, y: 980 }, on)
     expect(p.x).toBe(p.y)
   })
+  it('projects the cursor onto the snapped axis instead of using the hypotenuse', () => {
+    expect(snapPoint({ x: 1000, y: 0 }, { x: 2000, y: 400 }, on)).toEqual({ x: 2000, y: 0 })
+  })
   it('without angle snap only rounds to the grid', () => {
     expect(snapPoint({ x: 0, y: 0 }, { x: 1003, y: 487 }, { angleSnap: false, gridMm: 10 })).toEqual({ x: 1000, y: 490 })
   })
   it('returns the previous point for a zero-length move', () => {
     expect(snapPoint({ x: 5, y: 5 }, { x: 5, y: 5 }, on)).toEqual({ x: 5, y: 5 })
   })
 })
 
 describe('heightAt fixtures', () => {
   for (const c of cases as { name: string; room: unknown; x: number; y: number; expected: number }[]) {
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t9-fix1/frontend/src/room/geometry.ts head-t10-fix1/frontend/src/room/geometry.ts
--- head-t9-fix1/frontend/src/room/geometry.ts	2026-11-22 20:27:57
+++ head-t10-fix1/frontend/src/room/geometry.ts	2026-11-22 20:32:30
@@ -57,26 +57,28 @@
   opts: { angleSnap: boolean; gridMm: number },
 ): Point {
   if (!opts.angleSnap) return { x: roundTo(raw.x, opts.gridMm), y: roundTo(raw.y, opts.gridMm) }
   const dx = raw.x - prev.x
   const dy = raw.y - prev.y
   const len = Math.hypot(dx, dy)
   if (len === 0) return { ...prev }
   const k = Math.round(Math.atan2(dy, dx) / (Math.PI / 4))
   const sx = Math.sign(Math.round(Math.cos((k * Math.PI) / 4) * 1e6))
   const sy = Math.sign(Math.round(Math.sin((k * Math.PI) / 4) * 1e6))
+  // Project the cursor onto the snapped ray so the point never runs ahead of it.
+  const proj = (dx * sx + dy * sy) / Math.hypot(sx, sy)
   if (sx !== 0 && sy !== 0) {
-    const c = roundTo(len / Math.SQRT2, opts.gridMm)
+    const c = roundTo(proj / Math.SQRT2, opts.gridMm)
     return { x: prev.x + sx * c, y: prev.y + sy * c }
   }
-  if (sy === 0) return { x: roundTo(prev.x + sx * len, opts.gridMm), y: prev.y }
-  return { x: prev.x, y: roundTo(prev.y + sy * len, opts.gridMm) }
+  const c = roundTo(proj, opts.gridMm)
+  return { x: prev.x + sx * c, y: prev.y + sy * c }
 }
 
 function distToSegment(px: number, py: number, a: Point, b: Point): number {
   const dx = b.x - a.x
   const dy = b.y - a.y
   const len2 = dx * dx + dy * dy
   const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2))
   return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
 }
 
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t9-fix1/frontend/src/room/store.test.ts head-t10-fix1/frontend/src/room/store.test.ts
--- head-t9-fix1/frontend/src/room/store.test.ts	2026-11-22 20:28:22
+++ head-t10-fix1/frontend/src/room/store.test.ts	2026-11-22 20:33:42
@@ -7,106 +7,220 @@
   get: vi.fn(),
   put: vi.fn(),
   post: vi.fn(),
   del: vi.fn(),
 }))
 vi.mock('../api/client', async (orig) => ({ ...(await orig<object>()), api: h }))
 
 import { useRoomStore } from './store'
 
 const sketch0 = rectangleRoom(4000, 3000)
+const withH = (n: number): Room => ({ ...sketch0, ceiling_height: n })
 const project = (room: Room): Project => ({
   schema_version: 1, id: 'p1', name: 'P', room, created_at: 'x', updated_at: 'x',
 })
-const exactOf = (room: Room): Room => ({ ...room, ceiling_height: 2222 }) // marker: differs from sketch
+const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
 
-function wireBackend(delays: Record<number, number> = {}) {
+/** Mocks derive everything from their input, so a stale response is detectable. delay(path, room) => ms. */
+function wireBackend(delay: (path: string, room: Room) => number = () => 0) {
   h.get.mockImplementation(async (path: string) => {
     if (path.startsWith('/api/projects/')) return project(sketch0)
     if (path === '/api/settings') return { units: 'cm' }
     throw new Error(path)
   })
   h.put.mockImplementation(async (_p: string, body: { room: Room }) => project(body.room))
   h.post.mockImplementation(async (path: string, body: { room: Room }) => {
-    const wait = delays[body.room.ceiling_height] ?? 0
-    if (wait) await new Promise((r) => setTimeout(r, wait))
-    if (path === '/api/rooms/validate') return { room: body.room, issues: [{ code: 'c', message: 'm', element_id: null }], walls: [] }
-    if (path === '/api/rooms/reconcile') return { room: exactOf(body.room), gap_mm: 35, residuals: [] }
+    const wait = delay(path, body.room)
+    if (wait) await sleep(wait)
+    const ch = body.room.ceiling_height
+    if (path === '/api/rooms/validate')
+      return { room: body.room, issues: [{ code: 'h', message: `h${ch}`, element_id: null }], walls: [] }
+    if (path === '/api/rooms/reconcile')
+      return { room: withH(ch + 1), gap_mm: ch, residuals: [] }
     if (path === '/api/rooms/derived') return { keepout: [], keeplow: [] }
     throw new Error(path)
   })
 }
 
+const st = () => useRoomStore.getState()
+const callsTo = (path: string) => h.post.mock.calls.filter((c) => c[0] === path)
+
 beforeEach(() => {
   vi.useFakeTimers()
   Object.values(h).forEach((m) => m.mockReset())
-  useRoomStore.getState().reset()
 })
-afterEach(() => vi.useRealTimers())
+afterEach(() => {
+  st().reset() // may flush a pending save: do it while the mocks still exist
+  vi.useRealTimers()
+})
 
 describe('room store', () => {
   it('sketch is saved, exact is display only', async () => {
     wireBackend()
-    await useRoomStore.getState().load('p1')
-    const edited = { ...sketch0, ceiling_height: 2600 }
-    useRoomStore.getState().setRoom(edited)
+    await st().load('p1')
+    st().setRoom(withH(2600))
     await vi.advanceTimersByTimeAsync(150)
-    const s = useRoomStore.getState()
-    expect(s.exact?.ceiling_height).toBe(2222)
-    expect(s.project?.room.ceiling_height).toBe(2600) // reconcile output not fed back
-    expect(s.gapMm).toBe(35)
-    expect(s.issues).toHaveLength(1)
+    expect(st().exact?.ceiling_height).toBe(2601)
+    expect(st().project?.room.ceiling_height).toBe(2600) // reconcile output not fed back
+    expect(st().gapMm).toBe(2600)
+    expect(st().issues[0].message).toBe('h2601')
     await vi.advanceTimersByTimeAsync(500)
     expect(h.put).toHaveBeenCalledTimes(1)
     expect(h.put.mock.calls[0][1].room.ceiling_height).toBe(2600)
   })
 
-  it('adopts the orientation-normalized sketch from validate', async () => {
+  it('load() alone does not PUT', async () => {
     wireBackend()
-    await useRoomStore.getState().load('p1')
+    await st().load('p1')
+    await vi.advanceTimersByTimeAsync(3000)
+    expect(h.put).not.toHaveBeenCalled()
+    expect(st().exact).not.toBeNull()
+  })
+
+  it('coalesces rapid edits into one compute chain', async () => {
+    wireBackend()
+    await st().load('p1')
+    await vi.advanceTimersByTimeAsync(150)
+    h.post.mockClear()
+    st().setRoom(withH(2600))
+    st().setRoom(withH(2610))
+    st().setRoom(withH(2620))
+    await vi.advanceTimersByTimeAsync(150)
+    expect(h.post).toHaveBeenCalledTimes(4) // validate, reconcile, validate, derived
+    expect(st().gapMm).toBe(2620)
+  })
+
+  it('adopts the orientation-normalized sketch, reconciles it, clears selection, saves it', async () => {
+    wireBackend()
+    await st().load('p1')
+    await vi.advanceTimersByTimeAsync(150)
+    h.put.mockClear()
+    h.post.mockClear()
     const flipped = { ...sketch0, walls: [...sketch0.walls].reverse() }
-    const normalized = { ...sketch0, ceiling_height: 2501 }
+    const normalized = withH(2501)
+    st().select({ kind: 'wall', id: 'w1' })
     h.post.mockImplementationOnce(async () => ({ room: normalized, issues: [], walls: [] }))
-    useRoomStore.getState().setRoom(flipped)
+    st().setRoom(flipped)
     await vi.advanceTimersByTimeAsync(150)
-    expect(useRoomStore.getState().project?.room).toEqual(normalized)
+    expect(st().project?.room).toEqual(normalized)
+    expect(st().selected).toBeNull()
+    expect(callsTo('/api/rooms/reconcile')[0][1].room).toEqual(normalized)
+    await vi.advanceTimersByTimeAsync(500)
+    expect(h.put.mock.calls.at(-1)?.[1].room).toEqual(normalized)
   })
 
-  it('a slow older response does not overwrite a newer edit', async () => {
-    wireBackend({ 2600: 400 })
-    await useRoomStore.getState().load('p1')
-    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2600 })
-    await vi.advanceTimersByTimeAsync(150) // older compute in flight (slow)
-    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2700 })
-    await vi.advanceTimersByTimeAsync(2000)
-    const s = useRoomStore.getState()
-    expect(s.project?.room.ceiling_height).toBe(2700)
-    expect(s.exact?.ceiling_height).toBe(2222)
-    expect(s.exact).toEqual(exactOf({ ...sketch0, ceiling_height: 2700 }))
-  })
+  for (const slowPath of ['/api/rooms/validate', '/api/rooms/reconcile']) {
+    it(`a slow older ${slowPath} response does not overwrite a newer edit`, async () => {
+      wireBackend((path, room) => (path === slowPath && room.ceiling_height % 100 === 0 && room.ceiling_height === 2600 ? 400 : 0))
+      await st().load('p1')
+      await vi.advanceTimersByTimeAsync(150)
+      st().setRoom(withH(2600))
+      await vi.advanceTimersByTimeAsync(150) // older compute now in flight and slow
+      st().setRoom(withH(2700))
+      await vi.advanceTimersByTimeAsync(2000)
+      expect(st().project?.room.ceiling_height).toBe(2700)
+      expect(st().exact?.ceiling_height).toBe(2701)
+      expect(st().gapMm).toBe(2700)
+      expect(st().issues[0].message).toBe('h2701')
+    })
+  }
 
   it('409 on save blocks and stops autosaving', async () => {
     wireBackend()
-    await useRoomStore.getState().load('p1')
+    await st().load('p1')
     h.put.mockRejectedValue(new ApiError(409, 'newer file'))
-    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2600 })
+    st().setRoom(withH(2600))
     await vi.advanceTimersByTimeAsync(700)
-    expect(useRoomStore.getState().blockedReason).toBe('newer file')
-    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2700 })
+    expect(st().blockedReason).toBe('newer file')
+    st().setRoom(withH(2700))
     await vi.advanceTimersByTimeAsync(2000)
     expect(h.put).toHaveBeenCalledTimes(1)
   })
 
   it('never autosaves a project that failed to load', async () => {
     wireBackend()
     h.get.mockImplementation(async (p: string) => {
       if (p === '/api/settings') return { units: 'cm' }
       throw new ApiError(409, 'unreadable')
     })
-    await useRoomStore.getState().load('p1')
-    expect(useRoomStore.getState().blockedReason).toBe('unreadable')
-    useRoomStore.getState().setRoom(sketch0)
+    await st().load('p1')
+    expect(st().blockedReason).toBe('unreadable')
+    st().setRoom(sketch0)
     await vi.advanceTimersByTimeAsync(2000)
     expect(h.put).not.toHaveBeenCalled()
-    expect(useRoomStore.getState().project).toBeNull()
+    expect(st().project).toBeNull()
+  })
+
+  it('a non-409 save failure sets saveError and clears on the next success', async () => {
+    wireBackend()
+    await st().load('p1')
+    h.put.mockRejectedValueOnce(new ApiError(500, 'disk full'))
+    st().setRoom(withH(2600))
+    await vi.advanceTimersByTimeAsync(700)
+    expect(st().saveError).toBe('disk full')
+    expect(st().blockedReason).toBeNull()
+    st().setRoom(withH(2700))
+    await vi.advanceTimersByTimeAsync(700)
+    expect(st().saveError).toBeNull()
+  })
+
+  it('a failed compute sets computeError, keeps previous results, and clears on success', async () => {
+    wireBackend()
+    await st().load('p1')
+    await vi.advanceTimersByTimeAsync(150)
+    const before = st().exact
+    expect(before).not.toBeNull()
+    const ok = h.post.getMockImplementation()!
+    h.post.mockImplementation(async (path: string) => {
+      if (path === '/api/rooms/reconcile') throw new Error('network down')
+      return ok(path, { room: sketch0 })
+    })
+    st().setRoom(withH(2600))
+    await vi.advanceTimersByTimeAsync(150)
+    expect(st().computeError).toBe('network down')
+    expect(st().exact).toBe(before)
+    h.post.mockImplementation(ok)
+    st().setRoom(withH(2700))
+    await vi.advanceTimersByTimeAsync(150)
+    expect(st().computeError).toBeNull()
+    expect(st().exact?.ceiling_height).toBe(2701)
+  })
+
+  it('serializes saves: an edit during an in-flight PUT is saved after it', async () => {
+    wireBackend()
+    await st().load('p1')
+    let release!: () => void
+    h.put.mockImplementationOnce(
+      (_p: string, body: { room: Room }) => new Promise((r) => { release = () => r(project(body.room)) }),
+    )
+    st().setRoom(withH(2600))
+    await vi.advanceTimersByTimeAsync(500) // PUT 1 in flight
+    st().setRoom(withH(2700))
+    void st().save() // while PUT 1 is in flight
+    await vi.advanceTimersByTimeAsync(100)
+    expect(h.put).toHaveBeenCalledTimes(1)
+    release()
+    await vi.advanceTimersByTimeAsync(10)
+    expect(h.put).toHaveBeenCalledTimes(2)
+    expect(h.put.mock.calls[1][1].room.ceiling_height).toBe(2700)
+  })
+
+  it('load(otherId) flushes an edit made less than 500 ms earlier', async () => {
+    wireBackend()
+    await st().load('p1')
+    st().setRoom(withH(2600))
+    await vi.advanceTimersByTimeAsync(200)
+    expect(h.put).not.toHaveBeenCalled()
+    await st().load('p2')
+    expect(h.put).toHaveBeenCalledTimes(1)
+    expect(h.put.mock.calls[0][0]).toBe('/api/projects/p1')
+    expect(h.put.mock.calls[0][1].room.ceiling_height).toBe(2600)
+  })
+
+  it('flush() saves a pending edit now', async () => {
+    wireBackend()
+    await st().load('p1')
+    st().setRoom(withH(2600))
+    await st().flush()
+    expect(h.put).toHaveBeenCalledTimes(1)
   })
 })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t9-fix1/frontend/src/room/store.ts head-t10-fix1/frontend/src/room/store.ts
--- head-t9-fix1/frontend/src/room/store.ts	2026-11-22 20:28:22
+++ head-t10-fix1/frontend/src/room/store.ts	2026-11-22 20:33:48
@@ -1,166 +1,201 @@
 import { create } from 'zustand'
 import { api, ApiError } from '../api/client'
 import type {
   AppSettings, DerivedResult, Project, ReconcileResult, Residual, Room, RoomIssue,
   Units, ValidateResult, WallDescriptor, Zone,
 } from '../api/types'
 
-export type Selection = { kind: string; id: string } | null
+export type SelectionKind = 'wall' | 'corner' | 'door' | 'window' | 'slope' | 'beam' | 'diagonal'
+export type Selection = { kind: SelectionKind; id: string } | null
 
 const COMPUTE_DEBOUNCE_MS = 150
 const AUTOSAVE_MS = 500
 
 interface RoomState {
   /** project.room is the SKETCH: what is drawn/dragged plus measurements. It is what gets saved. */
   project: Project | null
   /** Latest reconcile result, for display only. Never saved, never fed back into the sketch. */
   exact: Room | null
   issues: RoomIssue[]
   wallInfo: WallDescriptor[]
   residuals: Residual[]
   gapMm: number
   keepout: Zone[]
   keeplow: Zone[]
   selected: Selection
   unit: Units
   blockedReason: string | null
   loadError: string | null
+  /** Set when saving failed (not a 409); cleared by the next successful save. */
+  saveError: string | null
+  /** Set when the last compute failed; exact/issues are then stale. Cleared on the next success. */
+  computeError: string | null
   load: (id: string) => Promise<void>
   setRoom: (room: Room) => void
   select: (sel: Selection) => void
   setUnit: (unit: Units) => void
   save: () => Promise<void>
+  /** Save any pending edit now; call on unmount. */
+  flush: () => Promise<void>
   reset: () => void
 }
 
 const initial = {
   project: null, exact: null, issues: [], wallInfo: [], residuals: [], gapMm: 0,
   keepout: [], keeplow: [], selected: null, unit: 'cm' as Units,
-  blockedReason: null, loadError: null,
+  blockedReason: null, loadError: null, saveError: null, computeError: null,
 }
 
 // Module-level plumbing (timers, sequence numbers) so stale work can be discarded.
 let computeSeq = 0
 let loadSeq = 0
 let computeTimer: ReturnType<typeof setTimeout> | undefined
 let saveTimer: ReturnType<typeof setTimeout> | undefined
-let saving = false
+let savePending = false
+let inflight: Promise<void> | null = null
 let saveAgain = false
 
+const errMsg = (e: unknown) => (e instanceof ApiError ? e.detail : e instanceof Error ? e.message : String(e))
+
 function clearTimers() {
   clearTimeout(computeTimer)
   clearTimeout(saveTimer)
+  savePending = false
 }
 
 export const useRoomStore = create<RoomState>((set, get) => {
   const canSave = () => {
     const s = get()
     return s.project !== null && s.blockedReason === null && s.loadError === null
   }
   const scheduleSave = () => {
     clearTimeout(saveTimer)
+    savePending = false
     if (!canSave()) return
+    savePending = true
     saveTimer = setTimeout(() => void get().save(), AUTOSAVE_MS)
   }
 
   async function compute(seq: number, sketch: Room) {
     try {
       // 1. orientation: adopt validate's normalized sketch
       const v1 = await api.post<ValidateResult>('/api/rooms/validate', { room: sketch })
       if (seq !== computeSeq) return
       const normalized = v1.room
       if (JSON.stringify(normalized) !== JSON.stringify(sketch)) {
-        set((s) => (s.project ? { project: { ...s.project, room: normalized } } : {}))
+        // wall ids may now name different physical walls: drop the selection
+        set((s) => (s.project ? { project: { ...s.project, room: normalized }, selected: null } : {}))
+        scheduleSave()
       }
       // 2. reconcile the sketch (display only)
       const rec = await api.post<ReconcileResult>('/api/rooms/reconcile', { room: normalized })
       if (seq !== computeSeq) return
       // 3. issues + derived zones on the exact room
       const [v2, der] = await Promise.all([
         api.post<ValidateResult>('/api/rooms/validate', { room: rec.room }),
         api.post<DerivedResult>('/api/rooms/derived', { room: rec.room }),
       ])
       if (seq !== computeSeq) return
       set({
         exact: rec.room, gapMm: rec.gap_mm, residuals: rec.residuals,
         issues: v2.issues, wallInfo: v2.walls, keepout: der.keepout, keeplow: der.keeplow,
+        computeError: null,
       })
     } catch (e) {
-      console.error('room compute failed', e)
+      if (seq === computeSeq) set({ computeError: errMsg(e) })
     }
   }
 
   return {
     ...initial,
 
     reset: () => {
+      // don't lose an edit made just before leaving: start its PUT now (it captures the current room)
+      if (savePending && canSave()) void get().save()
       clearTimers()
       computeSeq++
       loadSeq++
-      saving = false
       saveAgain = false
+      inflight = null
       set({ ...initial })
     },
 
     load: async (id) => {
       get().reset()
       const seq = loadSeq
       try {
         const [project, settings] = await Promise.all([
           api.get<Project>(`/api/projects/${id}`),
           api.get<AppSettings>('/api/settings').catch(() => null),
         ])
         if (seq !== loadSeq) return
         set({ project, ...(settings ? { unit: settings.units } : {}) })
         get().setRoom(project.room)
         clearTimeout(saveTimer) // loading alone is not an edit
+        savePending = false
       } catch (e) {
         if (seq !== loadSeq) return
         const detail = e instanceof ApiError ? e.detail : String(e)
         set({ loadError: detail, blockedReason: e instanceof ApiError && e.status === 409 ? detail : null })
       }
     },
 
     setRoom: (room) => {
       const s = get()
       if (!s.project) return
       set({ project: { ...s.project, room } })
       const seq = ++computeSeq
       clearTimeout(computeTimer)
       computeTimer = setTimeout(() => void compute(seq, room), COMPUTE_DEBOUNCE_MS)
       scheduleSave()
     },
 
     select: (selected) => set({ selected }),
     setUnit: (unit) => set({ unit }),
 
-    save: async () => {
+    save: () => {
       clearTimeout(saveTimer)
-      if (!canSave()) return
-      if (saving) {
+      savePending = false
+      if (!canSave()) return inflight ?? Promise.resolve()
+      if (inflight) {
         saveAgain = true
-        return
+        return inflight
       }
-      saving = true
-      try {
-        const p = get().project!
-        const saved = await api.put<Project>(`/api/projects/${p.id}`, { room: p.room })
-        // keep the local sketch; only take the server's timestamp
-        set((s) => (s.project?.id === saved.id ? { project: { ...s.project, updated_at: saved.updated_at } } : {}))
-      } catch (e) {
-        if (e instanceof ApiError && e.status === 409) {
-          set({ blockedReason: e.detail })
+      const id = get().project!.id
+      const mine: Promise<void> = (async () => {
+        try {
+          do {
+            saveAgain = false
+            const p = get().project
+            if (!p || p.id !== id || !canSave()) break
+            try {
+              const saved = await api.put<Project>(`/api/projects/${id}`, { room: p.room })
+              // keep the local sketch; only take the server's timestamp
+              set((s) => (s.project?.id === id ? { project: { ...s.project, updated_at: saved.updated_at }, saveError: null } : {}))
+            } catch (e) {
+              if (e instanceof ApiError && e.status === 409) {
+                set({ blockedReason: e.detail })
+                saveAgain = false
+              } else {
+                set({ saveError: errMsg(e) })
+                saveAgain = false
+              }
+            }
+          } while (saveAgain)
+        } finally {
           saveAgain = false
-        } else {
-          console.error('save failed', e)
         }
-      } finally {
-        saving = false
-        if (saveAgain) {
-          saveAgain = false
-          scheduleSave()
-        }
-      }
+      })()
+      inflight = mine
+      void mine.then(() => {
+        if (inflight === mine) inflight = null
+      })
+      return mine
+    },
+
+    flush: async () => {
+      if (savePending || saveAgain) await get().save()
+      else if (inflight) await inflight
     },
   }
 })
