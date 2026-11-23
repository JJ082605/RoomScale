# Review package: base-t10 -> head-t10 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files frontend/src/App.tsx and frontend/src/App.tsx differ
Files frontend/src/api/types.ts and frontend/src/api/types.ts differ
Only in frontend/src/pages: ProjectList.tsx
Only in frontend/src: projects
Only in frontend/src: room

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t10/frontend/src/App.tsx head-t10/frontend/src/App.tsx
--- base-t10/frontend/src/App.tsx	2026-11-22 20:14:50
+++ head-t10/frontend/src/App.tsx	2026-11-22 20:28:31
@@ -1,14 +1,14 @@
 import { useEffect, useState } from 'react'
 import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
 import { api } from './api/client'
-import ProjectList from './pages/ProjectList'
+import ProjectList from './projects/ProjectList'
 import ProjectPage from './pages/ProjectPage'
 import SettingsPage from './settings/SettingsPage'
 import './App.css'
 
 function HealthDot() {
   const [ok, setOk] = useState(false)
   useEffect(() => {
     let cancelled = false
     const check = () =>
       api
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t10/frontend/src/api/types.ts head-t10/frontend/src/api/types.ts
--- base-t10/frontend/src/api/types.ts	2026-11-22 20:14:22
+++ head-t10/frontend/src/api/types.ts	2026-11-22 20:27:42
@@ -46,10 +46,148 @@
 export interface TestResult {
   ok: boolean
   models: ModelInfo[]
   error: string | null
 }
 
 export interface ProfileResult {
   profile: ProviderProfile
   warning: string | null
 }
+
+// ---- Room model (mirrors backend/roombuilder/geometry/room.py; all lengths integer mm) ----
+
+export interface Point {
+  x: number
+  y: number
+}
+
+export interface Wall {
+  id: string
+  start: Point
+  thickness: number
+}
+
+export interface Door {
+  id: string
+  wall_id: string
+  offset: number
+  width: number
+  height: number
+  hinge: 'start' | 'end'
+  swing: 'in' | 'out'
+}
+
+export interface Window {
+  id: string
+  wall_id: string
+  offset: number
+  width: number
+  sill_height: number
+  height: number
+}
+
+export interface CeilingSlope {
+  id: string
+  wall_id: string
+  knee_height: number
+  angle_deg: number
+}
+
+export interface Beam {
+  id: string
+  start: Point
+  end: Point
+  width: number
+  drop: number
+}
+
+export type FloorMaterial = 'wood' | 'tile' | 'carpet' | 'concrete' | 'other'
+
+export interface Surfaces {
+  wall_color: string
+  floor_material: FloorMaterial
+  floor_color: string
+  ceiling_color: string
+}
+
+export interface Diagonal {
+  id: string
+  a: string
+  b: string
+  length: number
+}
+
+export interface Room {
+  walls: Wall[]
+  ceiling_height: number
+  doors: Door[]
+  windows: Window[]
+  slopes: CeilingSlope[]
+  beams: Beam[]
+  surfaces: Surfaces
+  wall_measurements: Record<string, number>
+  diagonals: Diagonal[]
+  closure_wall_id: string | null
+}
+
+export interface Project {
+  schema_version: 1
+  id: string
+  name: string
+  room: Room
+  created_at: string
+  updated_at: string
+}
+
+export interface ProjectSummary {
+  id: string
+  name: string
+  updated_at: string | null
+  error: string | null
+}
+
+export interface RoomIssue {
+  code: string
+  message: string
+  element_id: string | null
+}
+
+export interface WallDescriptor {
+  wall_id: string
+  length: number
+  has_door: boolean
+  has_window: boolean
+  is_longest: boolean
+}
+
+export interface ValidateResult {
+  room: Room
+  issues: RoomIssue[]
+  walls: WallDescriptor[]
+}
+
+export interface Residual {
+  ref_id: string
+  kind: 'wall' | 'diagonal'
+  measured: number
+  actual: number
+  delta: number
+}
+
+export interface ReconcileResult {
+  room: Room
+  gap_mm: number
+  residuals: Residual[]
+}
+
+export interface Zone {
+  kind: string
+  element_id: string
+  polygon: Point[]
+  max_height: number | null
+}
+
+export interface DerivedResult {
+  keepout: Zone[]
+  keeplow: Zone[]
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t10/frontend/src/pages/ProjectList.tsx head-t10/frontend/src/pages/ProjectList.tsx
--- base-t10/frontend/src/pages/ProjectList.tsx	2026-11-22 20:10:00
+++ head-t10/frontend/src/pages/ProjectList.tsx	1969-12-31 19:00:00
@@ -1,3 +0,0 @@
-export default function ProjectList() {
-  return <h1>Projects</h1>
-}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t10/frontend/src/projects/ProjectList.tsx head-t10/frontend/src/projects/ProjectList.tsx
--- base-t10/frontend/src/projects/ProjectList.tsx	1969-12-31 19:00:00
+++ head-t10/frontend/src/projects/ProjectList.tsx	2026-11-22 20:28:31
@@ -0,0 +1,72 @@
+import { useCallback, useEffect, useState } from 'react'
+import { Link, useNavigate } from 'react-router-dom'
+import { api, ApiError } from '../api/client'
+import type { Project, ProjectSummary } from '../api/types'
+
+const message = (e: unknown) => (e instanceof ApiError ? e.detail : String(e))
+
+export default function ProjectList() {
+  const navigate = useNavigate()
+  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
+  const [error, setError] = useState<string | null>(null)
+
+  const refresh = useCallback(async () => {
+    try {
+      setProjects(await api.get<ProjectSummary[]>('/api/projects'))
+      setError(null)
+    } catch (e) {
+      setError(message(e))
+    }
+  }, [])
+
+  useEffect(() => {
+    void refresh()
+  }, [refresh])
+
+  async function create() {
+    const name = window.prompt('Project name')?.trim()
+    if (!name) return
+    try {
+      const p = await api.post<Project>('/api/projects', { name })
+      navigate(`/project/${p.id}`)
+    } catch (e) {
+      setError(message(e))
+    }
+  }
+
+  async function remove(p: ProjectSummary) {
+    if (!window.confirm(`Delete project "${p.name}"? This cannot be undone.`)) return
+    try {
+      await api.del(`/api/projects/${p.id}`)
+      await refresh()
+    } catch (e) {
+      setError(message(e))
+    }
+  }
+
+  return (
+    <section>
+      <h1>Projects</h1>
+      <button onClick={() => void create()}>New project</button>
+      {error && <p role="alert">{error}</p>}
+      {projects?.length === 0 && <p>No projects yet.</p>}
+      <ul>
+        {projects?.map((p) => (
+          <li key={p.id}>
+            {p.error ? (
+              <span>
+                {p.name || p.id} <em role="alert">can't be opened: {p.error}</em>
+              </span>
+            ) : (
+              <Link to={`/project/${p.id}`}>{p.name}</Link>
+            )}{' '}
+            {p.updated_at && !p.error && <small>{new Date(p.updated_at).toLocaleString()}</small>}{' '}
+            <button onClick={() => void remove(p)} aria-label={`Delete ${p.name || p.id}`}>
+              Delete
+            </button>
+          </li>
+        ))}
+      </ul>
+    </section>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t10/frontend/src/room/geometry.test.ts head-t10/frontend/src/room/geometry.test.ts
--- base-t10/frontend/src/room/geometry.test.ts	1969-12-31 19:00:00
+++ head-t10/frontend/src/room/geometry.test.ts	2026-11-22 20:28:34
@@ -0,0 +1,57 @@
+import { describe, expect, it } from 'vitest'
+import cases from '../../../shared/fixtures/height_cases.json'
+import { heightAt, rectangleRoom, snapPoint, wallLength, wallSegment } from './geometry'
+import type { Room } from '../api/types'
+
+describe('rectangleRoom', () => {
+  it('matches the backend default', () => {
+    const r = rectangleRoom(4000, 3000)
+    expect(r.walls.map((w) => [w.id, w.start.x, w.start.y, w.thickness])).toEqual([
+      ['w1', 0, 0, 100],
+      ['w2', 4000, 0, 100],
+      ['w3', 4000, 3000, 100],
+      ['w4', 0, 3000, 100],
+    ])
+    expect(r.ceiling_height).toBe(2500)
+    expect(r.doors).toEqual([])
+    expect(r.surfaces.wall_color).toBe('#F2F0EB')
+  })
+})
+
+describe('wall helpers', () => {
+  const r = rectangleRoom(4000, 3000)
+  it('wallLength / wallSegment wrap around', () => {
+    expect(wallLength(r, 'w1')).toBe(4000)
+    expect(wallLength(r, 'w4')).toBe(3000)
+    expect(wallSegment(r, 'w4')).toEqual([{ x: 0, y: 3000 }, { x: 0, y: 0 }])
+  })
+  it('throws on unknown wall', () => {
+    expect(() => wallLength(r, 'nope')).toThrow()
+  })
+})
+
+describe('snapPoint', () => {
+  const on = { angleSnap: true, gridMm: 10 }
+  it('snaps near-horizontal to horizontal', () => {
+    expect(snapPoint({ x: 1000, y: 0 }, { x: 2000, y: 30 }, on)).toEqual({ x: 2000, y: 0 })
+  })
+  it('snaps near-diagonal to 45 degrees', () => {
+    const p = snapPoint({ x: 0, y: 0 }, { x: 1000, y: 980 }, on)
+    expect(p.x).toBe(p.y)
+  })
+  it('without angle snap only rounds to the grid', () => {
+    expect(snapPoint({ x: 0, y: 0 }, { x: 1003, y: 487 }, { angleSnap: false, gridMm: 10 })).toEqual({ x: 1000, y: 490 })
+  })
+  it('returns the previous point for a zero-length move', () => {
+    expect(snapPoint({ x: 5, y: 5 }, { x: 5, y: 5 }, on)).toEqual({ x: 5, y: 5 })
+  })
+})
+
+describe('heightAt fixtures', () => {
+  for (const c of cases as { name: string; room: unknown; x: number; y: number; expected: number }[]) {
+    it(c.name, () => {
+      const room = { doors: [], windows: [], slopes: [], beams: [], ...(c.room as object) } as unknown as Room
+      expect(Math.abs(heightAt(room, c.x, c.y) - c.expected)).toBeLessThanOrEqual(0.5)
+    })
+  }
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t10/frontend/src/room/geometry.ts head-t10/frontend/src/room/geometry.ts
--- base-t10/frontend/src/room/geometry.ts	1969-12-31 19:00:00
+++ head-t10/frontend/src/room/geometry.ts	2026-11-22 20:27:57
@@ -0,0 +1,108 @@
+import type { Point, Room } from '../api/types'
+
+function wallIndex(room: Room, wallId: string): number {
+  const i = room.walls.findIndex((w) => w.id === wallId)
+  if (i < 0) throw new Error(`Unknown wall ${wallId}`)
+  return i
+}
+
+/** Wall i runs from walls[i].start to walls[(i+1) % n].start. */
+export function wallSegment(room: Room, wallId: string): [Point, Point] {
+  const i = wallIndex(room, wallId)
+  return [room.walls[i].start, room.walls[(i + 1) % room.walls.length].start]
+}
+
+export function wallLength(room: Room, wallId: string): number {
+  const [a, b] = wallSegment(room, wallId)
+  return Math.hypot(b.x - a.x, b.y - a.y)
+}
+
+/** Same ids, order and defaults as the backend's new-project room. */
+export function rectangleRoom(widthMm: number, lengthMm: number): Room {
+  const corners: [number, number][] = [
+    [0, 0],
+    [widthMm, 0],
+    [widthMm, lengthMm],
+    [0, lengthMm],
+  ]
+  return {
+    walls: corners.map(([x, y], i) => ({ id: `w${i + 1}`, start: { x, y }, thickness: 100 })),
+    ceiling_height: 2500,
+    doors: [],
+    windows: [],
+    slopes: [],
+    beams: [],
+    surfaces: {
+      wall_color: '#F2F0EB',
+      floor_material: 'wood',
+      floor_color: '#B08B5E',
+      ceiling_color: '#FFFFFF',
+    },
+    wall_measurements: {},
+    diagonals: [],
+    closure_wall_id: null,
+  }
+}
+
+const roundTo = (v: number, step: number) => (step > 0 ? Math.round(v / step) * step : Math.round(v))
+
+/**
+ * Snap a drawn point. With angleSnap the segment prev->raw is forced to the nearest
+ * multiple of 45 degrees (length kept); axis-aligned results keep the other coordinate
+ * exactly. Always rounds to the grid.
+ */
+export function snapPoint(
+  prev: Point,
+  raw: Point,
+  opts: { angleSnap: boolean; gridMm: number },
+): Point {
+  if (!opts.angleSnap) return { x: roundTo(raw.x, opts.gridMm), y: roundTo(raw.y, opts.gridMm) }
+  const dx = raw.x - prev.x
+  const dy = raw.y - prev.y
+  const len = Math.hypot(dx, dy)
+  if (len === 0) return { ...prev }
+  const k = Math.round(Math.atan2(dy, dx) / (Math.PI / 4))
+  const sx = Math.sign(Math.round(Math.cos((k * Math.PI) / 4) * 1e6))
+  const sy = Math.sign(Math.round(Math.sin((k * Math.PI) / 4) * 1e6))
+  if (sx !== 0 && sy !== 0) {
+    const c = roundTo(len / Math.SQRT2, opts.gridMm)
+    return { x: prev.x + sx * c, y: prev.y + sy * c }
+  }
+  if (sy === 0) return { x: roundTo(prev.x + sx * len, opts.gridMm), y: prev.y }
+  return { x: prev.x, y: roundTo(prev.y + sy * len, opts.gridMm) }
+}
+
+function distToSegment(px: number, py: number, a: Point, b: Point): number {
+  const dx = b.x - a.x
+  const dy = b.y - a.y
+  const len2 = dx * dx + dy * dy
+  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2))
+  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
+}
+
+/** Port of backend height_at (counter-clockwise room). */
+export function heightAt(room: Room, x: number, y: number): number {
+  let h = room.ceiling_height
+  const n = room.walls.length
+  for (const s of room.slopes) {
+    const i = room.walls.findIndex((w) => w.id === s.wall_id)
+    if (i < 0) continue
+    const a = room.walls[i].start
+    const b = room.walls[(i + 1) % n].start
+    const length = Math.hypot(b.x - a.x, b.y - a.y)
+    if (length === 0) continue
+    const ux = (b.x - a.x) / length
+    const uy = (b.y - a.y) / length
+    const t = (x - a.x) * ux + (y - a.y) * uy
+    let d = (x - a.x) * -uy + (y - a.y) * ux
+    if (t < 0 || t > length || d < -1) continue
+    d = Math.max(0, d)
+    h = Math.min(h, s.knee_height + d * Math.tan((s.angle_deg * Math.PI) / 180))
+  }
+  for (const b of room.beams) {
+    if (distToSegment(x, y, b.start, b.end) <= b.width / 2) {
+      h = Math.min(h, room.ceiling_height - b.drop)
+    }
+  }
+  return h
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t10/frontend/src/room/store.test.ts head-t10/frontend/src/room/store.test.ts
--- base-t10/frontend/src/room/store.test.ts	1969-12-31 19:00:00
+++ head-t10/frontend/src/room/store.test.ts	2026-11-22 20:28:22
@@ -0,0 +1,112 @@
+import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
+import { ApiError } from '../api/client'
+import type { Project, Room } from '../api/types'
+import { rectangleRoom } from './geometry'
+
+const h = vi.hoisted(() => ({
+  get: vi.fn(),
+  put: vi.fn(),
+  post: vi.fn(),
+  del: vi.fn(),
+}))
+vi.mock('../api/client', async (orig) => ({ ...(await orig<object>()), api: h }))
+
+import { useRoomStore } from './store'
+
+const sketch0 = rectangleRoom(4000, 3000)
+const project = (room: Room): Project => ({
+  schema_version: 1, id: 'p1', name: 'P', room, created_at: 'x', updated_at: 'x',
+})
+const exactOf = (room: Room): Room => ({ ...room, ceiling_height: 2222 }) // marker: differs from sketch
+
+function wireBackend(delays: Record<number, number> = {}) {
+  h.get.mockImplementation(async (path: string) => {
+    if (path.startsWith('/api/projects/')) return project(sketch0)
+    if (path === '/api/settings') return { units: 'cm' }
+    throw new Error(path)
+  })
+  h.put.mockImplementation(async (_p: string, body: { room: Room }) => project(body.room))
+  h.post.mockImplementation(async (path: string, body: { room: Room }) => {
+    const wait = delays[body.room.ceiling_height] ?? 0
+    if (wait) await new Promise((r) => setTimeout(r, wait))
+    if (path === '/api/rooms/validate') return { room: body.room, issues: [{ code: 'c', message: 'm', element_id: null }], walls: [] }
+    if (path === '/api/rooms/reconcile') return { room: exactOf(body.room), gap_mm: 35, residuals: [] }
+    if (path === '/api/rooms/derived') return { keepout: [], keeplow: [] }
+    throw new Error(path)
+  })
+}
+
+beforeEach(() => {
+  vi.useFakeTimers()
+  Object.values(h).forEach((m) => m.mockReset())
+  useRoomStore.getState().reset()
+})
+afterEach(() => vi.useRealTimers())
+
+describe('room store', () => {
+  it('sketch is saved, exact is display only', async () => {
+    wireBackend()
+    await useRoomStore.getState().load('p1')
+    const edited = { ...sketch0, ceiling_height: 2600 }
+    useRoomStore.getState().setRoom(edited)
+    await vi.advanceTimersByTimeAsync(150)
+    const s = useRoomStore.getState()
+    expect(s.exact?.ceiling_height).toBe(2222)
+    expect(s.project?.room.ceiling_height).toBe(2600) // reconcile output not fed back
+    expect(s.gapMm).toBe(35)
+    expect(s.issues).toHaveLength(1)
+    await vi.advanceTimersByTimeAsync(500)
+    expect(h.put).toHaveBeenCalledTimes(1)
+    expect(h.put.mock.calls[0][1].room.ceiling_height).toBe(2600)
+  })
+
+  it('adopts the orientation-normalized sketch from validate', async () => {
+    wireBackend()
+    await useRoomStore.getState().load('p1')
+    const flipped = { ...sketch0, walls: [...sketch0.walls].reverse() }
+    const normalized = { ...sketch0, ceiling_height: 2501 }
+    h.post.mockImplementationOnce(async () => ({ room: normalized, issues: [], walls: [] }))
+    useRoomStore.getState().setRoom(flipped)
+    await vi.advanceTimersByTimeAsync(150)
+    expect(useRoomStore.getState().project?.room).toEqual(normalized)
+  })
+
+  it('a slow older response does not overwrite a newer edit', async () => {
+    wireBackend({ 2600: 400 })
+    await useRoomStore.getState().load('p1')
+    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2600 })
+    await vi.advanceTimersByTimeAsync(150) // older compute in flight (slow)
+    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2700 })
+    await vi.advanceTimersByTimeAsync(2000)
+    const s = useRoomStore.getState()
+    expect(s.project?.room.ceiling_height).toBe(2700)
+    expect(s.exact?.ceiling_height).toBe(2222)
+    expect(s.exact).toEqual(exactOf({ ...sketch0, ceiling_height: 2700 }))
+  })
+
+  it('409 on save blocks and stops autosaving', async () => {
+    wireBackend()
+    await useRoomStore.getState().load('p1')
+    h.put.mockRejectedValue(new ApiError(409, 'newer file'))
+    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2600 })
+    await vi.advanceTimersByTimeAsync(700)
+    expect(useRoomStore.getState().blockedReason).toBe('newer file')
+    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2700 })
+    await vi.advanceTimersByTimeAsync(2000)
+    expect(h.put).toHaveBeenCalledTimes(1)
+  })
+
+  it('never autosaves a project that failed to load', async () => {
+    wireBackend()
+    h.get.mockImplementation(async (p: string) => {
+      if (p === '/api/settings') return { units: 'cm' }
+      throw new ApiError(409, 'unreadable')
+    })
+    await useRoomStore.getState().load('p1')
+    expect(useRoomStore.getState().blockedReason).toBe('unreadable')
+    useRoomStore.getState().setRoom(sketch0)
+    await vi.advanceTimersByTimeAsync(2000)
+    expect(h.put).not.toHaveBeenCalled()
+    expect(useRoomStore.getState().project).toBeNull()
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t10/frontend/src/room/store.ts head-t10/frontend/src/room/store.ts
--- base-t10/frontend/src/room/store.ts	1969-12-31 19:00:00
+++ head-t10/frontend/src/room/store.ts	2026-11-22 20:28:22
@@ -0,0 +1,166 @@
+import { create } from 'zustand'
+import { api, ApiError } from '../api/client'
+import type {
+  AppSettings, DerivedResult, Project, ReconcileResult, Residual, Room, RoomIssue,
+  Units, ValidateResult, WallDescriptor, Zone,
+} from '../api/types'
+
+export type Selection = { kind: string; id: string } | null
+
+const COMPUTE_DEBOUNCE_MS = 150
+const AUTOSAVE_MS = 500
+
+interface RoomState {
+  /** project.room is the SKETCH: what is drawn/dragged plus measurements. It is what gets saved. */
+  project: Project | null
+  /** Latest reconcile result, for display only. Never saved, never fed back into the sketch. */
+  exact: Room | null
+  issues: RoomIssue[]
+  wallInfo: WallDescriptor[]
+  residuals: Residual[]
+  gapMm: number
+  keepout: Zone[]
+  keeplow: Zone[]
+  selected: Selection
+  unit: Units
+  blockedReason: string | null
+  loadError: string | null
+  load: (id: string) => Promise<void>
+  setRoom: (room: Room) => void
+  select: (sel: Selection) => void
+  setUnit: (unit: Units) => void
+  save: () => Promise<void>
+  reset: () => void
+}
+
+const initial = {
+  project: null, exact: null, issues: [], wallInfo: [], residuals: [], gapMm: 0,
+  keepout: [], keeplow: [], selected: null, unit: 'cm' as Units,
+  blockedReason: null, loadError: null,
+}
+
+// Module-level plumbing (timers, sequence numbers) so stale work can be discarded.
+let computeSeq = 0
+let loadSeq = 0
+let computeTimer: ReturnType<typeof setTimeout> | undefined
+let saveTimer: ReturnType<typeof setTimeout> | undefined
+let saving = false
+let saveAgain = false
+
+function clearTimers() {
+  clearTimeout(computeTimer)
+  clearTimeout(saveTimer)
+}
+
+export const useRoomStore = create<RoomState>((set, get) => {
+  const canSave = () => {
+    const s = get()
+    return s.project !== null && s.blockedReason === null && s.loadError === null
+  }
+  const scheduleSave = () => {
+    clearTimeout(saveTimer)
+    if (!canSave()) return
+    saveTimer = setTimeout(() => void get().save(), AUTOSAVE_MS)
+  }
+
+  async function compute(seq: number, sketch: Room) {
+    try {
+      // 1. orientation: adopt validate's normalized sketch
+      const v1 = await api.post<ValidateResult>('/api/rooms/validate', { room: sketch })
+      if (seq !== computeSeq) return
+      const normalized = v1.room
+      if (JSON.stringify(normalized) !== JSON.stringify(sketch)) {
+        set((s) => (s.project ? { project: { ...s.project, room: normalized } } : {}))
+      }
+      // 2. reconcile the sketch (display only)
+      const rec = await api.post<ReconcileResult>('/api/rooms/reconcile', { room: normalized })
+      if (seq !== computeSeq) return
+      // 3. issues + derived zones on the exact room
+      const [v2, der] = await Promise.all([
+        api.post<ValidateResult>('/api/rooms/validate', { room: rec.room }),
+        api.post<DerivedResult>('/api/rooms/derived', { room: rec.room }),
+      ])
+      if (seq !== computeSeq) return
+      set({
+        exact: rec.room, gapMm: rec.gap_mm, residuals: rec.residuals,
+        issues: v2.issues, wallInfo: v2.walls, keepout: der.keepout, keeplow: der.keeplow,
+      })
+    } catch (e) {
+      console.error('room compute failed', e)
+    }
+  }
+
+  return {
+    ...initial,
+
+    reset: () => {
+      clearTimers()
+      computeSeq++
+      loadSeq++
+      saving = false
+      saveAgain = false
+      set({ ...initial })
+    },
+
+    load: async (id) => {
+      get().reset()
+      const seq = loadSeq
+      try {
+        const [project, settings] = await Promise.all([
+          api.get<Project>(`/api/projects/${id}`),
+          api.get<AppSettings>('/api/settings').catch(() => null),
+        ])
+        if (seq !== loadSeq) return
+        set({ project, ...(settings ? { unit: settings.units } : {}) })
+        get().setRoom(project.room)
+        clearTimeout(saveTimer) // loading alone is not an edit
+      } catch (e) {
+        if (seq !== loadSeq) return
+        const detail = e instanceof ApiError ? e.detail : String(e)
+        set({ loadError: detail, blockedReason: e instanceof ApiError && e.status === 409 ? detail : null })
+      }
+    },
+
+    setRoom: (room) => {
+      const s = get()
+      if (!s.project) return
+      set({ project: { ...s.project, room } })
+      const seq = ++computeSeq
+      clearTimeout(computeTimer)
+      computeTimer = setTimeout(() => void compute(seq, room), COMPUTE_DEBOUNCE_MS)
+      scheduleSave()
+    },
+
+    select: (selected) => set({ selected }),
+    setUnit: (unit) => set({ unit }),
+
+    save: async () => {
+      clearTimeout(saveTimer)
+      if (!canSave()) return
+      if (saving) {
+        saveAgain = true
+        return
+      }
+      saving = true
+      try {
+        const p = get().project!
+        const saved = await api.put<Project>(`/api/projects/${p.id}`, { room: p.room })
+        // keep the local sketch; only take the server's timestamp
+        set((s) => (s.project?.id === saved.id ? { project: { ...s.project, updated_at: saved.updated_at } } : {}))
+      } catch (e) {
+        if (e instanceof ApiError && e.status === 409) {
+          set({ blockedReason: e.detail })
+          saveAgain = false
+        } else {
+          console.error('save failed', e)
+        }
+      } finally {
+        saving = false
+        if (saveAgain) {
+          saveAgain = false
+          scheduleSave()
+        }
+      }
+    },
+  }
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t10/frontend/src/room/units.test.ts head-t10/frontend/src/room/units.test.ts
--- base-t10/frontend/src/room/units.test.ts	1969-12-31 19:00:00
+++ head-t10/frontend/src/room/units.test.ts	2026-11-22 20:27:42
@@ -0,0 +1,50 @@
+import { describe, expect, it } from 'vitest'
+import { formatLength, LengthParseError, parseLength } from './units'
+
+describe('parseLength', () => {
+  it('uses the current unit when none is given', () => {
+    expect(parseLength('350', 'cm')).toBe(3500)
+    expect(parseLength('138', 'in')).toBe(3505)
+  })
+  it('accepts comma decimals and explicit units', () => {
+    expect(parseLength('3,5 m', 'cm')).toBe(3500)
+    expect(parseLength('35 cm', 'in')).toBe(350)
+    expect(parseLength('1200mm', 'in')).toBe(1200)
+  })
+  it('lets an explicit unit override the current one', () => {
+    expect(parseLength('3.5m', 'in')).toBe(3500)
+    expect(parseLength('138in', 'cm')).toBe(3505)
+  })
+  it('parses feet and inches', () => {
+    expect(parseLength('11\' 6"', 'cm')).toBe(3505)
+    expect(parseLength('11′ 6″', 'cm')).toBe(3505)
+    expect(parseLength('11ft 6in', 'cm')).toBe(3505)
+    expect(parseLength("11'", 'cm')).toBe(3353)
+    expect(parseLength('5.5ft', 'cm')).toBe(1676)
+    expect(parseLength('6"', 'cm')).toBe(152)
+  })
+  it('rejects garbage, empty, zero and negatives', () => {
+    for (const bad of ['abc', '', '  ', '-5', '0', '0 cm', '5 parsecs', '1.2.3', '12 cm 5']) {
+      expect(() => parseLength(bad, 'cm'), bad).toThrow(LengthParseError)
+    }
+  })
+})
+
+describe('formatLength', () => {
+  it('formats inches as feet and inches', () => {
+    expect(formatLength(3505, 'in')).toBe('11′ 6″')
+  })
+  it('formats cm with one decimal', () => {
+    expect(formatLength(3503, 'cm')).toBe('350.3 cm')
+    expect(formatLength(3500, 'cm')).toBe('350.0 cm')
+  })
+  it('rounds to the nearest eighth and uses fraction glyphs', () => {
+    expect(formatLength(3505 - 3, 'in')).toBe('11′ 5⅞″')
+    expect(formatLength(3505 + 3, 'in')).toBe('11′ 6⅛″')
+    expect(formatLength(3048, 'in')).toBe('10′ 0″')
+    expect(formatLength(254, 'in')).toBe('10″')
+  })
+  it('carries 11 7/8+ into the next foot', () => {
+    expect(formatLength(3657, 'in')).toBe('12′ 0″')
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t10/frontend/src/room/units.ts head-t10/frontend/src/room/units.ts
--- base-t10/frontend/src/room/units.ts	1969-12-31 19:00:00
+++ head-t10/frontend/src/room/units.ts	2026-11-22 20:27:57
@@ -0,0 +1,57 @@
+import type { Units } from '../api/types'
+
+export class LengthParseError extends Error {
+  constructor(message: string) {
+    super(message)
+    this.name = 'LengthParseError'
+  }
+}
+
+const MM_PER_INCH = 25.4
+const MM_PER_FOOT = 304.8
+const NUM = String.raw`(\d+(?:\.\d+)?|\.\d+)`
+const FEET_INCHES = new RegExp(String.raw`^${NUM}\s*(?:ft|'|′)\s*(?:${NUM}\s*(?:in|"|″)?)?$`)
+const SINGLE = new RegExp(String.raw`^${NUM}\s*(mm|cm|m|in|ft|"|″|'|′)?$`)
+
+const UNIT_MM: Record<string, number> = {
+  mm: 1,
+  cm: 10,
+  m: 1000,
+  in: MM_PER_INCH,
+  '"': MM_PER_INCH,
+  '″': MM_PER_INCH,
+  ft: MM_PER_FOOT,
+  "'": MM_PER_FOOT,
+  '′': MM_PER_FOOT,
+}
+
+/** Parse user text into integer mm. An explicit unit in the text overrides `unit`. */
+export function parseLength(text: string, unit: Units): number {
+  const s = text.trim().toLowerCase().replace(',', '.')
+  if (s === '') throw new LengthParseError('Enter a length')
+
+  let mm: number
+  const fi = FEET_INCHES.exec(s)
+  if (fi) {
+    mm = parseFloat(fi[1]) * MM_PER_FOOT + (fi[2] ? parseFloat(fi[2]) * MM_PER_INCH : 0)
+  } else {
+    const m = SINGLE.exec(s)
+    if (!m) throw new LengthParseError(`Can't read "${text.trim()}" as a length`)
+    mm = parseFloat(m[1]) * UNIT_MM[m[2] ?? (unit === 'cm' ? 'cm' : 'in')]
+  }
+  const out = Math.round(mm)
+  if (!Number.isFinite(out) || out <= 0) throw new LengthParseError('Length must be greater than zero')
+  return out
+}
+
+const FRACTIONS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞']
+
+export function formatLength(mm: number, unit: Units): string {
+  if (unit === 'cm') return `${(mm / 10).toFixed(1)} cm`
+  const sign = mm < 0 ? '-' : ''
+  const eighths = Math.round((Math.abs(mm) / MM_PER_INCH) * 8)
+  const feet = Math.floor(eighths / 96)
+  const rem = eighths % 96
+  const inches = `${Math.floor(rem / 8)}${FRACTIONS[rem % 8]}″`
+  return sign + (feet > 0 ? `${feet}′ ${inches}` : inches)
+}
