# Review package: base-t13 -> head-t13 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files frontend/src/App.css and frontend/src/App.css differ
Files frontend/src/room/ProjectPage.test.tsx and frontend/src/room/ProjectPage.test.tsx differ
Files frontend/src/room/ProjectPage.tsx and frontend/src/room/ProjectPage.tsx differ
Only in frontend/src/room: Room3D.tsx
Only in frontend/src/room: buildRoomMesh.test.ts
Only in frontend/src/room: buildRoomMesh.ts

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t13/frontend/src/App.css head-t13/frontend/src/App.css
--- base-t13/frontend/src/App.css	2026-11-22 21:10:48
+++ head-t13/frontend/src/App.css	2026-11-22 22:15:04
@@ -29,17 +29,20 @@
 .form-error { color: #dc2626; }
 .form-warning { color: #b45309; }
 .badge { margin-left: 0.5rem; padding: 0 0.4rem; border-radius: 4px; background: #22c55e33; font-size: 0.8em; }
 button[aria-pressed='true'] { font-weight: bold; outline: 2px solid currentColor; }
 
 .project-page { display: grid; gap: 0.6rem; }
 .toolbar { display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; }
 .project-layout { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 18rem; gap: 0.6rem; height: 70vh; }
 .plan-editor { width: 100%; height: 100%; border: 1px solid #8884; border-radius: 6px; background: #8881; user-select: none; }
 .plan-empty { display: grid; place-items: center; }
-.view3d-placeholder { display: grid; place-items: center; border: 1px dashed #8886; border-radius: 6px; opacity: 0.6; }
+.view3d { position: relative; min-width: 0; min-height: 0; border: 1px solid #8884; border-radius: 6px; overflow: hidden; background: #8881; }
+.view3d-bar { position: absolute; top: 0.4rem; left: 0.5rem; z-index: 1; display: flex; gap: 0.8rem; align-items: center; font-size: 0.85rem; }
+.view3d-bar label { display: flex; gap: 0.3rem; align-items: center; }
+.view3d-msg { padding: 2.2rem 0.8rem 0.8rem; opacity: 0.7; }
 .side-panels { overflow: auto; display: grid; gap: 0.8rem; align-content: start; }
 .side-panels label { display: grid; gap: 0.2rem; margin-bottom: 0.4rem; }
 .blocked-banner { background: #dc2626; color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; }
 .warn-banner { background: #f59e0b33; border: 1px solid #f59e0b; padding: 0.5rem 0.8rem; border-radius: 6px; }
 .closure-banner { background: #f59e0b22; border: 1px solid #f59e0b; padding: 0.5rem 0.8rem; border-radius: 6px; }
 .closure-banner p { margin: 0 0 0.4rem; }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t13/frontend/src/room/ProjectPage.test.tsx head-t13/frontend/src/room/ProjectPage.test.tsx
--- base-t13/frontend/src/room/ProjectPage.test.tsx	2026-11-22 21:11:01
+++ head-t13/frontend/src/room/ProjectPage.test.tsx	2026-11-22 22:15:20
@@ -1,19 +1,21 @@
 import { afterEach, describe, expect, it, vi } from 'vitest'
 import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
 import { MemoryRouter, Route, Routes } from 'react-router-dom'
 import { ApiError } from '../api/client'
 import type { Project, Room } from '../api/types'
 import { rectangleRoom } from './geometry'
 
 const h = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), del: vi.fn() }))
 vi.mock('../api/client', async (orig) => ({ ...(await orig<object>()), api: h }))
+// The real view needs WebGL; the page test only checks that it is placed.
+vi.mock('./Room3D', () => ({ default: () => <div>3D view</div> }))
 
 import ProjectPage from './ProjectPage'
 import { useRoomStore } from './store'
 
 const room = rectangleRoom(4000, 3000)
 const project: Project = { schema_version: 1, id: 'p1', name: 'Test room', room, created_at: 'x', updated_at: 'x' }
 
 function wire(gap = 32) {
   h.get.mockImplementation(async (p: string) => (p === '/api/settings' ? { units: 'cm' } : project))
   h.put.mockImplementation(async (_p: string, b: { room: Room }) => ({ ...project, room: b.room }))
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t13/frontend/src/room/ProjectPage.tsx head-t13/frontend/src/room/ProjectPage.tsx
--- base-t13/frontend/src/room/ProjectPage.tsx	2026-11-22 22:09:56
+++ head-t13/frontend/src/room/ProjectPage.tsx	2026-11-22 22:15:04
@@ -1,24 +1,27 @@
-import { useEffect, useState } from 'react'
+import { lazy, Suspense, useEffect, useState } from 'react'
 import { useParams } from 'react-router-dom'
 import ClosureBanner from './ClosureBanner'
 import DiagonalPanel from './panels/DiagonalPanel'
 import CeilingPanel from './panels/CeilingPanel'
 import OpeningsPanel from './panels/OpeningsPanel'
 import SurfacesPanel from './panels/SurfacesPanel'
 import WallPanel from './panels/WallPanel'
 import PlanEditor, { type Tool } from './PlanEditor'
 import { rectangleRoom } from './geometry'
 import { areAdjacent, hasContent, roomFromCorners } from './roomEdit'
 import { useRoomStore } from './store'
 import { LengthParseError, parseLength } from './units'
 
+// Loaded on demand so three.js stays out of the main bundle.
+const Room3D = lazy(() => import('./Room3D'))
+
 export default function ProjectPage() {
   const { id } = useParams()
   const s = useRoomStore()
   const [tool, setTool] = useState<Tool>('select')
   const [picked, setPicked] = useState<string[]>([])
   const [showRect, setShowRect] = useState(false)
   const [w, setW] = useState('')
   const [l, setL] = useState('')
   const [fitSignal, setFitSignal] = useState(0)
   const [diagMsg, setDiagMsg] = useState<string | null>(null)
@@ -112,21 +115,23 @@
           fitSignal={fitSignal}
           onCornerPicked={(cid) => {
             if (picked.length === 1 && areAdjacent(sketch, picked[0], cid)) {
               setDiagMsg('Those corners share a wall. Pick two corners that are not next to each other.')
               return
             }
             setDiagMsg(null)
             setPicked((p) => (p.length >= 2 || p.includes(cid) ? p : [...p, cid]))
           }}
         />
-        <div className="view3d-placeholder">3D view</div>
+        <Suspense fallback={<div className="view3d"><div className="view3d-bar"><span>3D view</span></div></div>}>
+          <Room3D />
+        </Suspense>
         <aside className="side-panels">
           <WallPanel />
           <OpeningsPanel />
           <DiagonalPanel active={tool === 'diagonal'} picked={picked} message={diagMsg} onStart={() => changeTool('diagonal')} onDone={() => changeTool('select')} />
           {s.issues.length > 0 && (
             <section>
               <h3>Issues</h3>
               <ul>{s.issues.map((i, k) => <li key={k}>{i.message}</li>)}</ul>
             </section>
           )}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t13/frontend/src/room/Room3D.tsx head-t13/frontend/src/room/Room3D.tsx
--- base-t13/frontend/src/room/Room3D.tsx	1969-12-31 19:00:00
+++ head-t13/frontend/src/room/Room3D.tsx	2026-11-22 22:15:04
@@ -0,0 +1,117 @@
+import { Component, useEffect, useMemo, useState, type ReactNode } from 'react'
+import { Canvas } from '@react-three/fiber'
+import { OrbitControls } from '@react-three/drei'
+import { BufferAttribute, BufferGeometry, DoubleSide, FrontSide } from 'three'
+import type { Room } from '../api/types'
+import { buildRoomMesh, type MeshData } from './buildRoomMesh'
+import { useRoomStore } from './store'
+
+function toGeometry(m: MeshData): BufferGeometry {
+  const g = new BufferGeometry()
+  g.setAttribute('position', new BufferAttribute(m.positions, 3))
+  g.setIndex(new BufferAttribute(m.indices, 1))
+  g.computeVertexNormals()
+  return g
+}
+
+function Scene({ room, showCeiling }: { room: Room; showCeiling: boolean }) {
+  const mesh = useMemo(() => buildRoomMesh(room), [room])
+  const geo = useMemo(
+    () => ({
+      floor: toGeometry(mesh.floor),
+      ceiling: toGeometry(mesh.ceiling),
+      walls: mesh.walls.map((w) => ({ id: w.wallId, g: toGeometry(w) })),
+    }),
+    [mesh],
+  )
+  useEffect(
+    () => () => [geo.floor, geo.ceiling, ...geo.walls.map((w) => w.g)].forEach((g) => g.dispose()),
+    [geo],
+  )
+  const s = room.surfaces
+  return (
+    <>
+      <ambientLight intensity={0.65} />
+      <directionalLight position={[6, 12, 8]} intensity={0.9} />
+      <mesh geometry={geo.floor}>
+        <meshStandardMaterial color={s.floor_color} side={FrontSide} flatShading />
+      </mesh>
+      {/* Wall faces point into the room, so walls nearest the camera are culled (dollhouse view). */}
+      {geo.walls.map((w) => (
+        <mesh key={w.id} geometry={w.g}>
+          <meshStandardMaterial color={s.wall_color} side={FrontSide} flatShading />
+        </mesh>
+      ))}
+      {showCeiling && (
+        <mesh geometry={geo.ceiling}>
+          <meshStandardMaterial color={s.ceiling_color} side={DoubleSide} flatShading />
+        </mesh>
+      )}
+      {mesh.beams.map((b, k) => (
+        <mesh key={k} position={b.center} rotation={[0, b.rotationY, 0]}>
+          <boxGeometry args={b.size} />
+          <meshStandardMaterial color={s.ceiling_color} flatShading />
+        </mesh>
+      ))}
+    </>
+  )
+}
+
+/** Keeps the rest of the page usable if WebGL is unavailable. */
+class GlBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
+  state = { failed: false }
+  static getDerivedStateFromError() {
+    return { failed: true }
+  }
+  render() {
+    return this.state.failed ? <p className="view3d-msg">The 3D view could not start (WebGL unavailable).</p> : this.props.children
+  }
+}
+
+/** Initial camera framing the room from above one corner; fixed afterwards so edits don't move it. */
+function initialView(room: Room) {
+  const xs = room.walls.map((w) => w.start.x / 1000)
+  const ys = room.walls.map((w) => w.start.y / 1000)
+  const [x0, x1] = xs.length ? [Math.min(...xs), Math.max(...xs)] : [0, 0]
+  const [y0, y1] = ys.length ? [Math.min(...ys), Math.max(...ys)] : [0, 0]
+  const h = room.ceiling_height / 1000
+  const span = Math.max(x1 - x0, y1 - y0, 2)
+  const target: [number, number, number] = [(x0 + x1) / 2, h / 3, -(y0 + y1) / 2]
+  const position: [number, number, number] = [target[0] + span * 0.8, h + span * 1.1, target[2] + span * 1.2]
+  return { target, position }
+}
+
+function View3DFrame({ children }: { children?: ReactNode }) {
+  return (
+    <div className="view3d">
+      <div className="view3d-bar"><span>3D view</span></div>
+      {children}
+    </div>
+  )
+}
+
+export default function Room3D() {
+  const room = useRoomStore((s) => s.exact ?? s.project?.room ?? null)
+  const [showCeiling, setShowCeiling] = useState(false)
+  const [view] = useState(() => (room ? initialView(room) : null))
+  if (!room || !view) return <View3DFrame />
+  if (typeof ResizeObserver === 'undefined') {
+    return <View3DFrame><p className="view3d-msg">The 3D view needs a newer browser.</p></View3DFrame>
+  }
+  return (
+    <div className="view3d">
+      <div className="view3d-bar">
+        <span>3D view</span>
+        <label>
+          <input type="checkbox" checked={showCeiling} onChange={(e) => setShowCeiling(e.target.checked)} /> Show ceiling
+        </label>
+      </div>
+      <GlBoundary>
+        <Canvas camera={{ position: view.position, fov: 45, near: 0.05, far: 500 }}>
+          <Scene room={room} showCeiling={showCeiling} />
+          <OrbitControls target={view.target} makeDefault />
+        </Canvas>
+      </GlBoundary>
+    </div>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t13/frontend/src/room/buildRoomMesh.test.ts head-t13/frontend/src/room/buildRoomMesh.test.ts
--- base-t13/frontend/src/room/buildRoomMesh.test.ts	1969-12-31 19:00:00
+++ head-t13/frontend/src/room/buildRoomMesh.test.ts	2026-11-22 22:12:41
@@ -0,0 +1,98 @@
+import { describe, expect, it } from 'vitest'
+import type { Room } from '../api/types'
+import { buildRoomMesh } from './buildRoomMesh'
+import { heightAt, rectangleRoom } from './geometry'
+
+type Tri = [number, number, number][]
+
+function triangles(positions: Float32Array, indices: Uint32Array): Tri[] {
+  const out: Tri[] = []
+  const v = (i: number): [number, number, number] => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]]
+  for (let k = 0; k < indices.length; k += 3) out.push([v(indices[k]), v(indices[k + 1]), v(indices[k + 2])])
+  return out
+}
+
+function area([a, b, c]: Tri): number {
+  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
+  const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
+  return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2
+}
+
+/** Area of the wall's triangles lying in the interior face plane z = 0 (w1 runs along plan y = 0). */
+function w1InteriorArea(room: Room): number {
+  const w1 = buildRoomMesh(room).walls.find((w) => w.wallId === 'w1')!
+  return triangles(w1.positions, w1.indices)
+    .filter((t) => t.every((p) => Math.abs(p[2]) < 1e-6))
+    .reduce((s, t) => s + area(t), 0)
+}
+
+function sloped(): Room {
+  const r = rectangleRoom(4000, 3000)
+  r.slopes = [{ id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 45 }]
+  return r
+}
+
+describe('buildRoomMesh', () => {
+  it('floor area matches polygon', () => {
+    const { floor } = buildRoomMesh(rectangleRoom(4000, 3000))
+    const total = triangles(floor.positions, floor.indices).reduce((s, t) => s + area(t), 0)
+    expect(Math.abs(total - 12.0)).toBeLessThan(0.001)
+  })
+
+  it('wall count equals walls', () => {
+    const r = rectangleRoom(4000, 3000)
+    expect(buildRoomMesh(r).walls.map((w) => w.wallId)).toEqual(r.walls.map((w) => w.id))
+  })
+
+  it('door makes a hole', () => {
+    const plain = rectangleRoom(4000, 3000)
+    const withDoor = rectangleRoom(4000, 3000)
+    withDoor.doors = [{ id: 'd1', wall_id: 'w1', offset: 1000, width: 800, height: 2000, hinge: 'start', swing: 'in' }]
+    const before = w1InteriorArea(plain)
+    expect(Math.abs(before - 10.0)).toBeLessThan(0.001)
+    const reduction = before - w1InteriorArea(withDoor)
+    expect(Math.abs(reduction - 0.8 * 2.0)).toBeLessThan(0.016)
+  })
+
+  it('wall top follows slope', () => {
+    const r = sloped()
+    const mesh = buildRoomMesh(r)
+    const n = r.walls.length
+    for (const wm of mesh.walls) {
+      const i = r.walls.findIndex((w) => w.id === wm.wallId)
+      const a = r.walls[i].start
+      const b = r.walls[(i + 1) % n].start
+      const len = Math.hypot(b.x - a.x, b.y - a.y)
+      const tops: number[] = []
+      for (let k = 0; k < wm.positions.length; k += 3) {
+        const x = wm.positions[k] * 1000
+        const y = wm.positions[k + 1]
+        const py = -wm.positions[k + 2] * 1000
+        const dist = Math.abs((x - a.x) * (b.y - a.y) - (py - a.y) * (b.x - a.x)) / len
+        if (dist > 0.01 || y < 1e-6) continue // only the top edge of the interior face
+        expect(y).toBeCloseTo(heightAt(r, x, py) / 1000, 3)
+        tops.push(y)
+      }
+      expect(tops.length).toBeGreaterThan(0)
+      if (wm.wallId === 'w1') tops.forEach((y) => expect(y).toBeCloseTo(1.0, 3))
+      if (wm.wallId === 'w3') tops.forEach((y) => expect(y).toBeCloseTo(Math.min(2.5, 1.0 + 3.0), 3))
+    }
+  })
+
+  it('ceiling vertices match heightAt', () => {
+    const r = sloped()
+    r.beams = [{ id: 'b1', start: { x: 0, y: 2000 }, end: { x: 4000, y: 2000 }, width: 200, drop: 300 }]
+    const { ceiling } = buildRoomMesh(r)
+    const count = ceiling.positions.length / 3
+    expect(count).toBeGreaterThanOrEqual(17 * 13) // subdivided on the 250 mm grid
+    for (let k = 0; k < ceiling.positions.length; k += 3) {
+      const x = ceiling.positions[k] * 1000
+      const py = -ceiling.positions[k + 2] * 1000
+      expect(Math.abs(ceiling.positions[k + 1] - heightAt(r, x, py) / 1000)).toBeLessThan(0.001)
+    }
+    const projected = triangles(ceiling.positions, ceiling.indices)
+      .map((t) => t.map((p) => [p[0], 0, p[2]] as [number, number, number]) as Tri)
+      .reduce((s, t) => s + area(t), 0)
+    expect(Math.abs(projected - 12.0)).toBeLessThan(0.001)
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t13/frontend/src/room/buildRoomMesh.ts head-t13/frontend/src/room/buildRoomMesh.ts
--- base-t13/frontend/src/room/buildRoomMesh.ts	1969-12-31 19:00:00
+++ head-t13/frontend/src/room/buildRoomMesh.ts	2026-11-22 22:13:52
@@ -0,0 +1,237 @@
+import { ShapeUtils, Vector2 } from 'three'
+import type { Point, Room } from '../api/types'
+import { heightAt } from './geometry'
+
+/**
+ * Pure (no WebGL) mesh data for the 3D view. Meters, y up: plan (x, y) at height h
+ * maps to three (x/1000, h/1000, -y/1000).
+ */
+export interface MeshData {
+  positions: Float32Array
+  indices: Uint32Array
+}
+export interface WallMesh extends MeshData {
+  wallId: string
+}
+/** A box: `size` is [length along the beam, drop, width] on the box's local x, y, z axes. */
+export interface BeamBox {
+  center: [number, number, number]
+  size: [number, number, number]
+  rotationY: number
+}
+export interface RoomMesh {
+  floor: MeshData
+  walls: WallMesh[]
+  ceiling: MeshData
+  beams: BeamBox[]
+}
+
+type V3 = [number, number, number]
+const UP: V3 = [0, 1, 0]
+const DOWN: V3 = [0, -1, 0]
+const DEFAULT_GRID_MM = 250
+
+const toThree = (x: number, y: number, h: number): V3 => [x / 1000, h / 1000, -y / 1000]
+/** A horizontal plan direction as a three.js direction. */
+const planDir = (dx: number, dy: number): V3 => [dx, 0, -dy]
+
+/** Collects triangles, winding each one so its normal points along `facing`. */
+class Builder {
+  private pos: number[] = []
+  private idx: number[] = []
+  private keys = new Map<string, number>()
+
+  vertex(p: V3): number {
+    this.pos.push(p[0], p[1], p[2])
+    return this.pos.length / 3 - 1
+  }
+
+  /** Reuses a vertex already added under the same key. */
+  shared(key: string, make: () => V3): number {
+    let i = this.keys.get(key)
+    if (i === undefined) this.keys.set(key, (i = this.vertex(make())))
+    return i
+  }
+
+  tri(a: number, b: number, c: number, facing: V3) {
+    const p = this.pos
+    const u = [p[3 * b] - p[3 * a], p[3 * b + 1] - p[3 * a + 1], p[3 * b + 2] - p[3 * a + 2]]
+    const w = [p[3 * c] - p[3 * a], p[3 * c + 1] - p[3 * a + 1], p[3 * c + 2] - p[3 * a + 2]]
+    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
+    const dot = n[0] * facing[0] + n[1] * facing[1] + n[2] * facing[2]
+    if (dot < 0) this.idx.push(a, c, b)
+    else this.idx.push(a, b, c)
+  }
+
+  done(): MeshData {
+    return { positions: new Float32Array(this.pos), indices: new Uint32Array(this.idx) }
+  }
+}
+
+const empty = (): MeshData => ({ positions: new Float32Array(0), indices: new Uint32Array(0) })
+
+function buildFloor(poly: Point[]): MeshData {
+  const b = new Builder()
+  const ids = poly.map((p) => b.vertex(toThree(p.x, p.y, 0)))
+  const faces = ShapeUtils.triangulateShape(poly.map((p) => new Vector2(p.x, p.y)), [])
+  for (const [i, j, k] of faces) b.tri(ids[i], ids[j], ids[k], UP)
+  return b.done()
+}
+
+interface Rect { u0: number; u1: number; v0: number; v1: number }
+
+/**
+ * Wall i as a closed slab: the interior face (on the polygon edge) extruded outward by the
+ * thickness. Wall-local 2D: u along the wall (0..len), v up. Doors are notches in the outline,
+ * windows are holes. Both vertical faces wind to face the room, so from outside the nearest
+ * walls are back-facing and disappear (dollhouse view).
+ */
+function buildWall(room: Room, i: number, grid: number): WallMesh | null {
+  const n = room.walls.length
+  const wall = room.walls[i]
+  const a = wall.start
+  const end = room.walls[(i + 1) % n].start
+  const len = Math.hypot(end.x - a.x, end.y - a.y)
+  if (len < 2) return null
+  const dx = (end.x - a.x) / len
+  const dy = (end.y - a.y) / len
+  const [ox, oy] = [dy, -dx] // outward = right-hand side of travel (CCW polygon)
+  const t = Math.max(1, wall.thickness)
+
+  const us: number[] = []
+  for (let u = 0; u < len - 0.5; u += grid) us.push(u)
+  us.push(len)
+  const tops = us.map((u) => Math.max(1, heightAt(room, a.x + u * dx, a.y + u * dy)))
+  const topAt = (u: number) => {
+    const k = Math.min(us.length - 2, Math.max(0, us.findIndex((x) => x > u) - 1))
+    const f = (u - us[k]) / (us[k + 1] - us[k])
+    return tops[k] + f * (tops[k + 1] - tops[k])
+  }
+  const minTop = (u0: number, u1: number) =>
+    Math.min(topAt(u0), topAt(u1), ...tops.filter((_, k) => us[k] > u0 && us[k] < u1))
+
+  // Openings, clamped inside the wall; anything invalid or overlapping is skipped.
+  const accepted: Rect[] = []
+  const fit = (offset: number, width: number, v0: number, v1: number): Rect | null => {
+    const u0 = Math.min(Math.max(offset, 1), len - 1)
+    const u1 = Math.min(Math.max(offset + width, 1), len - 1)
+    if (u1 - u0 < 1) return null
+    const r = { u0, u1, v0, v1: Math.min(v1, minTop(u0, u1) - 1) }
+    if (r.v1 - r.v0 < 1) return null
+    const clash = accepted.some((o) => r.u0 < o.u1 + 1 && r.u1 > o.u0 - 1 && r.v0 < o.v1 + 1 && r.v1 > o.v0 - 1)
+    if (clash) return null
+    accepted.push(r)
+    return r
+  }
+  const doors = room.doors
+    .filter((d) => d.wall_id === wall.id)
+    .sort((p, q) => p.offset - q.offset)
+    .map((d) => fit(d.offset, d.width, 0, d.height))
+    .filter((r): r is Rect => r !== null)
+    .sort((p, q) => p.u0 - q.u0)
+  const windows = room.windows
+    .filter((w) => w.wall_id === wall.id)
+    .map((w) => fit(w.offset, w.width, Math.max(1, w.sill_height), w.sill_height + w.height))
+    .filter((r): r is Rect => r !== null)
+
+  const contour: Vector2[] = [new Vector2(0, 0)] // counter-clockwise
+  for (const d of doors) contour.push(new Vector2(d.u0, 0), new Vector2(d.u0, d.v1), new Vector2(d.u1, d.v1), new Vector2(d.u1, 0))
+  contour.push(new Vector2(len, 0))
+  for (let k = us.length - 1; k >= 0; k--) contour.push(new Vector2(us[k], tops[k]))
+  const holes = windows.map((r) => [
+    new Vector2(r.u0, r.v0), new Vector2(r.u0, r.v1), new Vector2(r.u1, r.v1), new Vector2(r.u1, r.v0),
+  ]) // clockwise
+  const loops = [contour, ...holes]
+
+  const b = new Builder()
+  const at = (p: Vector2, w: number) => b.vertex(toThree(a.x + p.x * dx + w * ox, a.y + p.x * dy + w * oy, p.y))
+  const inward = planDir(-ox, -oy)
+  const faces = ShapeUtils.triangulateShape(contour.slice(), holes.map((h) => h.slice()))
+  const flat = loops.flat()
+  for (const w of [0, t]) {
+    const ids = flat.map((p) => at(p, w))
+    for (const [x, y, z] of faces) b.tri(ids[x], ids[y], ids[z], inward)
+  }
+  // Edges (top, bottom, ends, reveals): each faces away from the wall material.
+  const along = planDir(dx, dy)
+  for (const loop of loops) {
+    for (let k = 0; k < loop.length; k++) {
+      const p = loop[k]
+      const q = loop[(k + 1) % loop.length]
+      const [nu, nv] = [q.y - p.y, -(q.x - p.x)]
+      const facing: V3 = [nu * along[0], nv, nu * along[2]]
+      const p0 = at(p, 0), q0 = at(q, 0), q1 = at(q, t), p1 = at(p, t)
+      b.tri(p0, q0, q1, facing)
+      b.tri(p0, q1, p1, facing)
+    }
+  }
+  return { wallId: wall.id, ...b.done() }
+}
+
+/** Sutherland–Hodgman clip of a polygon against one axis-aligned half-plane. */
+function clip(poly: Point[], axis: 'x' | 'y', limit: number, keepBelow: boolean): Point[] {
+  const inside = (p: Point) => (keepBelow ? p[axis] <= limit : p[axis] >= limit)
+  const out: Point[] = []
+  for (let k = 0; k < poly.length; k++) {
+    const p = poly[k]
+    const q = poly[(k + 1) % poly.length]
+    if (inside(p)) out.push(p)
+    if (inside(p) !== inside(q)) {
+      const f = (limit - p[axis]) / (q[axis] - p[axis])
+      out.push({ x: p.x + f * (q.x - p.x), y: p.y + f * (q.y - p.y) })
+    }
+  }
+  return out
+}
+
+/**
+ * The floor polygon cut into grid cells, each piece triangulated, every vertex at heightAt.
+ * Pieces in neighbouring cells share their boundary vertices, so the surface has no cracks.
+ */
+function buildCeiling(room: Room, poly: Point[], grid: number): MeshData {
+  const b = new Builder()
+  const xs = poly.map((p) => p.x)
+  const ys = poly.map((p) => p.y)
+  const vertex = (p: Point) =>
+    b.shared(`${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`, () => toThree(p.x, p.y, heightAt(room, p.x, p.y)))
+  for (let x0 = Math.floor(Math.min(...xs) / grid) * grid; x0 < Math.max(...xs); x0 += grid) {
+    for (let y0 = Math.floor(Math.min(...ys) / grid) * grid; y0 < Math.max(...ys); y0 += grid) {
+      let piece = clip(poly, 'x', x0, false)
+      piece = clip(piece, 'x', x0 + grid, true)
+      piece = clip(piece, 'y', y0, false)
+      piece = clip(piece, 'y', y0 + grid, true)
+      piece = piece.filter((p, k) => {
+        const q = piece[(k + 1) % piece.length]
+        return Math.abs(p.x - q.x) > 1e-6 || Math.abs(p.y - q.y) > 1e-6
+      })
+      if (piece.length < 3) continue
+      const pts = piece.map((p) => new Vector2(p.x, p.y))
+      if (Math.abs(ShapeUtils.area(pts)) < 1e-3) continue
+      const ids = piece.map(vertex)
+      for (const [i, j, k] of ShapeUtils.triangulateShape(pts, [])) b.tri(ids[i], ids[j], ids[k], DOWN)
+    }
+  }
+  return b.done()
+}
+
+function buildBeams(room: Room): BeamBox[] {
+  return room.beams
+    .filter((bm) => bm.drop > 0 && bm.width > 0 && Math.hypot(bm.end.x - bm.start.x, bm.end.y - bm.start.y) > 0)
+    .map((bm) => {
+      const dx = bm.end.x - bm.start.x
+      const dy = bm.end.y - bm.start.y
+      return {
+        center: toThree((bm.start.x + bm.end.x) / 2, (bm.start.y + bm.end.y) / 2, room.ceiling_height - bm.drop / 2),
+        size: [Math.hypot(dx, dy) / 1000, bm.drop / 1000, bm.width / 1000],
+        rotationY: Math.atan2(dy, dx),
+      }
+    })
+}
+
+export function buildRoomMesh(room: Room, opts: { ceilingGridMm?: number } = {}): RoomMesh {
+  const grid = opts.ceilingGridMm && opts.ceilingGridMm > 0 ? opts.ceilingGridMm : DEFAULT_GRID_MM
+  const poly = room.walls.map((w) => w.start)
+  if (poly.length < 3) return { floor: empty(), walls: [], ceiling: empty(), beams: [] }
+  const walls = room.walls.map((_, i) => buildWall(room, i, grid)).filter((w): w is WallMesh => w !== null)
+  return { floor: buildFloor(poly), walls, ceiling: buildCeiling(room, poly, grid), beams: buildBeams(room) }
+}
