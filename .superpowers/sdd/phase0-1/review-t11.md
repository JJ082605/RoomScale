# Review package: base-t11 -> head-t11 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files frontend/src/App.css and frontend/src/App.css differ
Files frontend/src/App.tsx and frontend/src/App.tsx differ
Only in frontend/src: pages
Only in frontend/src/room: ClosureBanner.test.tsx
Only in frontend/src/room: ClosureBanner.tsx
Only in frontend/src/room: PlanEditor.tsx
Only in frontend/src/room: ProjectPage.test.tsx
Only in frontend/src/room: ProjectPage.tsx
Only in frontend/src/room: panels
Only in frontend/src/room: planView.ts
Only in frontend/src/room: roomEdit.test.ts
Only in frontend/src/room: roomEdit.ts

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/App.css head-t11/frontend/src/App.css
--- base-t11/frontend/src/App.css	2026-11-22 20:14:43
+++ head-t11/frontend/src/App.css	2026-11-22 21:10:48
@@ -23,10 +23,23 @@
 .provider-list { list-style: none; padding: 0; }
 .provider-list > li { padding: 0.5rem 0; border-bottom: 1px solid #8884; }
 .provider-form { display: grid; gap: 0.5rem; max-width: 28rem; }
 .provider-form label { display: grid; gap: 0.2rem; }
 .provider-form label.inline { display: flex; gap: 0.4rem; align-items: center; }
 .form-actions { display: flex; gap: 0.5rem; margin: 0.3rem 0; }
 .form-error { color: #dc2626; }
 .form-warning { color: #b45309; }
 .badge { margin-left: 0.5rem; padding: 0 0.4rem; border-radius: 4px; background: #22c55e33; font-size: 0.8em; }
 button[aria-pressed='true'] { font-weight: bold; outline: 2px solid currentColor; }
+
+.project-page { display: grid; gap: 0.6rem; }
+.toolbar { display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; }
+.project-layout { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 18rem; gap: 0.6rem; height: 70vh; }
+.plan-editor { width: 100%; height: 100%; border: 1px solid #8884; border-radius: 6px; background: #8881; user-select: none; }
+.plan-empty { display: grid; place-items: center; }
+.view3d-placeholder { display: grid; place-items: center; border: 1px dashed #8886; border-radius: 6px; opacity: 0.6; }
+.side-panels { overflow: auto; display: grid; gap: 0.8rem; align-content: start; }
+.side-panels label { display: grid; gap: 0.2rem; margin-bottom: 0.4rem; }
+.blocked-banner { background: #dc2626; color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; }
+.warn-banner { background: #f59e0b33; border: 1px solid #f59e0b; padding: 0.5rem 0.8rem; border-radius: 6px; }
+.closure-banner { background: #f59e0b22; border: 1px solid #f59e0b; padding: 0.5rem 0.8rem; border-radius: 6px; }
+.closure-banner p { margin: 0 0 0.4rem; }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/App.tsx head-t11/frontend/src/App.tsx
--- base-t11/frontend/src/App.tsx	2026-11-22 20:28:31
+++ head-t11/frontend/src/App.tsx	2026-11-22 21:10:51
@@ -1,15 +1,15 @@
 import { useEffect, useState } from 'react'
 import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
 import { api } from './api/client'
 import ProjectList from './projects/ProjectList'
-import ProjectPage from './pages/ProjectPage'
+import ProjectPage from './room/ProjectPage'
 import SettingsPage from './settings/SettingsPage'
 import './App.css'
 
 function HealthDot() {
   const [ok, setOk] = useState(false)
   useEffect(() => {
     let cancelled = false
     const check = () =>
       api
         .get<{ ok: boolean }>('/api/health')
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/pages/ProjectPage.tsx head-t11/frontend/src/pages/ProjectPage.tsx
--- base-t11/frontend/src/pages/ProjectPage.tsx	2026-11-22 20:10:00
+++ head-t11/frontend/src/pages/ProjectPage.tsx	1969-12-31 19:00:00
@@ -1,6 +0,0 @@
-import { useParams } from 'react-router-dom'
-
-export default function ProjectPage() {
-  const { id } = useParams()
-  return <h1>Project {id}</h1>
-}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/room/ClosureBanner.test.tsx head-t11/frontend/src/room/ClosureBanner.test.tsx
--- base-t11/frontend/src/room/ClosureBanner.test.tsx	1969-12-31 19:00:00
+++ head-t11/frontend/src/room/ClosureBanner.test.tsx	2026-11-22 20:36:26
@@ -0,0 +1,42 @@
+import { afterEach, describe, expect, it } from 'vitest'
+import { cleanup, render, screen } from '@testing-library/react'
+import ClosureBanner from './ClosureBanner'
+import type { Residual } from '../api/types'
+
+const noop = () => {}
+const wallIds = ['w1', 'w2', 'w3', 'w4']
+const props = { wallIds, onChooseAbsorb: noop, onAddDiagonal: noop }
+const res = (ref_id: string, delta: number): Residual => ({
+  ref_id, kind: 'wall', measured: 4000, actual: 4000 + delta, delta,
+})
+
+describe('ClosureBanner', () => {
+  afterEach(cleanup)
+
+  it('hidden when gap below 0.5mm', () => {
+    const { container } = render(<ClosureBanner {...props} gapMm={0.4} residuals={[]} unit="cm" />)
+    expect(container.innerHTML).toBe('')
+  })
+
+  it('shows gap formatted in cm', () => {
+    render(<ClosureBanner {...props} gapMm={32} residuals={[]} unit="cm" />)
+    expect(screen.getByText(/don't meet by 3\.2 cm/)).toBeTruthy()
+    expect(screen.getByRole('button', { name: 'Choose which wall absorbs it' })).toBeTruthy()
+    expect(screen.getByRole('button', { name: 'Add a diagonal measurement' })).toBeTruthy()
+  })
+
+  it('shows gap in inches when unit is in', () => {
+    render(<ClosureBanner {...props} gapMm={32} residuals={[]} unit="in" />)
+    expect(screen.getByText(/don't meet by 1¼″/)).toBeTruthy()
+  })
+
+  it('lists residuals at or above 5mm only', () => {
+    render(
+      <ClosureBanner {...props} gapMm={32} unit="cm"
+        residuals={[res('w1', 4.9), res('w2', -5), res('w3', 12)]} />,
+    )
+    expect(screen.queryByText(/Wall 1:/)).toBeNull()
+    expect(screen.getByText('Wall 2: tape 400.0 cm, drawing 399.5 cm')).toBeTruthy()
+    expect(screen.getByText(/Wall 3: tape 400\.0 cm, drawing 401\.2 cm/)).toBeTruthy()
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/room/ClosureBanner.tsx head-t11/frontend/src/room/ClosureBanner.tsx
--- base-t11/frontend/src/room/ClosureBanner.tsx	1969-12-31 19:00:00
+++ head-t11/frontend/src/room/ClosureBanner.tsx	2026-11-22 20:36:26
@@ -0,0 +1,40 @@
+import type { Residual, Units } from '../api/types'
+import { formatLength } from './units'
+
+interface Props {
+  gapMm: number
+  residuals: Residual[]
+  unit: Units
+  /** Wall ids in array order; used to number walls for the user. */
+  wallIds: string[]
+  onChooseAbsorb: () => void
+  onAddDiagonal: () => void
+}
+
+export default function ClosureBanner({ gapMm, residuals, unit, wallIds, onChooseAbsorb, onAddDiagonal }: Props) {
+  if (gapMm < 0.5) return null
+  const big = residuals.filter((r) => Math.abs(r.delta) >= 5)
+  const label = (r: Residual) => {
+    if (r.kind === 'diagonal') return 'Diagonal'
+    const i = wallIds.indexOf(r.ref_id)
+    return i >= 0 ? `Wall ${i + 1}` : `Wall ${r.ref_id}`
+  }
+  return (
+    <div className="closure-banner" role="status">
+      <p>The walls don't meet by {formatLength(gapMm, unit)}.</p>
+      <div className="form-actions">
+        <button onClick={onChooseAbsorb}>Choose which wall absorbs it</button>
+        <button onClick={onAddDiagonal}>Add a diagonal measurement</button>
+      </div>
+      {big.length > 0 && (
+        <ul>
+          {big.map((r) => (
+            <li key={r.ref_id}>
+              {label(r)}: tape {formatLength(r.measured, unit)}, drawing {formatLength(r.actual, unit)}
+            </li>
+          ))}
+        </ul>
+      )}
+    </div>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/room/PlanEditor.tsx head-t11/frontend/src/room/PlanEditor.tsx
--- base-t11/frontend/src/room/PlanEditor.tsx	1969-12-31 19:00:00
+++ head-t11/frontend/src/room/PlanEditor.tsx	2026-11-22 20:59:51
@@ -0,0 +1,391 @@
+import { useEffect, useMemo, useRef, useState } from 'react'
+import type { Point, Room } from '../api/types'
+import { snapPoint, wallLength } from './geometry'
+import { fitView, hitCorner, hitWall, toScreen, toWorld, wallFrame, zoomAt, type View } from './planView'
+import { insertCorner, moveCorner, removeCorner, roomFromCorners } from './roomEdit'
+import { useRoomStore } from './store'
+import { formatLength } from './units'
+
+export type Tool = 'select' | 'draw' | 'absorb' | 'diagonal'
+
+interface Props {
+  tool: Tool
+  onToolChange: (t: Tool) => void
+  /** Corners (wall ids) picked so far by the diagonal tool. */
+  diagPicked: string[]
+  onCornerPicked: (wallId: string) => void
+}
+
+const GRID_MM = 10
+const SLOPE_BAND_MM = 400
+const RED = '#dc2626'
+const poly = (pts: Point[]) => pts.map((p) => `${p.x},${p.y}`).join(' ')
+
+export default function PlanEditor({ tool, onToolChange, diagPicked, onCornerPicked }: Props) {
+  const project = useRoomStore((s) => s.project)
+  const exact = useRoomStore((s) => s.exact)
+  const issues = useRoomStore((s) => s.issues)
+  const keepout = useRoomStore((s) => s.keepout)
+  const keeplow = useRoomStore((s) => s.keeplow)
+  const selected = useRoomStore((s) => s.selected)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const select = useRoomStore((s) => s.select)
+
+  const sketch = project?.room ?? null
+  const room: Room | null = exact ?? sketch
+  const svgRef = useRef<SVGSVGElement>(null)
+  const [view, setView] = useState<View>({ tx: 400, ty: 300, s: 0.1 })
+  const [drawPts, setDrawPts] = useState<Point[]>([])
+  const [cursor, setCursor] = useState<Point | null>(null)
+  const [drag, setDrag] = useState<{ id: string; to: Point } | null>(null)
+  const panRef = useRef<{ x: number; y: number; view: View } | null>(null)
+  const fitted = useRef<string | null>(null)
+
+  const size = () => {
+    const r = svgRef.current?.getBoundingClientRect()
+    return { w: r && r.width > 0 ? r.width : 800, h: r && r.height > 0 ? r.height : 600 }
+  }
+  const fit = (r: Room) => {
+    const { w, h } = size()
+    setView(fitView(r.walls.map((x) => x.start), w, h))
+  }
+
+  // scale to fit once per project
+  useEffect(() => {
+    if (project && room && fitted.current !== project.id) {
+      fitted.current = project.id
+      fit(room)
+    }
+  })
+
+  // wheel zoom (needs a non-passive listener to prevent page scroll)
+  useEffect(() => {
+    const el = svgRef.current
+    if (!el) return
+    const onWheel = (e: WheelEvent) => {
+      e.preventDefault()
+      const r = el.getBoundingClientRect()
+      setView((v) => zoomAt(v, e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.15 : 1 / 1.15))
+    }
+    el.addEventListener('wheel', onWheel, { passive: false })
+    return () => el.removeEventListener('wheel', onWheel)
+  }, [project !== null])
+
+  // leaving draw mode (any way) clears the in-progress shape; Esc cancels
+  useEffect(() => {
+    if (tool !== 'draw') {
+      setDrawPts([])
+      setCursor(null)
+    }
+  }, [tool])
+  useEffect(() => {
+    const onKey = (e: KeyboardEvent) => {
+      const tag = (e.target as HTMLElement | null)?.tagName
+      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
+      if (e.key === 'Escape') {
+        setDrawPts([])
+        setCursor(null)
+        setDrag(null)
+        if (tool !== 'select') onToolChange('select')
+      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected?.kind === 'corner' && sketch) {
+        setRoom(removeCorner(sketch, selected.id))
+        select(null)
+      }
+    }
+    window.addEventListener('keydown', onKey)
+    return () => window.removeEventListener('keydown', onKey)
+  }, [tool, selected, sketch, onToolChange, setRoom, select])
+
+  const issueIds = useMemo(() => new Set(issues.map((i) => i.element_id).filter(Boolean) as string[]), [issues])
+
+  if (!sketch || !room) return <div className="plan-editor plan-empty">Loading…</div>
+
+  const local = (e: { clientX: number; clientY: number }) => {
+    const r = svgRef.current!.getBoundingClientRect()
+    return { x: e.clientX - r.left, y: e.clientY - r.top }
+  }
+  const worldOf = (e: { clientX: number; clientY: number }) => {
+    const p = local(e)
+    return toWorld(view, p.x, p.y)
+  }
+  /** Snapped world point for the cursor, relative to `prev` when given. */
+  const snapped = (e: { clientX: number; clientY: number; shiftKey: boolean }, prev: Point | null) => {
+    const raw = worldOf(e)
+    return prev
+      ? snapPoint(prev, raw, { angleSnap: !e.shiftKey, gridMm: GRID_MM })
+      : { x: Math.round(raw.x / GRID_MM) * GRID_MM, y: Math.round(raw.y / GRID_MM) * GRID_MM }
+  }
+
+  const n = room.walls.length
+  const S = (p: Point) => toScreen(view, p)
+  const wallEnds = (i: number): [Point, Point] => [room.walls[i].start, room.walls[(i + 1) % n].start]
+
+  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
+    const p = local(e)
+    if (tool === 'draw') {
+      const w = snapped(e, drawPts.length ? drawPts[drawPts.length - 1] : null)
+      if (drawPts.length >= 3) {
+        const f = S(drawPts[0])
+        if (Math.hypot(f.x - p.x, f.y - p.y) <= 12) {
+          setRoom(roomFromCorners(sketch, drawPts))
+          setDrawPts([])
+          setCursor(null)
+          onToolChange('select')
+          select(null)
+          return
+        }
+      }
+      setDrawPts([...drawPts, w])
+      return
+    }
+    const corner = hitCorner(room, view, p.x, p.y)
+    if (tool === 'diagonal') {
+      if (corner) onCornerPicked(corner)
+      return
+    }
+    if (tool === 'absorb') {
+      const wall = hitWall(room, view, p.x, p.y, 14)
+      if (wall) {
+        setRoom({ ...sketch, closure_wall_id: wall })
+        select({ kind: 'wall', id: wall })
+        onToolChange('select')
+      }
+      return
+    }
+    if (corner) {
+      select({ kind: 'corner', id: corner })
+      const start = room.walls.find((w) => w.id === corner)!.start
+      setDrag({ id: corner, to: start })
+      svgRef.current!.setPointerCapture?.(e.pointerId)
+      return
+    }
+    const wall = hitWall(room, view, p.x, p.y)
+    if (wall) {
+      select({ kind: 'wall', id: wall })
+      return
+    }
+    select(null)
+    panRef.current = { x: e.clientX, y: e.clientY, view }
+    svgRef.current!.setPointerCapture?.(e.pointerId)
+  }
+
+  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
+    if (panRef.current) {
+      const { x, y, view: v0 } = panRef.current
+      setView({ ...v0, tx: v0.tx + e.clientX - x, ty: v0.ty + e.clientY - y })
+    } else if (drag) {
+      const i = sketch.walls.findIndex((w) => w.id === drag.id)
+      const prev = sketch.walls[(i + sketch.walls.length - 1) % sketch.walls.length].start
+      const to = snapped(e, prev)
+      setDrag({ id: drag.id, to })
+      setRoom(moveCorner(sketch, drag.id, to))
+    } else if (tool === 'draw') {
+      setCursor(snapped(e, drawPts.length ? drawPts[drawPts.length - 1] : null))
+    }
+  }
+
+  const endPointer = () => {
+    panRef.current = null
+    setDrag(null)
+  }
+
+  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
+    if (tool !== 'select') return
+    const p = local(e)
+    if (hitCorner(room, view, p.x, p.y)) return
+    const wall = hitWall(room, view, p.x, p.y)
+    if (wall) setRoom(insertCorner(sketch, wall))
+  }
+
+  const isSel = (kind: string, id: string) => selected?.kind === kind && selected.id === id
+  const stroke = (kind: string, id: string, base: string) =>
+    issueIds.has(id) ? RED : isSel(kind, id) ? '#2563eb' : base
+  const cursorStyle = tool === 'draw' || tool === 'diagonal' ? 'crosshair' : tool === 'absorb' ? 'pointer' : 'default'
+
+  const wallById = (id: string) => room.walls.findIndex((w) => w.id === id)
+  /** Point at `offset` mm along a wall, with its frame. */
+  const along = (wallId: string, offset: number) => {
+    const i = wallById(wallId)
+    if (i < 0) return null
+    const [a, b] = wallEnds(i)
+    const f = wallFrame(a, b)
+    return { a, b, f, p: { x: a.x + f.ux * offset, y: a.y + f.uy * offset }, t: room.walls[i].thickness }
+  }
+
+  return (
+    <svg
+      ref={svgRef}
+      className="plan-editor"
+      data-testid="plan-editor"
+      style={{ cursor: cursorStyle, touchAction: 'none' }}
+      onPointerDown={onPointerDown}
+      onPointerMove={onPointerMove}
+      onPointerUp={endPointer}
+      onPointerCancel={endPointer}
+      onDoubleClick={onDoubleClick}
+    >
+      <defs>
+        <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
+          <line x1="0" y1="0" x2="0" y2="8" stroke="#92400e" strokeWidth="2" />
+        </pattern>
+      </defs>
+
+      {keepout.map((z, i) => (
+        <polygon key={`ko${i}`} points={poly(z.polygon.map(S))} fill="#ef4444" fillOpacity={0.15} />
+      ))}
+      {keeplow.map((z, i) => (
+        <polygon key={`kl${i}`} points={poly(z.polygon.map(S))} fill="#3b82f6" fillOpacity={0.15} />
+      ))}
+
+      {/* floor */}
+      <polygon points={poly(room.walls.map((w) => S(w.start)))} fill="#8881" stroke="none" />
+
+      {/* slopes: hatched band along the sloped wall */}
+      {room.slopes.map((sl) => {
+        const w = along(sl.wall_id, 0)
+        if (!w) return null
+        const d = { x: w.f.inn.x * SLOPE_BAND_MM, y: w.f.inn.y * SLOPE_BAND_MM }
+        const pts = [w.a, w.b, { x: w.b.x + d.x, y: w.b.y + d.y }, { x: w.a.x + d.x, y: w.a.y + d.y }]
+        return (
+          <polygon key={sl.id} points={poly(pts.map(S))} fill="url(#hatch)" fillOpacity={0.6}
+            stroke={stroke('slope', sl.id, '#92400e')} strokeWidth={issueIds.has(sl.id) || isSel('slope', sl.id) ? 2 : 1}
+            onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'slope', id: sl.id }) } }} />
+        )
+      })}
+
+      {/* walls, thickness outward */}
+      {room.walls.map((w, i) => {
+        const [a, b] = wallEnds(i)
+        const f = wallFrame(a, b)
+        const t = w.thickness
+        const o = { x: f.out.x * t, y: f.out.y * t }
+        const quad = [a, b, { x: b.x + o.x, y: b.y + o.y }, { x: a.x + o.x, y: a.y + o.y }]
+        const closure = sketch.closure_wall_id === w.id
+        const hot = tool === 'absorb'
+        return (
+          <g key={w.id}>
+            <polygon points={poly(quad.map(S))}
+              fill={issueIds.has(w.id) ? RED : isSel('wall', w.id) ? '#2563eb' : hot ? '#f59e0b' : closure ? '#a78bfa' : '#6b7280'}
+              fillOpacity={0.85} stroke="none" />
+          </g>
+        )
+      })}
+
+      {/* doors */}
+      {room.doors.map((d) => {
+        const w = along(d.wall_id, d.offset)
+        if (!w) return null
+        const end = { x: w.p.x + w.f.ux * d.width, y: w.p.y + w.f.uy * d.width }
+        const hinge = d.hinge === 'start' ? w.p : end
+        const closed = d.hinge === 'start' ? end : w.p
+        const dir = d.swing === 'in' ? w.f.inn : w.f.out
+        const open = { x: hinge.x + dir.x * d.width, y: hinge.y + dir.y * d.width }
+        const [H, C, O] = [S(hinge), S(closed), S(open)]
+        const cross = (C.x - H.x) * (O.y - H.y) - (C.y - H.y) * (O.x - H.x)
+        const r = d.width * view.s
+        const col = stroke('door', d.id, '#374151')
+        return (
+          <g key={d.id} stroke={col} fill="none" strokeWidth={isSel('door', d.id) || issueIds.has(d.id) ? 2.5 : 1.5}
+            onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'door', id: d.id }) } }}>
+            <line x1={S(w.p).x} y1={S(w.p).y} x2={S(end).x} y2={S(end).y} stroke="#f8fafc" strokeWidth={Math.max(3, w.t * view.s)} />
+            <line x1={H.x} y1={H.y} x2={O.x} y2={O.y} />
+            <path d={`M ${C.x} ${C.y} A ${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${O.x} ${O.y}`} strokeDasharray="4 3" />
+          </g>
+        )
+      })}
+
+      {/* windows: double line across the wall thickness */}
+      {room.windows.map((win) => {
+        const w = along(win.wall_id, win.offset)
+        if (!w) return null
+        const end = { x: w.p.x + w.f.ux * win.width, y: w.p.y + w.f.uy * win.width }
+        const col = stroke('window', win.id, '#0ea5e9')
+        const line = (k: number) => {
+          const o = { x: w.f.out.x * w.t * k, y: w.f.out.y * w.t * k }
+          const a = S({ x: w.p.x + o.x, y: w.p.y + o.y }), b = S({ x: end.x + o.x, y: end.y + o.y })
+          return <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={col} strokeWidth={2} />
+        }
+        return (
+          <g key={win.id} onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'window', id: win.id }) } }}>
+            {line(0.3)}{line(0.7)}
+          </g>
+        )
+      })}
+
+      {/* beams: dashed rectangles */}
+      {room.beams.map((b) => {
+        const f = wallFrame(b.start, b.end)
+        const h = b.width / 2
+        const pts = [
+          { x: b.start.x + f.out.x * h, y: b.start.y + f.out.y * h },
+          { x: b.end.x + f.out.x * h, y: b.end.y + f.out.y * h },
+          { x: b.end.x - f.out.x * h, y: b.end.y - f.out.y * h },
+          { x: b.start.x - f.out.x * h, y: b.start.y - f.out.y * h },
+        ]
+        return (
+          <polygon key={b.id} points={poly(pts.map(S))} fill="none" strokeDasharray="6 4"
+            stroke={stroke('beam', b.id, '#78350f')} strokeWidth={2}
+            onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'beam', id: b.id }) } }} />
+        )
+      })}
+
+      {/* diagonals */}
+      {room.diagonals.map((d) => {
+        const a = room.walls.find((w) => w.id === d.a)?.start
+        const b = room.walls.find((w) => w.id === d.b)?.start
+        if (!a || !b) return null
+        const A = S(a), B = S(b)
+        return (
+          <g key={d.id} stroke={stroke('diagonal', d.id, '#7c3aed')} strokeDasharray="2 4" strokeWidth={1.5}>
+            <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} />
+            <text x={(A.x + B.x) / 2} y={(A.y + B.y) / 2 - 4} fontSize={11} fill="#7c3aed" stroke="none" textAnchor="middle">
+              {formatLength(d.length, unit)} M
+            </text>
+          </g>
+        )
+      })}
+
+      {/* length labels */}
+      {room.walls.map((w, i) => {
+        const [a, b] = wallEnds(i)
+        const f = wallFrame(a, b)
+        const mid = S({ x: (a.x + b.x) / 2 + f.inn.x * 250, y: (a.y + b.y) / 2 + f.inn.y * 250 })
+        const measured = sketch.wall_measurements[w.id] !== undefined
+        return (
+          <text key={w.id} x={mid.x} y={mid.y} fontSize={12} textAnchor="middle" dominantBaseline="middle"
+            fill={issueIds.has(w.id) ? RED : 'currentColor'} style={{ pointerEvents: 'none' }}>
+            {formatLength(wallLength(room, w.id), unit)}
+            {measured && <tspan dx={4} fontSize={9} fontWeight="bold" fill="#16a34a">M</tspan>}
+          </text>
+        )
+      })}
+
+      {/* corner handles */}
+      {tool !== 'draw' && room.walls.map((w) => {
+        const p = S(drag?.id === w.id ? drag.to : w.start)
+        const picked = diagPicked.includes(w.id)
+        return (
+          <circle key={w.id} cx={p.x} cy={p.y} r={picked ? 7 : 5}
+            fill={picked ? '#7c3aed' : isSel('corner', w.id) ? '#2563eb' : '#fff'}
+            stroke="#374151" strokeWidth={1.5} />
+        )
+      })}
+
+      {/* draw preview */}
+      {tool === 'draw' && drawPts.length > 0 && (
+        <g stroke="#2563eb" strokeWidth={2} fill="none">
+          <polyline points={poly([...drawPts, ...(cursor ? [cursor] : [])].map(S))} />
+          {drawPts.map((p, i) => (
+            <circle key={i} cx={S(p).x} cy={S(p).y} r={i === 0 ? 7 : 4} fill="#fff" />
+          ))}
+          {cursor && drawPts.length > 0 && (
+            <text x={S(cursor).x + 10} y={S(cursor).y - 10} fontSize={12} fill="#2563eb" stroke="none">
+              {formatLength(Math.hypot(cursor.x - drawPts[drawPts.length - 1].x, cursor.y - drawPts[drawPts.length - 1].y), unit)}
+            </text>
+          )}
+        </g>
+      )}
+    </svg>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/room/ProjectPage.test.tsx head-t11/frontend/src/room/ProjectPage.test.tsx
--- base-t11/frontend/src/room/ProjectPage.test.tsx	1969-12-31 19:00:00
+++ head-t11/frontend/src/room/ProjectPage.test.tsx	2026-11-22 21:11:01
@@ -0,0 +1,70 @@
+import { afterEach, describe, expect, it, vi } from 'vitest'
+import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
+import { MemoryRouter, Route, Routes } from 'react-router-dom'
+import { ApiError } from '../api/client'
+import type { Project, Room } from '../api/types'
+import { rectangleRoom } from './geometry'
+
+const h = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), del: vi.fn() }))
+vi.mock('../api/client', async (orig) => ({ ...(await orig<object>()), api: h }))
+
+import ProjectPage from './ProjectPage'
+import { useRoomStore } from './store'
+
+const room = rectangleRoom(4000, 3000)
+const project: Project = { schema_version: 1, id: 'p1', name: 'Test room', room, created_at: 'x', updated_at: 'x' }
+
+function wire(gap = 32) {
+  h.get.mockImplementation(async (p: string) => (p === '/api/settings' ? { units: 'cm' } : project))
+  h.put.mockImplementation(async (_p: string, b: { room: Room }) => ({ ...project, room: b.room }))
+  h.post.mockImplementation(async (p: string, b: { room: Room }) => {
+    if (p.endsWith('/validate')) return { room: b.room, issues: [], walls: [] }
+    if (p.endsWith('/reconcile')) return { room: b.room, gap_mm: gap, residuals: [] }
+    return { keepout: [], keeplow: [] }
+  })
+}
+const mount = () =>
+  render(
+    <MemoryRouter initialEntries={['/project/p1']}>
+      <Routes><Route path="/project/:id" element={<ProjectPage />} /></Routes>
+    </MemoryRouter>,
+  )
+
+afterEach(() => { cleanup(); useRoomStore.getState().reset(); vi.clearAllMocks() })
+
+describe('ProjectPage', () => {
+  it('renders the plan, shows the closure banner, and resets on unmount', async () => {
+    wire()
+    const { unmount } = mount()
+    await screen.findByTestId('plan-editor')
+    await screen.findByText(/don't meet by 3\.2 cm/)
+    expect(screen.getByText('3D view')).toBeTruthy()
+    unmount()
+    expect(useRoomStore.getState().project).toBeNull()
+  })
+
+  it('shows the red banner when autosave is blocked', async () => {
+    wire()
+    mount()
+    await screen.findByTestId('plan-editor')
+    useRoomStore.setState({ blockedReason: 'Saved by a newer version' })
+    await screen.findByText(/Autosave stopped: Saved by a newer version/)
+  })
+
+  it('shows a load error', async () => {
+    h.get.mockRejectedValue(new ApiError(404, 'Project not found'))
+    mount()
+    await screen.findByText(/Could not open this project/)
+  })
+
+  it('typing a wall length writes wall_measurements on the sketch', async () => {
+    wire()
+    mount()
+    await screen.findByTestId('plan-editor')
+    useRoomStore.getState().select({ kind: 'wall', id: 'w4' })
+    const input = (await screen.findByLabelText(/Length \(tape measure\)/)) as HTMLInputElement
+    fireEvent.change(input, { target: { value: '303.2' } })
+    fireEvent.blur(input)
+    await waitFor(() => expect(useRoomStore.getState().project!.room.wall_measurements).toEqual({ w4: 3032 }))
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/room/ProjectPage.tsx head-t11/frontend/src/room/ProjectPage.tsx
--- base-t11/frontend/src/room/ProjectPage.tsx	1969-12-31 19:00:00
+++ head-t11/frontend/src/room/ProjectPage.tsx	2026-11-22 21:10:48
@@ -0,0 +1,120 @@
+import { useEffect, useState } from 'react'
+import { useParams } from 'react-router-dom'
+import ClosureBanner from './ClosureBanner'
+import DiagonalPanel from './panels/DiagonalPanel'
+import WallPanel from './panels/WallPanel'
+import PlanEditor, { type Tool } from './PlanEditor'
+import { rectangleRoom } from './geometry'
+import { roomFromCorners } from './roomEdit'
+import { useRoomStore } from './store'
+import { LengthParseError, parseLength } from './units'
+
+export default function ProjectPage() {
+  const { id } = useParams()
+  const s = useRoomStore()
+  const [tool, setTool] = useState<Tool>('select')
+  const [picked, setPicked] = useState<string[]>([])
+  const [showRect, setShowRect] = useState(false)
+  const [w, setW] = useState('')
+  const [l, setL] = useState('')
+  const [rectErr, setRectErr] = useState<string | null>(null)
+
+  useEffect(() => {
+    if (id) void useRoomStore.getState().load(id)
+    return () => useRoomStore.getState().reset()
+  }, [id])
+
+  const sketch = s.project?.room
+  const changeTool = (t: Tool) => {
+    setTool(t)
+    setPicked([])
+  }
+
+  const makeRect = () => {
+    if (!sketch) return
+    try {
+      const width = parseLength(w, s.unit)
+      const length = parseLength(l, s.unit)
+      const hasStuff = sketch.doors.length + sketch.windows.length + sketch.slopes.length + sketch.beams.length > 0
+      if (hasStuff && !window.confirm('Replace the room? Doors, windows and other items will be removed.')) return
+      const r = rectangleRoom(width, length)
+      s.setRoom(roomFromCorners(sketch, r.walls.map((x) => x.start)))
+      s.select(null)
+      setShowRect(false)
+      setRectErr(null)
+    } catch (e) {
+      setRectErr(e instanceof LengthParseError ? e.message : String(e))
+    }
+  }
+
+  if (s.loadError) return <p className="form-error">Could not open this project: {s.loadError}</p>
+  if (!s.project || !sketch) return <p>Loading…</p>
+
+  return (
+    <div className="project-page">
+      {s.blockedReason && (
+        <div className="blocked-banner" role="alert">
+          Autosave stopped: {s.blockedReason}
+        </div>
+      )}
+      {s.saveError && <div className="warn-banner" role="alert">Not saved: {s.saveError}</div>}
+      {s.computeError && (
+        <div className="warn-banner" role="alert">Could not update the room (results may be out of date): {s.computeError}</div>
+      )}
+
+      <div className="toolbar">
+        <strong>{s.project.name}</strong>
+        <button aria-pressed={tool === 'select'} onClick={() => changeTool('select')}>Select</button>
+        <button aria-pressed={tool === 'draw'} onClick={() => changeTool('draw')}>Draw room</button>
+        <button aria-pressed={showRect} onClick={() => setShowRect(!showRect)}>Rectangle room</button>
+        <label>Units{' '}
+          <select value={s.unit} onChange={(e) => s.setUnit(e.target.value as 'cm' | 'in')}>
+            <option value="cm">cm</option>
+            <option value="in">inches</option>
+          </select>
+        </label>
+        {tool === 'draw' && <span>Click corners; click the first corner to close; Shift turns off angle snap; Esc cancels.</span>}
+        {tool === 'absorb' && <span>Click the wall that should absorb the gap.</span>}
+      </div>
+      {showRect && (
+        <div className="form-actions">
+          <input aria-label="Width" placeholder="Width" value={w} onChange={(e) => setW(e.target.value)} />
+          ×
+          <input aria-label="Length" placeholder="Length" value={l} onChange={(e) => setL(e.target.value)} />
+          <button onClick={makeRect}>Create</button>
+          {rectErr && <span className="form-error">{rectErr}</span>}
+        </div>
+      )}
+
+      <ClosureBanner
+        gapMm={s.gapMm}
+        residuals={s.residuals}
+        unit={s.unit}
+        wallIds={sketch.walls.map((x) => x.id)}
+        onChooseAbsorb={() => changeTool('absorb')}
+        onAddDiagonal={() => changeTool('diagonal')}
+      />
+
+      <div className="project-layout">
+        <PlanEditor
+          tool={tool}
+          onToolChange={changeTool}
+          diagPicked={picked}
+          onCornerPicked={(cid) => setPicked((p) => (p.length >= 2 || p.includes(cid) ? p : [...p, cid]))}
+        />
+        <div className="view3d-placeholder">3D view</div>
+        <aside className="side-panels">
+          <WallPanel />
+          <DiagonalPanel active={tool === 'diagonal'} picked={picked} onStart={() => changeTool('diagonal')} onDone={() => changeTool('select')} />
+          {s.issues.length > 0 && (
+            <section>
+              <h3>Issues</h3>
+              <ul>{s.issues.map((i, k) => <li key={k}>{i.message}</li>)}</ul>
+            </section>
+          )}
+          {/* Task 12: openings / ceiling / surfaces panels go here */}
+        </aside>
+      </div>
+    </div>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/room/panels/DiagonalPanel.tsx head-t11/frontend/src/room/panels/DiagonalPanel.tsx
--- base-t11/frontend/src/room/panels/DiagonalPanel.tsx	1969-12-31 19:00:00
+++ head-t11/frontend/src/room/panels/DiagonalPanel.tsx	2026-11-22 21:10:48
@@ -0,0 +1,68 @@
+import { useState } from 'react'
+import { useRoomStore } from '../store'
+import { addDiagonal } from '../roomEdit'
+import { formatLength, LengthParseError, parseLength } from '../units'
+
+interface Props {
+  active: boolean
+  picked: string[]
+  onStart: () => void
+  onDone: () => void
+}
+
+export default function DiagonalPanel({ active, picked, onStart, onDone }: Props) {
+  const project = useRoomStore((s) => s.project)
+  const residuals = useRoomStore((s) => s.residuals)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const [text, setText] = useState('')
+  const [err, setErr] = useState<string | null>(null)
+  const sketch = project?.room
+  if (!sketch) return null
+  const num = (id: string) => sketch.walls.findIndex((w) => w.id === id) + 1
+
+  const submit = () => {
+    try {
+      const mm = parseLength(text, unit)
+      setRoom(addDiagonal(sketch, picked[0], picked[1], mm))
+      setText('')
+      setErr(null)
+      onDone()
+    } catch (e) {
+      setErr(e instanceof LengthParseError ? e.message : String(e))
+    }
+  }
+
+  return (
+    <section className="diagonal-panel">
+      <h3>Diagonals</h3>
+      {sketch.diagonals.length === 0 && !active && <p>No diagonal measurements.</p>}
+      <ul>
+        {sketch.diagonals.map((d) => {
+          const r = residuals.find((x) => x.ref_id === d.id)
+          return (
+            <li key={d.id}>
+              Corner {num(d.a)} to corner {num(d.b)}: {formatLength(d.length, unit)}
+              {r && Math.abs(r.delta) >= 0.5 && <> (drawing {formatLength(r.actual, unit)})</>}{' '}
+              <button onClick={() => setRoom({ ...sketch, diagonals: sketch.diagonals.filter((x) => x.id !== d.id) })}>
+                Delete
+              </button>
+            </li>
+          )
+        })}
+      </ul>
+      {!active && <button onClick={onStart}>Add diagonal</button>}
+      {active && picked.length < 2 && <p>Click two corners ({picked.length}/2).</p>}
+      {active && picked.length === 2 && (
+        <div className="form-actions">
+          <span>Corner {num(picked[0])} to corner {num(picked[1])}</span>
+          <input aria-label="Diagonal length" placeholder="Length" value={text} onChange={(e) => setText(e.target.value)}
+            onKeyDown={(e) => { if (e.key === 'Enter') submit() }} />
+          <button onClick={submit}>Add</button>
+        </div>
+      )}
+      {active && <button onClick={onDone}>Cancel</button>}
+      {err && <p className="form-error">{err}</p>}
+    </section>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/room/panels/WallPanel.tsx head-t11/frontend/src/room/panels/WallPanel.tsx
--- base-t11/frontend/src/room/panels/WallPanel.tsx	1969-12-31 19:00:00
+++ head-t11/frontend/src/room/panels/WallPanel.tsx	2026-11-22 21:10:48
@@ -0,0 +1,75 @@
+import { useEffect, useState } from 'react'
+import { wallLength } from '../geometry'
+import { useRoomStore } from '../store'
+import { formatLength, LengthParseError, parseLength } from '../units'
+
+export default function WallPanel() {
+  const project = useRoomStore((s) => s.project)
+  const exact = useRoomStore((s) => s.exact)
+  const selected = useRoomStore((s) => s.selected)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const sketch = project?.room ?? null
+  const room = exact ?? sketch
+  const id = selected?.kind === 'wall' ? selected.id : null
+  const wall = id && sketch ? sketch.walls.find((w) => w.id === id) : undefined
+
+  const [len, setLen] = useState('')
+  const [thick, setThick] = useState('')
+  const [err, setErr] = useState<string | null>(null)
+
+  useEffect(() => {
+    setErr(null)
+    if (!id || !room || !wall) return
+    const measured = sketch!.wall_measurements[id]
+    setLen(formatLength(measured ?? wallLength(room, id), unit))
+    setThick(formatLength(wall.thickness, unit))
+  }, [id, unit, wall?.thickness, sketch?.wall_measurements[id ?? '']]) // eslint-disable-line react-hooks/exhaustive-deps
+
+  if (!sketch || !room || !id || !wall) return null
+  const n = sketch.walls.findIndex((w) => w.id === id) + 1
+  const measured = sketch.wall_measurements[id] !== undefined
+
+  const commitLen = () => {
+    try {
+      const mm = parseLength(len, unit)
+      setErr(null)
+      setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } })
+    } catch (e) {
+      setErr(e instanceof LengthParseError ? e.message : String(e))
+    }
+  }
+  const commitThick = () => {
+    try {
+      const mm = parseLength(thick, unit)
+      setErr(null)
+      setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) })
+    } catch (e) {
+      setErr(e instanceof LengthParseError ? e.message : String(e))
+    }
+  }
+  const clear = () => {
+    const { [id]: _gone, ...rest } = sketch.wall_measurements
+    setRoom({ ...sketch, wall_measurements: rest })
+  }
+  const enter = (fn: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter') fn() }
+
+  return (
+    <section className="wall-panel">
+      <h3>Wall {n}</h3>
+      <label>Length (tape measure)
+        <input value={len} onChange={(e) => setLen(e.target.value)} onBlur={commitLen} onKeyDown={enter(commitLen)} />
+      </label>
+      <label>Thickness
+        <input value={thick} onChange={(e) => setThick(e.target.value)} onBlur={commitThick} onKeyDown={enter(commitThick)} />
+      </label>
+      {err && <p className="form-error">{err}</p>}
+      <div className="form-actions">
+        <button onClick={() => setRoom({ ...sketch, closure_wall_id: id })} disabled={sketch.closure_wall_id === id}>
+          {sketch.closure_wall_id === id ? 'This wall absorbs the gap' : 'Use this wall to absorb the gap'}
+        </button>
+        <button onClick={clear} disabled={!measured}>Clear measurement</button>
+      </div>
+    </section>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/room/planView.ts head-t11/frontend/src/room/planView.ts
--- base-t11/frontend/src/room/planView.ts	1969-12-31 19:00:00
+++ head-t11/frontend/src/room/planView.ts	2026-11-22 20:36:49
@@ -0,0 +1,81 @@
+import type { Point, Room } from '../api/types'
+
+/** Screen = (tx + x*s, ty - y*s): world y points up, screen y points down. */
+export interface View {
+  tx: number
+  ty: number
+  s: number
+}
+
+export const toScreen = (v: View, p: Point): Point => ({ x: v.tx + p.x * v.s, y: v.ty - p.y * v.s })
+export const toWorld = (v: View, sx: number, sy: number): Point => ({ x: (sx - v.tx) / v.s, y: (v.ty - sy) / v.s })
+
+export function fitView(points: Point[], width: number, height: number, margin = 60): View {
+  if (points.length === 0) return { tx: width / 2, ty: height / 2, s: 0.1 }
+  const xs = points.map((p) => p.x)
+  const ys = points.map((p) => p.y)
+  const minX = Math.min(...xs), maxX = Math.max(...xs)
+  const minY = Math.min(...ys), maxY = Math.max(...ys)
+  const w = Math.max(maxX - minX, 1)
+  const h = Math.max(maxY - minY, 1)
+  const s = Math.min((width - 2 * margin) / w, (height - 2 * margin) / h)
+  return {
+    s,
+    tx: width / 2 - ((minX + maxX) / 2) * s,
+    ty: height / 2 + ((minY + maxY) / 2) * s,
+  }
+}
+
+/** Zoom keeping the world point under the cursor fixed. */
+export function zoomAt(v: View, sx: number, sy: number, factor: number): View {
+  const s = Math.min(5, Math.max(0.005, v.s * factor))
+  const w = toWorld(v, sx, sy)
+  return { s, tx: sx - w.x * s, ty: sy + w.y * s }
+}
+
+export const cornerPoints = (room: Room): Point[] => room.walls.map((w) => w.start)
+
+/** Id of the wall whose START corner is within radiusPx of the screen point, else null. */
+export function hitCorner(room: Room, v: View, sx: number, sy: number, radiusPx = 10): string | null {
+  let best: string | null = null
+  let bestD = radiusPx
+  for (const w of room.walls) {
+    const p = toScreen(v, w.start)
+    const d = Math.hypot(p.x - sx, p.y - sy)
+    if (d <= bestD) {
+      best = w.id
+      bestD = d
+    }
+  }
+  return best
+}
+
+export function distToSegment(p: Point, a: Point, b: Point): number {
+  const dx = b.x - a.x, dy = b.y - a.y
+  const len2 = dx * dx + dy * dy
+  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
+  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
+}
+
+/** Id of the wall nearest the screen point within tolPx, else null. */
+export function hitWall(room: Room, v: View, sx: number, sy: number, tolPx = 8): string | null {
+  const n = room.walls.length
+  const p = { x: sx, y: sy }
+  let best: string | null = null
+  let bestD = tolPx
+  room.walls.forEach((w, i) => {
+    const d = distToSegment(p, toScreen(v, w.start), toScreen(v, room.walls[(i + 1) % n].start))
+    if (d <= bestD) {
+      best = w.id
+      bestD = d
+    }
+  })
+  return best
+}
+
+/** Unit vectors along a wall and the outward normal (right of travel for a counter-clockwise room). */
+export function wallFrame(a: Point, b: Point) {
+  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
+  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len
+  return { ux, uy, out: { x: uy, y: -ux }, inn: { x: -uy, y: ux }, len }
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/room/roomEdit.test.ts head-t11/frontend/src/room/roomEdit.test.ts
--- base-t11/frontend/src/room/roomEdit.test.ts	1969-12-31 19:00:00
+++ head-t11/frontend/src/room/roomEdit.test.ts	2026-11-22 20:36:49
@@ -0,0 +1,63 @@
+import { describe, expect, it } from 'vitest'
+import { rectangleRoom } from './geometry'
+import { addDiagonal, insertCorner, removeCorner, roomFromCorners } from './roomEdit'
+import { fitView, hitCorner, hitWall, toScreen, toWorld, zoomAt } from './planView'
+
+const r = rectangleRoom(4000, 3000)
+
+describe('roomEdit', () => {
+  it('insertCorner adds a midpoint corner with a fresh id and drops the split wall measurement', () => {
+    const out = insertCorner({ ...r, wall_measurements: { w1: 4000, w2: 3000 } }, 'w1')
+    expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w5', 'w2', 'w3', 'w4'])
+    expect(out.walls[1].start).toEqual({ x: 2000, y: 0 })
+    expect(out.wall_measurements).toEqual({ w2: 3000 })
+  })
+
+  it('removeCorner needs more than 3 walls and cleans references', () => {
+    const room = { ...r, wall_measurements: { w1: 1, w2: 2, w3: 3 }, closure_wall_id: 'w1' }
+    const out = removeCorner(room, 'w2')
+    expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w3', 'w4'])
+    expect(out.wall_measurements).toEqual({ w3: 3 })
+    expect(out.closure_wall_id).toBeNull()
+    expect(removeCorner(out, 'w3')).toBe(out)
+  })
+
+  it('roomFromCorners keeps ceiling and surfaces', () => {
+    const base = { ...r, ceiling_height: 2700 }
+    const out = roomFromCorners(base, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }])
+    expect(out.ceiling_height).toBe(2700)
+    expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w2', 'w3'])
+  })
+
+  it('addDiagonal gives unique ids', () => {
+    const out = addDiagonal(addDiagonal(r, 'w1', 'w3', 5000), 'w2', 'w4', 5000)
+    expect(out.diagonals.map((d) => d.id)).toEqual(['d1', 'd2'])
+  })
+})
+
+describe('planView', () => {
+  const v = fitView(r.walls.map((w) => w.start), 800, 600)
+  it('fitView contains the room and round-trips coordinates', () => {
+    const p = toScreen(v, { x: 4000, y: 3000 })
+    expect(p.x).toBeLessThan(800)
+    expect(p.y).toBeGreaterThan(0)
+    const w = toWorld(v, p.x, p.y)
+    expect(w.x).toBeCloseTo(4000)
+    expect(w.y).toBeCloseTo(3000)
+  })
+  it('zoomAt keeps the cursor point fixed', () => {
+    const before = toWorld(v, 300, 200)
+    const z = zoomAt(v, 300, 200, 1.5)
+    const after = toWorld(z, 300, 200)
+    expect(after.x).toBeCloseTo(before.x)
+    expect(after.y).toBeCloseTo(before.y)
+  })
+  it('hit testing', () => {
+    const c = toScreen(v, { x: 4000, y: 0 })
+    expect(hitCorner(r, v, c.x + 3, c.y - 3)).toBe('w2')
+    const m = toScreen(v, { x: 4000, y: 1500 })
+    expect(hitCorner(r, v, m.x, m.y)).toBeNull()
+    expect(hitWall(r, v, m.x + 2, m.y)).toBe('w2')
+    expect(hitWall(r, v, 400, 300)).toBeNull()
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t11/frontend/src/room/roomEdit.ts head-t11/frontend/src/room/roomEdit.ts
--- base-t11/frontend/src/room/roomEdit.ts	1969-12-31 19:00:00
+++ head-t11/frontend/src/room/roomEdit.ts	2026-11-22 20:36:49
@@ -0,0 +1,65 @@
+import type { Point, Room } from '../api/types'
+import { rectangleRoom } from './geometry'
+
+function nextWallId(room: Room): string {
+  let n = room.walls.length + 1
+  while (room.walls.some((w) => w.id === `w${n}`)) n++
+  return `w${n}`
+}
+
+/** Insert a corner at the midpoint of a wall. The split wall's measurement no longer applies, so it is dropped. */
+export function insertCorner(room: Room, wallId: string): Room {
+  const i = room.walls.findIndex((w) => w.id === wallId)
+  if (i < 0) return room
+  const a = room.walls[i].start
+  const b = room.walls[(i + 1) % room.walls.length].start
+  const mid: Point = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }
+  const walls = [...room.walls]
+  walls.splice(i + 1, 0, { id: nextWallId(room), start: mid, thickness: room.walls[i].thickness })
+  const { [wallId]: _dropped, ...measurements } = room.wall_measurements
+  return { ...room, walls, wall_measurements: measurements }
+}
+
+/**
+ * Remove the corner that starts `wallId` (that wall goes away; the previous wall now runs to the next corner).
+ * Needs at least 4 walls. Openings and measurements on the two affected walls, and diagonals at the corner, are dropped.
+ */
+export function removeCorner(room: Room, wallId: string): Room {
+  const n = room.walls.length
+  const i = room.walls.findIndex((w) => w.id === wallId)
+  if (i < 0 || n <= 3) return room
+  const prevId = room.walls[(i + n - 1) % n].id
+  const gone = new Set([wallId, prevId])
+  const measurements = Object.fromEntries(Object.entries(room.wall_measurements).filter(([k]) => !gone.has(k)))
+  return {
+    ...room,
+    walls: room.walls.filter((w) => w.id !== wallId),
+    doors: room.doors.filter((d) => !gone.has(d.wall_id)),
+    windows: room.windows.filter((d) => !gone.has(d.wall_id)),
+    slopes: room.slopes.filter((d) => !gone.has(d.wall_id)),
+    diagonals: room.diagonals.filter((d) => d.a !== wallId && d.b !== wallId),
+    wall_measurements: measurements,
+    closure_wall_id: room.closure_wall_id === wallId || room.closure_wall_id === prevId ? null : room.closure_wall_id,
+  }
+}
+
+/** A fresh room from drawn/typed corners, keeping the old room's ceiling height and surfaces. */
+export function roomFromCorners(base: Room, corners: Point[]): Room {
+  const fresh = rectangleRoom(1, 1)
+  return {
+    ...fresh,
+    ceiling_height: base.ceiling_height,
+    surfaces: base.surfaces,
+    walls: corners.map((start, i) => ({ id: `w${i + 1}`, start, thickness: 100 })),
+  }
+}
+
+export function moveCorner(room: Room, wallId: string, to: Point): Room {
+  return { ...room, walls: room.walls.map((w) => (w.id === wallId ? { ...w, start: to } : w)) }
+}
+
+export function addDiagonal(room: Room, a: string, b: string, length: number): Room {
+  let n = room.diagonals.length + 1
+  while (room.diagonals.some((d) => d.id === `d${n}`)) n++
+  return { ...room, diagonals: [...room.diagonals, { id: `d${n}`, a, b, length }] }
+}
