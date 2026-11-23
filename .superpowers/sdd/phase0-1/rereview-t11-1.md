# Review package: head-t11 -> head-t11-fix1 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files frontend/src/room/ClosureBanner.test.tsx and frontend/src/room/ClosureBanner.test.tsx differ
Files frontend/src/room/ClosureBanner.tsx and frontend/src/room/ClosureBanner.tsx differ
Only in frontend/src/room: PlanEditor.test.tsx
Files frontend/src/room/PlanEditor.tsx and frontend/src/room/PlanEditor.tsx differ
Only in frontend/src/room: PlanScene.tsx
Files frontend/src/room/ProjectPage.tsx and frontend/src/room/ProjectPage.tsx differ
Files frontend/src/room/geometry.ts and frontend/src/room/geometry.ts differ
Files frontend/src/room/panels/DiagonalPanel.tsx and frontend/src/room/panels/DiagonalPanel.tsx differ
Only in frontend/src/room/panels: WallPanel.test.tsx
Files frontend/src/room/panels/WallPanel.tsx and frontend/src/room/panels/WallPanel.tsx differ
Files frontend/src/room/planView.ts and frontend/src/room/planView.ts differ
Files frontend/src/room/roomEdit.test.ts and frontend/src/room/roomEdit.test.ts differ
Files frontend/src/room/roomEdit.ts and frontend/src/room/roomEdit.ts differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/ClosureBanner.test.tsx head-t11-fix1/frontend/src/room/ClosureBanner.test.tsx
--- head-t11/frontend/src/room/ClosureBanner.test.tsx	2026-11-22 20:36:26
+++ head-t11-fix1/frontend/src/room/ClosureBanner.test.tsx	2026-11-22 22:06:26
@@ -32,11 +32,31 @@
 
   it('lists residuals at or above 5mm only', () => {
     render(
       <ClosureBanner {...props} gapMm={32} unit="cm"
         residuals={[res('w1', 4.9), res('w2', -5), res('w3', 12)]} />,
     )
     expect(screen.queryByText(/Wall 1:/)).toBeNull()
     expect(screen.getByText('Wall 2: tape 400.0 cm, drawing 399.5 cm')).toBeTruthy()
     expect(screen.getByText(/Wall 3: tape 400\.0 cm, drawing 401\.2 cm/)).toBeTruthy()
   })
+
+  it('shows the absorbed state when a closure wall is chosen', () => {
+    render(
+      <ClosureBanner {...props} gapMm={32} unit="cm" closureWallId="w2"
+        residuals={[{ ref_id: 'w2', kind: 'wall', measured: 3000, actual: 3032, delta: 32 }]} />,
+    )
+    expect(screen.getByText('Wall 2 absorbs the 3.2 cm gap (tape 300.0 cm, drawing 303.2 cm).')).toBeTruthy()
+    expect(screen.queryByText(/don't meet/)).toBeNull()
+    expect(screen.getByRole('button', { name: 'Choose a different wall' })).toBeTruthy()
+    // the residual list is unchanged
+    expect(screen.getByText('Wall 2: tape 300.0 cm, drawing 303.2 cm')).toBeTruthy()
+  })
+
+  it('0.5 mm boundary: hidden just below, shown at 0.5', () => {
+    const a = render(<ClosureBanner {...props} gapMm={0.49} residuals={[]} unit="cm" closureWallId="w2" />)
+    expect(a.container.innerHTML).toBe('')
+    a.unmount()
+    const b = render(<ClosureBanner {...props} gapMm={0.5} residuals={[]} unit="cm" closureWallId="w2" />)
+    expect(b.container.innerHTML).not.toBe('')
+  })
 })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/ClosureBanner.tsx head-t11-fix1/frontend/src/room/ClosureBanner.tsx
--- head-t11/frontend/src/room/ClosureBanner.tsx	2026-11-22 20:36:26
+++ head-t11-fix1/frontend/src/room/ClosureBanner.tsx	2026-11-22 22:06:26
@@ -1,36 +1,47 @@
 import type { Residual, Units } from '../api/types'
 import { formatLength } from './units'
 
 interface Props {
   gapMm: number
   residuals: Residual[]
   unit: Units
   /** Wall ids in array order; used to number walls for the user. */
   wallIds: string[]
+  /** Set when the user explicitly chose the absorbing wall. */
+  closureWallId?: string | null
   onChooseAbsorb: () => void
   onAddDiagonal: () => void
 }
 
-export default function ClosureBanner({ gapMm, residuals, unit, wallIds, onChooseAbsorb, onAddDiagonal }: Props) {
+export default function ClosureBanner({ gapMm, residuals, unit, wallIds, closureWallId = null, onChooseAbsorb, onAddDiagonal }: Props) {
   if (gapMm < 0.5) return null
   const big = residuals.filter((r) => Math.abs(r.delta) >= 5)
   const label = (r: Residual) => {
     if (r.kind === 'diagonal') return 'Diagonal'
     const i = wallIds.indexOf(r.ref_id)
     return i >= 0 ? `Wall ${i + 1}` : `Wall ${r.ref_id}`
   }
+  const absorbIdx = closureWallId ? wallIds.indexOf(closureWallId) : -1
+  const absorbRes = closureWallId ? residuals.find((r) => r.ref_id === closureWallId && r.kind === 'wall') : undefined
   return (
     <div className="closure-banner" role="status">
-      <p>The walls don't meet by {formatLength(gapMm, unit)}.</p>
+      {absorbIdx >= 0 ? (
+        <p>
+          Wall {absorbIdx + 1} absorbs the {formatLength(gapMm, unit)} gap
+          {absorbRes ? ` (tape ${formatLength(absorbRes.measured, unit)}, drawing ${formatLength(absorbRes.actual, unit)})` : ''}.
+        </p>
+      ) : (
+        <p>The walls don't meet by {formatLength(gapMm, unit)}.</p>
+      )}
       <div className="form-actions">
-        <button onClick={onChooseAbsorb}>Choose which wall absorbs it</button>
+        <button onClick={onChooseAbsorb}>{absorbIdx >= 0 ? 'Choose a different wall' : 'Choose which wall absorbs it'}</button>
         <button onClick={onAddDiagonal}>Add a diagonal measurement</button>
       </div>
       {big.length > 0 && (
         <ul>
           {big.map((r) => (
             <li key={r.ref_id}>
               {label(r)}: tape {formatLength(r.measured, unit)}, drawing {formatLength(r.actual, unit)}
             </li>
           ))}
         </ul>
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/PlanEditor.test.tsx head-t11-fix1/frontend/src/room/PlanEditor.test.tsx
--- head-t11/frontend/src/room/PlanEditor.test.tsx	1969-12-31 19:00:00
+++ head-t11-fix1/frontend/src/room/PlanEditor.test.tsx	2026-11-22 22:07:13
@@ -0,0 +1,38 @@
+import { afterEach, describe, expect, it, vi } from 'vitest'
+import { cleanup, fireEvent, render } from '@testing-library/react'
+import type { Project } from '../api/types'
+import { rectangleRoom } from './geometry'
+import PlanEditor from './PlanEditor'
+import { useRoomStore } from './store'
+
+const base = rectangleRoom(4000, 3000)
+const room = {
+  ...base,
+  doors: [{ id: 'd1', wall_id: 'w1', offset: 1500, width: 900, height: 2000, hinge: 'start' as const, swing: 'in' as const }],
+}
+const project: Project = { schema_version: 1, id: 'p1', name: 'P', room, created_at: 'x', updated_at: 'x' }
+
+function setup() {
+  const setRoom = vi.fn()
+  useRoomStore.setState({ project, exact: null, selected: null, unit: 'cm', setRoom })
+  const r = render(<PlanEditor tool="select" onToolChange={() => {}} diagPicked={[]} onCornerPicked={() => {}} />)
+  return { setRoom, ...r }
+}
+
+afterEach(() => { cleanup(); useRoomStore.getState().reset() })
+
+// jsdom has no layout: the editor fits to 800x600, so wall w1 (y=0) lies on screen y=540, x from 80 to 720.
+describe('PlanEditor double click', () => {
+  it('double-clicking a wall inserts a corner', () => {
+    const { setRoom, getByTestId } = setup()
+    fireEvent.doubleClick(getByTestId('plan-editor'), { clientX: 600, clientY: 540 })
+    expect(setRoom).toHaveBeenCalledTimes(1)
+    expect(setRoom.mock.calls[0][0].walls).toHaveLength(5)
+  })
+
+  it('double-clicking a door does not split the wall', () => {
+    const { setRoom, getByTestId } = setup()
+    fireEvent.doubleClick(getByTestId('door-d1'), { clientX: 400, clientY: 540 })
+    expect(setRoom).not.toHaveBeenCalled()
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/PlanEditor.tsx head-t11-fix1/frontend/src/room/PlanEditor.tsx
--- head-t11/frontend/src/room/PlanEditor.tsx	2026-11-22 20:59:51
+++ head-t11-fix1/frontend/src/room/PlanEditor.tsx	2026-11-22 22:07:19
@@ -1,71 +1,78 @@
-import { useEffect, useMemo, useRef, useState } from 'react'
+import { useEffect, useRef, useState } from 'react'
 import type { Point, Room } from '../api/types'
-import { snapPoint, wallLength } from './geometry'
-import { fitView, hitCorner, hitWall, toScreen, toWorld, wallFrame, zoomAt, type View } from './planView'
-import { insertCorner, moveCorner, removeCorner, roomFromCorners } from './roomEdit'
+import { snapPoint } from './geometry'
+import { fitView, hitCorner, hitWall, toScreen, toWorld, zoomAt, type View } from './planView'
+import PlanScene from './PlanScene'
+import { hasContent, insertCorner, moveCorner, removeCorner, removeCornerLoses, roomFromCorners } from './roomEdit'
 import { useRoomStore } from './store'
 import { formatLength } from './units'
 
 export type Tool = 'select' | 'draw' | 'absorb' | 'diagonal'
 
 interface Props {
   tool: Tool
   onToolChange: (t: Tool) => void
   /** Corners (wall ids) picked so far by the diagonal tool. */
   diagPicked: string[]
   onCornerPicked: (wallId: string) => void
+  /** Increment to refit the view to the room. */
+  fitSignal?: number
 }
 
 const GRID_MM = 10
-const SLOPE_BAND_MM = 400
-const RED = '#dc2626'
 const poly = (pts: Point[]) => pts.map((p) => `${p.x},${p.y}`).join(' ')
+const CONFIRM_REPLACE = 'Replace the room? Your measurements, doors, windows and other items will be removed.'
 
-export default function PlanEditor({ tool, onToolChange, diagPicked, onCornerPicked }: Props) {
+export default function PlanEditor({ tool, onToolChange, diagPicked, onCornerPicked, fitSignal = 0 }: Props) {
   const project = useRoomStore((s) => s.project)
   const exact = useRoomStore((s) => s.exact)
   const issues = useRoomStore((s) => s.issues)
   const keepout = useRoomStore((s) => s.keepout)
   const keeplow = useRoomStore((s) => s.keeplow)
   const selected = useRoomStore((s) => s.selected)
   const unit = useRoomStore((s) => s.unit)
   const setRoom = useRoomStore((s) => s.setRoom)
   const select = useRoomStore((s) => s.select)
 
   const sketch = project?.room ?? null
-  const room: Room | null = exact ?? sketch
   const svgRef = useRef<SVGSVGElement>(null)
   const [view, setView] = useState<View>({ tx: 400, ty: 300, s: 0.1 })
   const [drawPts, setDrawPts] = useState<Point[]>([])
   const [cursor, setCursor] = useState<Point | null>(null)
   const [drag, setDrag] = useState<{ id: string; to: Point } | null>(null)
+  // while a corner is being dragged show the sketch so the walls follow the cursor
+  const room: Room | null = drag ? sketch : exact ?? sketch
   const panRef = useRef<{ x: number; y: number; view: View } | null>(null)
   const fitted = useRef<string | null>(null)
 
   const size = () => {
     const r = svgRef.current?.getBoundingClientRect()
     return { w: r && r.width > 0 ? r.width : 800, h: r && r.height > 0 ? r.height : 600 }
   }
   const fit = (r: Room) => {
     const { w, h } = size()
     setView(fitView(r.walls.map((x) => x.start), w, h))
   }
 
   // scale to fit once per project
   useEffect(() => {
     if (project && room && fitted.current !== project.id) {
       fitted.current = project.id
       fit(room)
     }
   })
 
+  useEffect(() => {
+    if (fitSignal > 0 && sketch) fit(sketch)
+  }, [fitSignal]) // eslint-disable-line react-hooks/exhaustive-deps
+
   // wheel zoom (needs a non-passive listener to prevent page scroll)
   useEffect(() => {
     const el = svgRef.current
     if (!el) return
     const onWheel = (e: WheelEvent) => {
       e.preventDefault()
       const r = el.getBoundingClientRect()
       setView((v) => zoomAt(v, e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.15 : 1 / 1.15))
     }
     el.addEventListener('wheel', onWheel, { passive: false })
@@ -82,67 +89,69 @@
   useEffect(() => {
     const onKey = (e: KeyboardEvent) => {
       const tag = (e.target as HTMLElement | null)?.tagName
       if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
       if (e.key === 'Escape') {
         setDrawPts([])
         setCursor(null)
         setDrag(null)
         if (tool !== 'select') onToolChange('select')
       } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected?.kind === 'corner' && sketch) {
+        if (removeCornerLoses(sketch, selected.id) && !window.confirm('Removing this corner also removes measurements, diagonals or a slope on the walls next to it. Continue?')) return
         setRoom(removeCorner(sketch, selected.id))
         select(null)
       }
     }
     window.addEventListener('keydown', onKey)
     return () => window.removeEventListener('keydown', onKey)
   }, [tool, selected, sketch, onToolChange, setRoom, select])
 
-  const issueIds = useMemo(() => new Set(issues.map((i) => i.element_id).filter(Boolean) as string[]), [issues])
-
   if (!sketch || !room) return <div className="plan-editor plan-empty">Loading…</div>
 
   const local = (e: { clientX: number; clientY: number }) => {
     const r = svgRef.current!.getBoundingClientRect()
     return { x: e.clientX - r.left, y: e.clientY - r.top }
   }
   const worldOf = (e: { clientX: number; clientY: number }) => {
     const p = local(e)
     return toWorld(view, p.x, p.y)
   }
   /** Snapped world point for the cursor, relative to `prev` when given. */
   const snapped = (e: { clientX: number; clientY: number; shiftKey: boolean }, prev: Point | null) => {
     const raw = worldOf(e)
     return prev
       ? snapPoint(prev, raw, { angleSnap: !e.shiftKey, gridMm: GRID_MM })
       : { x: Math.round(raw.x / GRID_MM) * GRID_MM, y: Math.round(raw.y / GRID_MM) * GRID_MM }
   }
 
-  const n = room.walls.length
   const S = (p: Point) => toScreen(view, p)
-  const wallEnds = (i: number): [Point, Point] => [room.walls[i].start, room.walls[(i + 1) % n].start]
 
   const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
     const p = local(e)
     if (tool === 'draw') {
       const w = snapped(e, drawPts.length ? drawPts[drawPts.length - 1] : null)
       if (drawPts.length >= 3) {
         const f = S(drawPts[0])
         if (Math.hypot(f.x - p.x, f.y - p.y) <= 12) {
-          setRoom(roomFromCorners(sketch, drawPts))
+          if (hasContent(sketch) && !window.confirm(CONFIRM_REPLACE)) return
+          const next = roomFromCorners(sketch, drawPts)
+          setRoom(next)
+          fit(next)
           setDrawPts([])
           setCursor(null)
           onToolChange('select')
           select(null)
           return
         }
       }
+      const last = drawPts[drawPts.length - 1]
+      if (last && Math.hypot(last.x - w.x, last.y - w.y) < 1) return
       setDrawPts([...drawPts, w])
       return
     }
     const corner = hitCorner(room, view, p.x, p.y)
     if (tool === 'diagonal') {
       if (corner) onCornerPicked(corner)
       return
     }
     if (tool === 'absorb') {
       const wall = hitWall(room, view, p.x, p.y, 14)
@@ -185,199 +194,43 @@
     }
   }
 
   const endPointer = () => {
     panRef.current = null
     setDrag(null)
   }
 
   const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
     if (tool !== 'select') return
+    if ((e.target as Element).closest('[data-child]')) return
     const p = local(e)
     if (hitCorner(room, view, p.x, p.y)) return
     const wall = hitWall(room, view, p.x, p.y)
     if (wall) setRoom(insertCorner(sketch, wall))
   }
 
-  const isSel = (kind: string, id: string) => selected?.kind === kind && selected.id === id
-  const stroke = (kind: string, id: string, base: string) =>
-    issueIds.has(id) ? RED : isSel(kind, id) ? '#2563eb' : base
   const cursorStyle = tool === 'draw' || tool === 'diagonal' ? 'crosshair' : tool === 'absorb' ? 'pointer' : 'default'
 
-  const wallById = (id: string) => room.walls.findIndex((w) => w.id === id)
-  /** Point at `offset` mm along a wall, with its frame. */
-  const along = (wallId: string, offset: number) => {
-    const i = wallById(wallId)
-    if (i < 0) return null
-    const [a, b] = wallEnds(i)
-    const f = wallFrame(a, b)
-    return { a, b, f, p: { x: a.x + f.ux * offset, y: a.y + f.uy * offset }, t: room.walls[i].thickness }
-  }
-
   return (
     <svg
       ref={svgRef}
       className="plan-editor"
       data-testid="plan-editor"
       style={{ cursor: cursorStyle, touchAction: 'none' }}
       onPointerDown={onPointerDown}
       onPointerMove={onPointerMove}
       onPointerUp={endPointer}
       onPointerCancel={endPointer}
       onDoubleClick={onDoubleClick}
     >
-      <defs>
-        <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
-          <line x1="0" y1="0" x2="0" y2="8" stroke="#92400e" strokeWidth="2" />
-        </pattern>
-      </defs>
-
-      {keepout.map((z, i) => (
-        <polygon key={`ko${i}`} points={poly(z.polygon.map(S))} fill="#ef4444" fillOpacity={0.15} />
-      ))}
-      {keeplow.map((z, i) => (
-        <polygon key={`kl${i}`} points={poly(z.polygon.map(S))} fill="#3b82f6" fillOpacity={0.15} />
-      ))}
-
-      {/* floor */}
-      <polygon points={poly(room.walls.map((w) => S(w.start)))} fill="#8881" stroke="none" />
-
-      {/* slopes: hatched band along the sloped wall */}
-      {room.slopes.map((sl) => {
-        const w = along(sl.wall_id, 0)
-        if (!w) return null
-        const d = { x: w.f.inn.x * SLOPE_BAND_MM, y: w.f.inn.y * SLOPE_BAND_MM }
-        const pts = [w.a, w.b, { x: w.b.x + d.x, y: w.b.y + d.y }, { x: w.a.x + d.x, y: w.a.y + d.y }]
-        return (
-          <polygon key={sl.id} points={poly(pts.map(S))} fill="url(#hatch)" fillOpacity={0.6}
-            stroke={stroke('slope', sl.id, '#92400e')} strokeWidth={issueIds.has(sl.id) || isSel('slope', sl.id) ? 2 : 1}
-            onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'slope', id: sl.id }) } }} />
-        )
-      })}
-
-      {/* walls, thickness outward */}
-      {room.walls.map((w, i) => {
-        const [a, b] = wallEnds(i)
-        const f = wallFrame(a, b)
-        const t = w.thickness
-        const o = { x: f.out.x * t, y: f.out.y * t }
-        const quad = [a, b, { x: b.x + o.x, y: b.y + o.y }, { x: a.x + o.x, y: a.y + o.y }]
-        const closure = sketch.closure_wall_id === w.id
-        const hot = tool === 'absorb'
-        return (
-          <g key={w.id}>
-            <polygon points={poly(quad.map(S))}
-              fill={issueIds.has(w.id) ? RED : isSel('wall', w.id) ? '#2563eb' : hot ? '#f59e0b' : closure ? '#a78bfa' : '#6b7280'}
-              fillOpacity={0.85} stroke="none" />
-          </g>
-        )
-      })}
-
-      {/* doors */}
-      {room.doors.map((d) => {
-        const w = along(d.wall_id, d.offset)
-        if (!w) return null
-        const end = { x: w.p.x + w.f.ux * d.width, y: w.p.y + w.f.uy * d.width }
-        const hinge = d.hinge === 'start' ? w.p : end
-        const closed = d.hinge === 'start' ? end : w.p
-        const dir = d.swing === 'in' ? w.f.inn : w.f.out
-        const open = { x: hinge.x + dir.x * d.width, y: hinge.y + dir.y * d.width }
-        const [H, C, O] = [S(hinge), S(closed), S(open)]
-        const cross = (C.x - H.x) * (O.y - H.y) - (C.y - H.y) * (O.x - H.x)
-        const r = d.width * view.s
-        const col = stroke('door', d.id, '#374151')
-        return (
-          <g key={d.id} stroke={col} fill="none" strokeWidth={isSel('door', d.id) || issueIds.has(d.id) ? 2.5 : 1.5}
-            onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'door', id: d.id }) } }}>
-            <line x1={S(w.p).x} y1={S(w.p).y} x2={S(end).x} y2={S(end).y} stroke="#f8fafc" strokeWidth={Math.max(3, w.t * view.s)} />
-            <line x1={H.x} y1={H.y} x2={O.x} y2={O.y} />
-            <path d={`M ${C.x} ${C.y} A ${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${O.x} ${O.y}`} strokeDasharray="4 3" />
-          </g>
-        )
-      })}
-
-      {/* windows: double line across the wall thickness */}
-      {room.windows.map((win) => {
-        const w = along(win.wall_id, win.offset)
-        if (!w) return null
-        const end = { x: w.p.x + w.f.ux * win.width, y: w.p.y + w.f.uy * win.width }
-        const col = stroke('window', win.id, '#0ea5e9')
-        const line = (k: number) => {
-          const o = { x: w.f.out.x * w.t * k, y: w.f.out.y * w.t * k }
-          const a = S({ x: w.p.x + o.x, y: w.p.y + o.y }), b = S({ x: end.x + o.x, y: end.y + o.y })
-          return <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={col} strokeWidth={2} />
-        }
-        return (
-          <g key={win.id} onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'window', id: win.id }) } }}>
-            {line(0.3)}{line(0.7)}
-          </g>
-        )
-      })}
-
-      {/* beams: dashed rectangles */}
-      {room.beams.map((b) => {
-        const f = wallFrame(b.start, b.end)
-        const h = b.width / 2
-        const pts = [
-          { x: b.start.x + f.out.x * h, y: b.start.y + f.out.y * h },
-          { x: b.end.x + f.out.x * h, y: b.end.y + f.out.y * h },
-          { x: b.end.x - f.out.x * h, y: b.end.y - f.out.y * h },
-          { x: b.start.x - f.out.x * h, y: b.start.y - f.out.y * h },
-        ]
-        return (
-          <polygon key={b.id} points={poly(pts.map(S))} fill="none" strokeDasharray="6 4"
-            stroke={stroke('beam', b.id, '#78350f')} strokeWidth={2}
-            onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'beam', id: b.id }) } }} />
-        )
-      })}
-
-      {/* diagonals */}
-      {room.diagonals.map((d) => {
-        const a = room.walls.find((w) => w.id === d.a)?.start
-        const b = room.walls.find((w) => w.id === d.b)?.start
-        if (!a || !b) return null
-        const A = S(a), B = S(b)
-        return (
-          <g key={d.id} stroke={stroke('diagonal', d.id, '#7c3aed')} strokeDasharray="2 4" strokeWidth={1.5}>
-            <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} />
-            <text x={(A.x + B.x) / 2} y={(A.y + B.y) / 2 - 4} fontSize={11} fill="#7c3aed" stroke="none" textAnchor="middle">
-              {formatLength(d.length, unit)} M
-            </text>
-          </g>
-        )
-      })}
-
-      {/* length labels */}
-      {room.walls.map((w, i) => {
-        const [a, b] = wallEnds(i)
-        const f = wallFrame(a, b)
-        const mid = S({ x: (a.x + b.x) / 2 + f.inn.x * 250, y: (a.y + b.y) / 2 + f.inn.y * 250 })
-        const measured = sketch.wall_measurements[w.id] !== undefined
-        return (
-          <text key={w.id} x={mid.x} y={mid.y} fontSize={12} textAnchor="middle" dominantBaseline="middle"
-            fill={issueIds.has(w.id) ? RED : 'currentColor'} style={{ pointerEvents: 'none' }}>
-            {formatLength(wallLength(room, w.id), unit)}
-            {measured && <tspan dx={4} fontSize={9} fontWeight="bold" fill="#16a34a">M</tspan>}
-          </text>
-        )
-      })}
-
-      {/* corner handles */}
-      {tool !== 'draw' && room.walls.map((w) => {
-        const p = S(drag?.id === w.id ? drag.to : w.start)
-        const picked = diagPicked.includes(w.id)
-        return (
-          <circle key={w.id} cx={p.x} cy={p.y} r={picked ? 7 : 5}
-            fill={picked ? '#7c3aed' : isSel('corner', w.id) ? '#2563eb' : '#fff'}
-            stroke="#374151" strokeWidth={1.5} />
-        )
-      })}
+      <PlanScene room={room} sketch={sketch} view={view} unit={unit} tool={tool} issues={issues}
+        selected={selected} select={select} keepout={keepout} keeplow={keeplow} drag={drag} diagPicked={diagPicked} />
 
       {/* draw preview */}
       {tool === 'draw' && drawPts.length > 0 && (
         <g stroke="#2563eb" strokeWidth={2} fill="none">
           <polyline points={poly([...drawPts, ...(cursor ? [cursor] : [])].map(S))} />
           {drawPts.map((p, i) => (
             <circle key={i} cx={S(p).x} cy={S(p).y} r={i === 0 ? 7 : 4} fill="#fff" />
           ))}
           {cursor && drawPts.length > 0 && (
             <text x={S(cursor).x + 10} y={S(cursor).y - 10} fontSize={12} fill="#2563eb" stroke="none">
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/PlanScene.tsx head-t11-fix1/frontend/src/room/PlanScene.tsx
--- head-t11/frontend/src/room/PlanScene.tsx	1969-12-31 19:00:00
+++ head-t11-fix1/frontend/src/room/PlanScene.tsx	2026-11-22 22:07:13
@@ -0,0 +1,192 @@
+import type { Point, Room, RoomIssue, Zone } from '../api/types'
+import { wallLength, wallSegment } from './geometry'
+import { toScreen, wallFrame, type View } from './planView'
+import type { Selection } from './store'
+import { formatLength } from './units'
+import type { Tool } from './PlanEditor'
+
+const RED = '#dc2626'
+const SLOPE_BAND_MM = 400
+const poly = (pts: Point[]) => pts.map((p) => `${p.x},${p.y}`).join(' ')
+
+interface Props {
+  room: Room
+  sketch: Room
+  view: View
+  unit: 'cm' | 'in'
+  tool: Tool
+  issues: RoomIssue[]
+  selected: Selection
+  select: (s: Selection) => void
+  keepout: Zone[]
+  keeplow: Zone[]
+  drag: { id: string; to: Point } | null
+  diagPicked: string[]
+}
+
+/** The static drawing of the room: zones, walls, openings, beams, diagonals, labels and corner handles. */
+export default function PlanScene({ room, sketch, view, unit, tool, issues, selected, select, keepout, keeplow, drag, diagPicked }: Props) {
+  const issueIds = new Set(issues.map((i) => i.element_id).filter(Boolean) as string[])
+  const S = (p: Point) => toScreen(view, p)
+  const wallEnds = (i: number): [Point, Point] => wallSegment(room, room.walls[i].id)
+  const isSel = (kind: string, id: string) => selected?.kind === kind && selected.id === id
+  const stroke = (kind: string, id: string, base: string) =>
+    issueIds.has(id) ? RED : isSel(kind, id) ? '#2563eb' : base
+  const along = (wallId: string, offset: number) => {
+    const i = room.walls.findIndex((w) => w.id === wallId)
+    if (i < 0) return null
+    const [a, b] = wallEnds(i)
+    const f = wallFrame(a, b)
+    return { a, b, f, p: { x: a.x + f.ux * offset, y: a.y + f.uy * offset }, t: room.walls[i].thickness }
+  }
+  return (
+    <>
+  <defs>
+    <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
+      <line x1="0" y1="0" x2="0" y2="8" stroke="#92400e" strokeWidth="2" />
+    </pattern>
+  </defs>
+
+  {keepout.map((z, i) => (
+    <polygon key={`ko${i}`} points={poly(z.polygon.map(S))} fill="#ef4444" fillOpacity={0.15} />
+  ))}
+  {keeplow.map((z, i) => (
+    <polygon key={`kl${i}`} points={poly(z.polygon.map(S))} fill="#3b82f6" fillOpacity={0.15} />
+  ))}
+
+  {/* floor */}
+  <polygon points={poly(room.walls.map((w) => S(w.start)))} fill="#8881" stroke="none" />
+
+  {/* slopes: hatched band along the sloped wall */}
+  {room.slopes.map((sl) => {
+    const w = along(sl.wall_id, 0)
+    if (!w) return null
+    const d = { x: w.f.inn.x * SLOPE_BAND_MM, y: w.f.inn.y * SLOPE_BAND_MM }
+    const pts = [w.a, w.b, { x: w.b.x + d.x, y: w.b.y + d.y }, { x: w.a.x + d.x, y: w.a.y + d.y }]
+    return (
+      <polygon key={sl.id} data-child="1" points={poly(pts.map(S))} fill="url(#hatch)" fillOpacity={0.6}
+        stroke={stroke('slope', sl.id, '#92400e')} strokeWidth={issueIds.has(sl.id) || isSel('slope', sl.id) ? 2 : 1}
+        onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'slope', id: sl.id }) } }} />
+    )
+  })}
+
+  {/* walls, thickness outward */}
+  {room.walls.map((w, i) => {
+    const [a, b] = wallEnds(i)
+    const f = wallFrame(a, b)
+    const t = w.thickness
+    const o = { x: f.out.x * t, y: f.out.y * t }
+    const quad = [a, b, { x: b.x + o.x, y: b.y + o.y }, { x: a.x + o.x, y: a.y + o.y }]
+    const closure = sketch.closure_wall_id === w.id
+    const hot = tool === 'absorb'
+    return (
+      <g key={w.id}>
+        <polygon points={poly(quad.map(S))}
+          fill={issueIds.has(w.id) ? RED : isSel('wall', w.id) ? '#2563eb' : hot ? '#f59e0b' : closure ? '#a78bfa' : '#6b7280'}
+          fillOpacity={0.85} stroke="none" />
+      </g>
+    )
+  })}
+
+  {/* doors */}
+  {room.doors.map((d) => {
+    const w = along(d.wall_id, d.offset)
+    if (!w) return null
+    const end = { x: w.p.x + w.f.ux * d.width, y: w.p.y + w.f.uy * d.width }
+    const hinge = d.hinge === 'start' ? w.p : end
+    const closed = d.hinge === 'start' ? end : w.p
+    const dir = d.swing === 'in' ? w.f.inn : w.f.out
+    const open = { x: hinge.x + dir.x * d.width, y: hinge.y + dir.y * d.width }
+    const [H, C, O] = [S(hinge), S(closed), S(open)]
+    const cross = (C.x - H.x) * (O.y - H.y) - (C.y - H.y) * (O.x - H.x)
+    const r = d.width * view.s
+    const col = stroke('door', d.id, '#374151')
+    return (
+      <g key={d.id} data-child="1" data-testid={`door-${d.id}`} stroke={col} fill="none" strokeWidth={isSel('door', d.id) || issueIds.has(d.id) ? 2.5 : 1.5}
+        onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'door', id: d.id }) } }}>
+        <line x1={S(w.p).x} y1={S(w.p).y} x2={S(end).x} y2={S(end).y} stroke="#f8fafc" strokeWidth={Math.max(3, w.t * view.s)} />
+        <line x1={H.x} y1={H.y} x2={O.x} y2={O.y} />
+        <path d={`M ${C.x} ${C.y} A ${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${O.x} ${O.y}`} strokeDasharray="4 3" />
+      </g>
+    )
+  })}
+
+  {/* windows: double line across the wall thickness */}
+  {room.windows.map((win) => {
+    const w = along(win.wall_id, win.offset)
+    if (!w) return null
+    const end = { x: w.p.x + w.f.ux * win.width, y: w.p.y + w.f.uy * win.width }
+    const col = stroke('window', win.id, '#0ea5e9')
+    const line = (k: number) => {
+      const o = { x: w.f.out.x * w.t * k, y: w.f.out.y * w.t * k }
+      const a = S({ x: w.p.x + o.x, y: w.p.y + o.y }), b = S({ x: end.x + o.x, y: end.y + o.y })
+      return <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={col} strokeWidth={2} />
+    }
+    return (
+      <g key={win.id} data-child="1" onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'window', id: win.id }) } }}>
+        {line(0.3)}{line(0.7)}
+      </g>
+    )
+  })}
+
+  {/* beams: dashed rectangles */}
+  {room.beams.map((b) => {
+    const f = wallFrame(b.start, b.end)
+    const h = b.width / 2
+    const pts = [
+      { x: b.start.x + f.out.x * h, y: b.start.y + f.out.y * h },
+      { x: b.end.x + f.out.x * h, y: b.end.y + f.out.y * h },
+      { x: b.end.x - f.out.x * h, y: b.end.y - f.out.y * h },
+      { x: b.start.x - f.out.x * h, y: b.start.y - f.out.y * h },
+    ]
+    return (
+      <polygon key={b.id} data-child="1" points={poly(pts.map(S))} fill="none" strokeDasharray="6 4"
+        stroke={stroke('beam', b.id, '#78350f')} strokeWidth={2}
+        onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'beam', id: b.id }) } }} />
+    )
+  })}
+
+  {/* diagonals */}
+  {room.diagonals.map((d) => {
+    const a = room.walls.find((w) => w.id === d.a)?.start
+    const b = room.walls.find((w) => w.id === d.b)?.start
+    if (!a || !b) return null
+    const A = S(a), B = S(b)
+    return (
+      <g key={d.id} stroke={stroke('diagonal', d.id, '#7c3aed')} strokeDasharray="2 4" strokeWidth={1.5}>
+        <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} />
+        <text x={(A.x + B.x) / 2} y={(A.y + B.y) / 2 - 4} fontSize={11} fill="#7c3aed" stroke="none" textAnchor="middle">
+          {formatLength(d.length, unit)} M
+        </text>
+      </g>
+    )
+  })}
+
+  {/* length labels */}
+  {room.walls.map((w, i) => {
+    const [a, b] = wallEnds(i)
+    const f = wallFrame(a, b)
+    const mid = S({ x: (a.x + b.x) / 2 + f.inn.x * 250, y: (a.y + b.y) / 2 + f.inn.y * 250 })
+    const measured = sketch.wall_measurements[w.id] !== undefined
+    return (
+      <text key={w.id} x={mid.x} y={mid.y} fontSize={12} textAnchor="middle" dominantBaseline="middle"
+        fill={issueIds.has(w.id) ? RED : 'currentColor'} style={{ pointerEvents: 'none' }}>
+        {formatLength(wallLength(room, w.id), unit)}
+        {measured && <tspan dx={4} fontSize={9} fontWeight="bold" fill="#16a34a">M</tspan>}
+      </text>
+    )
+  })}
+
+  {/* corner handles */}
+  {tool !== 'draw' && room.walls.map((w) => {
+    const p = S(drag?.id === w.id ? drag.to : w.start)
+    const picked = diagPicked.includes(w.id)
+    return (
+      <circle key={w.id} cx={p.x} cy={p.y} r={picked ? 7 : 5}
+        fill={picked ? '#7c3aed' : isSel('corner', w.id) ? '#2563eb' : '#fff'}
+        stroke="#374151" strokeWidth={1.5} />
+    )
+  })}
+    </>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/ProjectPage.tsx head-t11-fix1/frontend/src/room/ProjectPage.tsx
--- head-t11/frontend/src/room/ProjectPage.tsx	2026-11-22 21:10:48
+++ head-t11-fix1/frontend/src/room/ProjectPage.tsx	2026-11-22 22:07:13
@@ -1,52 +1,55 @@
 import { useEffect, useState } from 'react'
 import { useParams } from 'react-router-dom'
 import ClosureBanner from './ClosureBanner'
 import DiagonalPanel from './panels/DiagonalPanel'
 import WallPanel from './panels/WallPanel'
 import PlanEditor, { type Tool } from './PlanEditor'
 import { rectangleRoom } from './geometry'
-import { roomFromCorners } from './roomEdit'
+import { areAdjacent, hasContent, roomFromCorners } from './roomEdit'
 import { useRoomStore } from './store'
 import { LengthParseError, parseLength } from './units'
 
 export default function ProjectPage() {
   const { id } = useParams()
   const s = useRoomStore()
   const [tool, setTool] = useState<Tool>('select')
   const [picked, setPicked] = useState<string[]>([])
   const [showRect, setShowRect] = useState(false)
   const [w, setW] = useState('')
   const [l, setL] = useState('')
+  const [fitSignal, setFitSignal] = useState(0)
+  const [diagMsg, setDiagMsg] = useState<string | null>(null)
   const [rectErr, setRectErr] = useState<string | null>(null)
 
   useEffect(() => {
     if (id) void useRoomStore.getState().load(id)
     return () => useRoomStore.getState().reset()
   }, [id])
 
   const sketch = s.project?.room
   const changeTool = (t: Tool) => {
     setTool(t)
     setPicked([])
+    setDiagMsg(null)
   }
 
   const makeRect = () => {
     if (!sketch) return
     try {
       const width = parseLength(w, s.unit)
       const length = parseLength(l, s.unit)
-      const hasStuff = sketch.doors.length + sketch.windows.length + sketch.slopes.length + sketch.beams.length > 0
-      if (hasStuff && !window.confirm('Replace the room? Doors, windows and other items will be removed.')) return
+      if (hasContent(sketch) && !window.confirm('Replace the room? Your measurements, doors, windows and other items will be removed.')) return
       const r = rectangleRoom(width, length)
       s.setRoom(roomFromCorners(sketch, r.walls.map((x) => x.start)))
       s.select(null)
+      setFitSignal((n) => n + 1)
       setShowRect(false)
       setRectErr(null)
     } catch (e) {
       setRectErr(e instanceof LengthParseError ? e.message : String(e))
     }
   }
 
   if (s.loadError) return <p className="form-error">Could not open this project: {s.loadError}</p>
   if (!s.project || !sketch) return <p>Loading…</p>
 
@@ -60,20 +63,21 @@
       {s.saveError && <div className="warn-banner" role="alert">Not saved: {s.saveError}</div>}
       {s.computeError && (
         <div className="warn-banner" role="alert">Could not update the room (results may be out of date): {s.computeError}</div>
       )}
 
       <div className="toolbar">
         <strong>{s.project.name}</strong>
         <button aria-pressed={tool === 'select'} onClick={() => changeTool('select')}>Select</button>
         <button aria-pressed={tool === 'draw'} onClick={() => changeTool('draw')}>Draw room</button>
         <button aria-pressed={showRect} onClick={() => setShowRect(!showRect)}>Rectangle room</button>
+        <button onClick={() => setFitSignal((n) => n + 1)}>Fit</button>
         <label>Units{' '}
           <select value={s.unit} onChange={(e) => s.setUnit(e.target.value as 'cm' | 'in')}>
             <option value="cm">cm</option>
             <option value="in">inches</option>
           </select>
         </label>
         {tool === 'draw' && <span>Click corners; click the first corner to close; Shift turns off angle snap; Esc cancels.</span>}
         {tool === 'absorb' && <span>Click the wall that should absorb the gap.</span>}
       </div>
       {showRect && (
@@ -84,35 +88,44 @@
           <button onClick={makeRect}>Create</button>
           {rectErr && <span className="form-error">{rectErr}</span>}
         </div>
       )}
 
       <ClosureBanner
         gapMm={s.gapMm}
         residuals={s.residuals}
         unit={s.unit}
         wallIds={sketch.walls.map((x) => x.id)}
+        closureWallId={sketch.closure_wall_id}
         onChooseAbsorb={() => changeTool('absorb')}
         onAddDiagonal={() => changeTool('diagonal')}
       />
 
       <div className="project-layout">
         <PlanEditor
           tool={tool}
           onToolChange={changeTool}
           diagPicked={picked}
-          onCornerPicked={(cid) => setPicked((p) => (p.length >= 2 || p.includes(cid) ? p : [...p, cid]))}
+          fitSignal={fitSignal}
+          onCornerPicked={(cid) => {
+            if (picked.length === 1 && areAdjacent(sketch, picked[0], cid)) {
+              setDiagMsg('Those corners share a wall. Pick two corners that are not next to each other.')
+              return
+            }
+            setDiagMsg(null)
+            setPicked((p) => (p.length >= 2 || p.includes(cid) ? p : [...p, cid]))
+          }}
         />
         <div className="view3d-placeholder">3D view</div>
         <aside className="side-panels">
           <WallPanel />
-          <DiagonalPanel active={tool === 'diagonal'} picked={picked} onStart={() => changeTool('diagonal')} onDone={() => changeTool('select')} />
+          <DiagonalPanel active={tool === 'diagonal'} picked={picked} message={diagMsg} onStart={() => changeTool('diagonal')} onDone={() => changeTool('select')} />
           {s.issues.length > 0 && (
             <section>
               <h3>Issues</h3>
               <ul>{s.issues.map((i, k) => <li key={k}>{i.message}</li>)}</ul>
             </section>
           )}
           {/* Task 12: openings / ceiling / surfaces panels go here */}
         </aside>
       </div>
     </div>
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/geometry.ts head-t11-fix1/frontend/src/room/geometry.ts
--- head-t11/frontend/src/room/geometry.ts	2026-11-22 20:32:30
+++ head-t11-fix1/frontend/src/room/geometry.ts	2026-11-22 22:05:44
@@ -67,21 +67,21 @@
   // Project the cursor onto the snapped ray so the point never runs ahead of it.
   const proj = (dx * sx + dy * sy) / Math.hypot(sx, sy)
   if (sx !== 0 && sy !== 0) {
     const c = roundTo(proj / Math.SQRT2, opts.gridMm)
     return { x: prev.x + sx * c, y: prev.y + sy * c }
   }
   const c = roundTo(proj, opts.gridMm)
   return { x: prev.x + sx * c, y: prev.y + sy * c }
 }
 
-function distToSegment(px: number, py: number, a: Point, b: Point): number {
+export function distToSegment(px: number, py: number, a: Point, b: Point): number {
   const dx = b.x - a.x
   const dy = b.y - a.y
   const len2 = dx * dx + dy * dy
   const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2))
   return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
 }
 
 /** Port of backend height_at (counter-clockwise room). */
 export function heightAt(room: Room, x: number, y: number): number {
   let h = room.ceiling_height
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/panels/DiagonalPanel.tsx head-t11-fix1/frontend/src/room/panels/DiagonalPanel.tsx
--- head-t11/frontend/src/room/panels/DiagonalPanel.tsx	2026-11-22 21:10:48
+++ head-t11-fix1/frontend/src/room/panels/DiagonalPanel.tsx	2026-11-22 22:07:13
@@ -1,23 +1,24 @@
 import { useState } from 'react'
 import { useRoomStore } from '../store'
 import { addDiagonal } from '../roomEdit'
 import { formatLength, LengthParseError, parseLength } from '../units'
 
 interface Props {
   active: boolean
   picked: string[]
+  message?: string | null
   onStart: () => void
   onDone: () => void
 }
 
-export default function DiagonalPanel({ active, picked, onStart, onDone }: Props) {
+export default function DiagonalPanel({ active, picked, message = null, onStart, onDone }: Props) {
   const project = useRoomStore((s) => s.project)
   const residuals = useRoomStore((s) => s.residuals)
   const unit = useRoomStore((s) => s.unit)
   const setRoom = useRoomStore((s) => s.setRoom)
   const [text, setText] = useState('')
   const [err, setErr] = useState<string | null>(null)
   const sketch = project?.room
   if (!sketch) return null
   const num = (id: string) => sketch.walls.findIndex((w) => w.id === id) + 1
 
@@ -55,14 +56,15 @@
       {active && picked.length < 2 && <p>Click two corners ({picked.length}/2).</p>}
       {active && picked.length === 2 && (
         <div className="form-actions">
           <span>Corner {num(picked[0])} to corner {num(picked[1])}</span>
           <input aria-label="Diagonal length" placeholder="Length" value={text} onChange={(e) => setText(e.target.value)}
             onKeyDown={(e) => { if (e.key === 'Enter') submit() }} />
           <button onClick={submit}>Add</button>
         </div>
       )}
       {active && <button onClick={onDone}>Cancel</button>}
+      {message && <p className="form-error">{message}</p>}
       {err && <p className="form-error">{err}</p>}
     </section>
   )
 }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/panels/WallPanel.test.tsx head-t11-fix1/frontend/src/room/panels/WallPanel.test.tsx
--- head-t11/frontend/src/room/panels/WallPanel.test.tsx	1969-12-31 19:00:00
+++ head-t11-fix1/frontend/src/room/panels/WallPanel.test.tsx	2026-11-22 22:06:10
@@ -0,0 +1,58 @@
+import { afterEach, describe, expect, it, vi } from 'vitest'
+import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
+import type { Project } from '../../api/types'
+import { rectangleRoom } from '../geometry'
+import { useRoomStore } from '../store'
+import WallPanel from './WallPanel'
+
+const base = rectangleRoom(4000, 3000)
+const project = (measure: Record<string, number>): Project => ({
+  schema_version: 1, id: 'p1', name: 'P', created_at: 'x', updated_at: 'x',
+  room: { ...base, wall_measurements: measure },
+})
+
+function setup(unit: 'cm' | 'in', measure: Record<string, number>) {
+  const setRoom = vi.fn()
+  useRoomStore.setState({ project: project(measure), exact: null, unit, selected: { kind: 'wall', id: 'w1' }, setRoom })
+  render(<WallPanel />)
+  return { setRoom, input: screen.getByLabelText(/Length \(tape measure\)/) as HTMLInputElement }
+}
+
+afterEach(() => { cleanup(); useRoomStore.getState().reset() })
+
+describe('WallPanel', () => {
+  it('focus + blur without typing does not commit (no measurement created)', () => {
+    const { setRoom, input } = setup('cm', {})
+    fireEvent.focus(input)
+    fireEvent.blur(input)
+    expect(setRoom).not.toHaveBeenCalled()
+  })
+
+  it('in inches, focus + blur on a 3032 measurement leaves 3032', () => {
+    const { setRoom, input } = setup('in', { w1: 3032 })
+    fireEvent.focus(input)
+    fireEvent.blur(input)
+    expect(setRoom).not.toHaveBeenCalled()
+    expect(useRoomStore.getState().project!.room.wall_measurements.w1).toBe(3032)
+  })
+
+  it('typing a different length commits it; typing the stored value does not', () => {
+    const { setRoom, input } = setup('cm', { w1: 4000 })
+    fireEvent.change(input, { target: { value: '400' } })
+    fireEvent.blur(input)
+    expect(setRoom).not.toHaveBeenCalled()
+    fireEvent.change(input, { target: { value: '401.5' } })
+    fireEvent.blur(input)
+    expect(setRoom).toHaveBeenCalledTimes(1)
+    expect(setRoom.mock.calls[0][0].wall_measurements).toEqual({ w1: 4015 })
+  })
+
+  it('shows the updated drawn length after the geometry changes', () => {
+    const { input } = setup('cm', {})
+    expect(input.value).toBe('400.0 cm')
+    const p = project({})
+    p.room = { ...p.room, walls: p.room.walls.map((w, i) => (i === 1 ? { ...w, start: { x: 4500, y: 0 } } : w)) }
+    act(() => useRoomStore.setState({ project: p }))
+    expect((screen.getByLabelText(/Length \(tape measure\)/) as HTMLInputElement).value).toBe('450.0 cm')
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/panels/WallPanel.tsx head-t11-fix1/frontend/src/room/panels/WallPanel.tsx
--- head-t11/frontend/src/room/panels/WallPanel.tsx	2026-11-22 21:10:48
+++ head-t11-fix1/frontend/src/room/panels/WallPanel.tsx	2026-11-22 22:06:01
@@ -7,68 +7,80 @@
   const project = useRoomStore((s) => s.project)
   const exact = useRoomStore((s) => s.exact)
   const selected = useRoomStore((s) => s.selected)
   const unit = useRoomStore((s) => s.unit)
   const setRoom = useRoomStore((s) => s.setRoom)
   const sketch = project?.room ?? null
   const room = exact ?? sketch
   const id = selected?.kind === 'wall' ? selected.id : null
   const wall = id && sketch ? sketch.walls.find((w) => w.id === id) : undefined
 
-  const [len, setLen] = useState('')
-  const [thick, setThick] = useState('')
+  // null = the user is not editing; the field then always shows the current stored/drawn value
+  const [lenText, setLenText] = useState<string | null>(null)
+  const [thickText, setThickText] = useState<string | null>(null)
   const [err, setErr] = useState<string | null>(null)
 
   useEffect(() => {
+    setLenText(null)
+    setThickText(null)
     setErr(null)
-    if (!id || !room || !wall) return
-    const measured = sketch!.wall_measurements[id]
-    setLen(formatLength(measured ?? wallLength(room, id), unit))
-    setThick(formatLength(wall.thickness, unit))
-  }, [id, unit, wall?.thickness, sketch?.wall_measurements[id ?? '']]) // eslint-disable-line react-hooks/exhaustive-deps
+  }, [id, unit])
 
   if (!sketch || !room || !id || !wall) return null
   const n = sketch.walls.findIndex((w) => w.id === id) + 1
-  const measured = sketch.wall_measurements[id] !== undefined
+  const stored = sketch.wall_measurements[id]
+  const measured = stored !== undefined
+  const shownLen = formatLength(stored ?? wallLength(room, id), unit)
+  const shownThick = formatLength(wall.thickness, unit)
 
+  const fail = (e: unknown) => setErr(e instanceof LengthParseError ? e.message : String(e))
+
   const commitLen = () => {
+    if (lenText === null) return
+    if (lenText === shownLen) return setLenText(null) // untouched text: never re-round a stored value
     try {
-      const mm = parseLength(len, unit)
+      const mm = parseLength(lenText, unit)
       setErr(null)
-      setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } })
+      setLenText(null)
+      if (mm !== stored) setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } })
     } catch (e) {
-      setErr(e instanceof LengthParseError ? e.message : String(e))
+      fail(e)
     }
   }
   const commitThick = () => {
+    if (thickText === null) return
+    if (thickText === shownThick) return setThickText(null)
     try {
-      const mm = parseLength(thick, unit)
+      const mm = parseLength(thickText, unit)
       setErr(null)
-      setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) })
+      setThickText(null)
+      if (mm !== wall.thickness) {
+        setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) })
+      }
     } catch (e) {
-      setErr(e instanceof LengthParseError ? e.message : String(e))
+      fail(e)
     }
   }
   const clear = () => {
     const { [id]: _gone, ...rest } = sketch.wall_measurements
     setRoom({ ...sketch, wall_measurements: rest })
   }
   const enter = (fn: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter') fn() }
 
   return (
     <section className="wall-panel">
       <h3>Wall {n}</h3>
       <label>Length (tape measure)
-        <input value={len} onChange={(e) => setLen(e.target.value)} onBlur={commitLen} onKeyDown={enter(commitLen)} />
+        <input value={lenText ?? shownLen} onChange={(e) => setLenText(e.target.value)} onBlur={commitLen} onKeyDown={enter(commitLen)} />
       </label>
       <label>Thickness
-        <input value={thick} onChange={(e) => setThick(e.target.value)} onBlur={commitThick} onKeyDown={enter(commitThick)} />
+        <input value={thickText ?? shownThick} onChange={(e) => setThickText(e.target.value)} onBlur={commitThick} onKeyDown={enter(commitThick)} />
       </label>
       {err && <p className="form-error">{err}</p>}
       <div className="form-actions">
         <button onClick={() => setRoom({ ...sketch, closure_wall_id: id })} disabled={sketch.closure_wall_id === id}>
           {sketch.closure_wall_id === id ? 'This wall absorbs the gap' : 'Use this wall to absorb the gap'}
         </button>
         <button onClick={clear} disabled={!measured}>Clear measurement</button>
       </div>
     </section>
   )
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/planView.ts head-t11-fix1/frontend/src/room/planView.ts
--- head-t11/frontend/src/room/planView.ts	2026-11-22 20:36:49
+++ head-t11-fix1/frontend/src/room/planView.ts	2026-11-22 22:06:26
@@ -1,11 +1,12 @@
 import type { Point, Room } from '../api/types'
+import { wallSegment } from './geometry'
 
 /** Screen = (tx + x*s, ty - y*s): world y points up, screen y points down. */
 export interface View {
   tx: number
   ty: number
   s: number
 }
 
 export const toScreen = (v: View, p: Point): Point => ({ x: v.tx + p.x * v.s, y: v.ty - p.y * v.s })
 export const toWorld = (v: View, sx: number, sy: number): Point => ({ x: (sx - v.tx) / v.s, y: (v.ty - sy) / v.s })
@@ -43,39 +44,39 @@
     const p = toScreen(v, w.start)
     const d = Math.hypot(p.x - sx, p.y - sy)
     if (d <= bestD) {
       best = w.id
       bestD = d
     }
   }
   return best
 }
 
-export function distToSegment(p: Point, a: Point, b: Point): number {
-  const dx = b.x - a.x, dy = b.y - a.y
-  const len2 = dx * dx + dy * dy
-  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
-  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
-}
-
-/** Id of the wall nearest the screen point within tolPx, else null. */
+/**
+ * Id of the wall whose drawn band (interior face out to its thickness) is within tolPx of the screen point.
+ */
 export function hitWall(room: Room, v: View, sx: number, sy: number, tolPx = 8): string | null {
-  const n = room.walls.length
-  const p = { x: sx, y: sy }
+  const p = toWorld(v, sx, sy)
   let best: string | null = null
   let bestD = tolPx
-  room.walls.forEach((w, i) => {
-    const d = distToSegment(p, toScreen(v, w.start), toScreen(v, room.walls[(i + 1) % n].start))
-    if (d <= bestD) {
+  for (const w of room.walls) {
+    const [a, b] = wallSegment(room, w.id)
+    const f = wallFrame(a, b)
+    const t = (p.x - a.x) * f.ux + (p.y - a.y) * f.uy
+    const d = (p.x - a.x) * f.out.x + (p.y - a.y) * f.out.y // > 0 is outside the room
+    const along = t < 0 ? -t : t > f.len ? t - f.len : 0
+    const across = d < 0 ? -d : d > w.thickness ? d - w.thickness : 0
+    const px = Math.hypot(along, across) * v.s
+    if (px <= bestD) {
       best = w.id
-      bestD = d
+      bestD = px
     }
-  })
+  }
   return best
 }
 
 /** Unit vectors along a wall and the outward normal (right of travel for a counter-clockwise room). */
 export function wallFrame(a: Point, b: Point) {
   const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
   const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len
   return { ux, uy, out: { x: uy, y: -ux }, inn: { x: -uy, y: ux }, len }
 }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/roomEdit.test.ts head-t11-fix1/frontend/src/room/roomEdit.test.ts
--- head-t11/frontend/src/room/roomEdit.test.ts	2026-11-22 20:36:49
+++ head-t11-fix1/frontend/src/room/roomEdit.test.ts	2026-11-22 22:06:26
@@ -1,47 +1,108 @@
 import { describe, expect, it } from 'vitest'
 import { rectangleRoom } from './geometry'
-import { addDiagonal, insertCorner, removeCorner, roomFromCorners } from './roomEdit'
+import { addDiagonal, areAdjacent, hasContent, insertCorner, removeCorner, removeCornerLoses, roomFromCorners } from './roomEdit'
+import type { Door, Window as Win } from '../api/types'
 import { fitView, hitCorner, hitWall, toScreen, toWorld, zoomAt } from './planView'
 
 const r = rectangleRoom(4000, 3000)
 
 describe('roomEdit', () => {
   it('insertCorner adds a midpoint corner with a fresh id and drops the split wall measurement', () => {
     const out = insertCorner({ ...r, wall_measurements: { w1: 4000, w2: 3000 } }, 'w1')
     expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w5', 'w2', 'w3', 'w4'])
     expect(out.walls[1].start).toEqual({ x: 2000, y: 0 })
     expect(out.wall_measurements).toEqual({ w2: 3000 })
   })
 
   it('removeCorner needs more than 3 walls and cleans references', () => {
-    const room = { ...r, wall_measurements: { w1: 1, w2: 2, w3: 3 }, closure_wall_id: 'w1' }
+    const room = { ...r, wall_measurements: { w1: 1, w2: 2, w3: 3 }, closure_wall_id: 'w2' }
+    expect(removeCornerLoses(room, 'w2')).toBe(true)
     const out = removeCorner(room, 'w2')
     expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w3', 'w4'])
     expect(out.wall_measurements).toEqual({ w3: 3 })
     expect(out.closure_wall_id).toBeNull()
     expect(removeCorner(out, 'w3')).toBe(out)
   })
 
   it('roomFromCorners keeps ceiling and surfaces', () => {
     const base = { ...r, ceiling_height: 2700 }
     const out = roomFromCorners(base, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }])
     expect(out.ceiling_height).toBe(2700)
     expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w2', 'w3'])
   })
 
   it('addDiagonal gives unique ids', () => {
     const out = addDiagonal(addDiagonal(r, 'w1', 'w3', 5000), 'w2', 'w4', 5000)
     expect(out.diagonals.map((d) => d.id)).toEqual(['d1', 'd2'])
   })
 })
 
+const door = (id: string, wall_id: string, offset: number): Door => ({
+  id, wall_id, offset, width: 900, height: 2000, hinge: 'start', swing: 'in',
+})
+const win = (id: string, wall_id: string, offset: number): Win => ({
+  id, wall_id, offset, width: 800, sill_height: 900, height: 1200,
+})
+
+describe('openings on corner edits', () => {
+  it('removeCorner keeps the previous wall elements and moves the removed wall openings onto the merged wall', () => {
+    // remove corner w2 (4000,0): w1 now runs (0,0)->(4000,3000); w2 ran (4000,0)->(4000,3000)
+    const room = { ...r, doors: [door('d1', 'w1', 500), door('d2', 'w2', 600)], windows: [win('x1', 'w2', 1000), win('x2', 'w3', 100)] }
+    const out = removeCorner(room, 'w2')
+    expect(out.doors.find((d) => d.id === 'd1')).toMatchObject({ wall_id: 'w1', offset: 500 })
+    const d2 = out.doors.find((d) => d.id === 'd2')!
+    expect(d2.wall_id).toBe('w1')
+    // physical point (4000,600) projected on the (0,0)->(4000,3000) segment (unit 0.8,0.6)
+    expect(d2.offset).toBe(Math.round(4000 * 0.8 + 600 * 0.6))
+    expect(out.windows.find((d) => d.id === 'x2')).toMatchObject({ wall_id: 'w3', offset: 100 })
+    expect(out.windows.find((d) => d.id === 'x1')!.wall_id).toBe('w1')
+  })
+
+  it('removeCorner does not need confirmation when nothing is lost', () => {
+    expect(removeCornerLoses({ ...r, doors: [door('d1', 'w1', 500)] }, 'w2')).toBe(false)
+  })
+
+  it('insertCorner moves openings past the midpoint to the new wall and keeps straddlers', () => {
+    const room = { ...r, doors: [door('d1', 'w1', 500), door('d2', 'w1', 2500), door('d3', 'w1', 1800)] }
+    const out = insertCorner(room, 'w1')
+    expect(out.doors.find((d) => d.id === 'd1')).toMatchObject({ wall_id: 'w1', offset: 500 })
+    expect(out.doors.find((d) => d.id === 'd2')).toMatchObject({ wall_id: 'w5', offset: 500 })
+    expect(out.doors.find((d) => d.id === 'd3')).toMatchObject({ wall_id: 'w1', offset: 1800 })
+  })
+
+  it('insertCorner copies a slope onto the new half', () => {
+    const out = insertCorner({ ...r, slopes: [{ id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 }] }, 'w1')
+    expect(out.slopes.map((s) => s.wall_id).sort()).toEqual(['w1', 'w5'])
+  })
+})
+
+describe('room replacement helpers', () => {
+  it('hasContent', () => {
+    expect(hasContent(r)).toBe(false)
+    expect(hasContent({ ...r, wall_measurements: { w1: 4000 } })).toBe(true)
+    expect(hasContent({ ...r, closure_wall_id: 'w1' })).toBe(true)
+    expect(hasContent(addDiagonal(r, 'w1', 'w3', 5000))).toBe(true)
+    expect(hasContent({ ...r, doors: [door('d1', 'w1', 0)] })).toBe(true)
+  })
+  it('roomFromCorners keeps the most common wall thickness', () => {
+    const base = { ...r, walls: r.walls.map((w, i) => ({ ...w, thickness: i === 0 ? 100 : 200 })) }
+    const out = roomFromCorners(base, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }])
+    expect(out.walls.every((w) => w.thickness === 200)).toBe(true)
+  })
+  it('areAdjacent', () => {
+    expect(areAdjacent(r, 'w1', 'w2')).toBe(true)
+    expect(areAdjacent(r, 'w4', 'w1')).toBe(true)
+    expect(areAdjacent(r, 'w1', 'w3')).toBe(false)
+  })
+})
+
 describe('planView', () => {
   const v = fitView(r.walls.map((w) => w.start), 800, 600)
   it('fitView contains the room and round-trips coordinates', () => {
     const p = toScreen(v, { x: 4000, y: 3000 })
     expect(p.x).toBeLessThan(800)
     expect(p.y).toBeGreaterThan(0)
     const w = toWorld(v, p.x, p.y)
     expect(w.x).toBeCloseTo(4000)
     expect(w.y).toBeCloseTo(3000)
   })
@@ -52,12 +113,15 @@
     expect(after.x).toBeCloseTo(before.x)
     expect(after.y).toBeCloseTo(before.y)
   })
   it('hit testing', () => {
     const c = toScreen(v, { x: 4000, y: 0 })
     expect(hitCorner(r, v, c.x + 3, c.y - 3)).toBe('w2')
     const m = toScreen(v, { x: 4000, y: 1500 })
     expect(hitCorner(r, v, m.x, m.y)).toBeNull()
     expect(hitWall(r, v, m.x + 2, m.y)).toBe('w2')
     expect(hitWall(r, v, 400, 300)).toBeNull()
+    // inside the drawn band (50 mm outside the interior face, thickness 100)
+    const band = toScreen(v, { x: 4050, y: 1500 })
+    expect(hitWall(r, v, band.x, band.y, 0)).toBe('w2')
   })
 })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t11/frontend/src/room/roomEdit.ts head-t11-fix1/frontend/src/room/roomEdit.ts
--- head-t11/frontend/src/room/roomEdit.ts	2026-11-22 20:36:49
+++ head-t11-fix1/frontend/src/room/roomEdit.ts	2026-11-22 22:05:44
@@ -1,64 +1,149 @@
 import type { Point, Room } from '../api/types'
 import { rectangleRoom } from './geometry'
 
 function nextWallId(room: Room): string {
   let n = room.walls.length + 1
   while (room.walls.some((w) => w.id === `w${n}`)) n++
   return `w${n}`
 }
 
-/** Insert a corner at the midpoint of a wall. The split wall's measurement no longer applies, so it is dropped. */
+const uniqueId = (taken: Set<string>, base: string) => {
+  let id = base
+  for (let k = 2; taken.has(id); k++) id = `${base}-${k}`
+  return id
+}
+
+/**
+ * Insert a corner at the midpoint of a wall. The split wall's measurement no longer applies, so it is dropped.
+ * Doors/windows that start at or past the midpoint move to the new second half (offset - half). An opening that
+ * straddles the midpoint stays on the first wall; validation flags it. A slope applies to a whole wall, so the
+ * new half gets a copy of it.
+ */
 export function insertCorner(room: Room, wallId: string): Room {
   const i = room.walls.findIndex((w) => w.id === wallId)
   if (i < 0) return room
   const a = room.walls[i].start
   const b = room.walls[(i + 1) % room.walls.length].start
   const mid: Point = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }
+  const half = Math.hypot(mid.x - a.x, mid.y - a.y)
+  const newId = nextWallId(room)
   const walls = [...room.walls]
-  walls.splice(i + 1, 0, { id: nextWallId(room), start: mid, thickness: room.walls[i].thickness })
+  walls.splice(i + 1, 0, { id: newId, start: mid, thickness: room.walls[i].thickness })
   const { [wallId]: _dropped, ...measurements } = room.wall_measurements
-  return { ...room, walls, wall_measurements: measurements }
+  const move = <T extends { wall_id: string; offset: number }>(items: T[]): T[] =>
+    items.map((d) => (d.wall_id === wallId && d.offset >= half ? { ...d, wall_id: newId, offset: Math.round(d.offset - half) } : d))
+  const taken = new Set(room.slopes.map((x) => x.id))
+  const copies = room.slopes
+    .filter((x) => x.wall_id === wallId)
+    .map((x) => ({ ...x, id: uniqueId(taken, x.id), wall_id: newId }))
+  return {
+    ...room,
+    walls,
+    doors: move(room.doors),
+    windows: move(room.windows),
+    slopes: [...room.slopes, ...copies],
+    wall_measurements: measurements,
+  }
 }
 
+/** True when removing this corner would discard measurements, diagonals or slopes (openings are moved, not dropped). */
+export function removeCornerLoses(room: Room, wallId: string): boolean {
+  const n = room.walls.length
+  const i = room.walls.findIndex((w) => w.id === wallId)
+  if (i < 0) return false
+  const prevId = room.walls[(i + n - 1) % n].id
+  return (
+    wallId in room.wall_measurements ||
+    prevId in room.wall_measurements ||
+    room.diagonals.some((d) => d.a === wallId || d.b === wallId) ||
+    room.slopes.some((s) => s.wall_id === wallId)
+  )
+}
+
 /**
- * Remove the corner that starts `wallId` (that wall goes away; the previous wall now runs to the next corner).
- * Needs at least 4 walls. Openings and measurements on the two affected walls, and diagonals at the corner, are dropped.
+ * Remove the corner that starts `wallId`. That wall goes away and the previous wall now runs to the next corner.
+ * Needs at least 4 walls. The previous wall keeps its openings and slope; the removed wall's openings move onto the
+ * merged wall (offset projected along the new segment; validation flags any that no longer fit). Measurements on both
+ * walls, diagonals at the corner, the removed wall's slope, and closure_wall_id if it was the removed wall are dropped.
  */
 export function removeCorner(room: Room, wallId: string): Room {
   const n = room.walls.length
   const i = room.walls.findIndex((w) => w.id === wallId)
   if (i < 0 || n <= 3) return room
-  const prevId = room.walls[(i + n - 1) % n].id
-  const gone = new Set([wallId, prevId])
-  const measurements = Object.fromEntries(Object.entries(room.wall_measurements).filter(([k]) => !gone.has(k)))
+  const prev = room.walls[(i + n - 1) % n]
+  const removed = room.walls[i]
+  const next = room.walls[(i + 1) % n]
+  const gone = new Set([wallId, prev.id])
+  const ru = unit(removed.start, next.start)
+  const nu = unit(prev.start, next.start)
+  const reproject = <T extends { wall_id: string; offset: number }>(items: T[]): T[] =>
+    items.map((d) => {
+      if (d.wall_id !== wallId) return d
+      const px = removed.start.x + ru.x * d.offset
+      const py = removed.start.y + ru.y * d.offset
+      const off = (px - prev.start.x) * nu.x + (py - prev.start.y) * nu.y
+      return { ...d, wall_id: prev.id, offset: Math.max(0, Math.round(off)) }
+    })
   return {
     ...room,
     walls: room.walls.filter((w) => w.id !== wallId),
-    doors: room.doors.filter((d) => !gone.has(d.wall_id)),
-    windows: room.windows.filter((d) => !gone.has(d.wall_id)),
-    slopes: room.slopes.filter((d) => !gone.has(d.wall_id)),
+    doors: reproject(room.doors),
+    windows: reproject(room.windows),
+    slopes: room.slopes.filter((d) => d.wall_id !== wallId),
     diagonals: room.diagonals.filter((d) => d.a !== wallId && d.b !== wallId),
-    wall_measurements: measurements,
-    closure_wall_id: room.closure_wall_id === wallId || room.closure_wall_id === prevId ? null : room.closure_wall_id,
+    wall_measurements: Object.fromEntries(Object.entries(room.wall_measurements).filter(([k]) => !gone.has(k))),
+    closure_wall_id: room.closure_wall_id === wallId ? null : room.closure_wall_id,
   }
 }
 
-/** A fresh room from drawn/typed corners, keeping the old room's ceiling height and surfaces. */
+function unit(a: Point, b: Point): Point {
+  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
+  return { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
+}
+
+/** Anything the user entered beyond bare corners (replacing the room would lose it). */
+export function hasContent(room: Room): boolean {
+  return (
+    room.doors.length + room.windows.length + room.slopes.length + room.beams.length + room.diagonals.length > 0 ||
+    Object.keys(room.wall_measurements).length > 0 ||
+    room.closure_wall_id !== null
+  )
+}
+
+function commonThickness(room: Room): number {
+  const counts = new Map<number, number>()
+  for (const w of room.walls) counts.set(w.thickness, (counts.get(w.thickness) ?? 0) + 1)
+  let best = 100, bestN = 0
+  for (const [t, c] of counts) if (c > bestN) { best = t; bestN = c }
+  return best
+}
+
+/** A fresh room from drawn/typed corners, keeping the old room's ceiling height, surfaces and typical wall thickness. */
 export function roomFromCorners(base: Room, corners: Point[]): Room {
   const fresh = rectangleRoom(1, 1)
+  const thickness = commonThickness(base)
   return {
     ...fresh,
     ceiling_height: base.ceiling_height,
     surfaces: base.surfaces,
-    walls: corners.map((start, i) => ({ id: `w${i + 1}`, start, thickness: 100 })),
+    walls: corners.map((start, i) => ({ id: `w${i + 1}`, start, thickness })),
   }
+}
+
+/** Corners (wall ids) that share a wall. */
+export function areAdjacent(room: Room, a: string, b: string): boolean {
+  const n = room.walls.length
+  const i = room.walls.findIndex((w) => w.id === a)
+  const j = room.walls.findIndex((w) => w.id === b)
+  if (i < 0 || j < 0) return false
+  return (i + 1) % n === j || (j + 1) % n === i
 }
 
 export function moveCorner(room: Room, wallId: string, to: Point): Room {
   return { ...room, walls: room.walls.map((w) => (w.id === wallId ? { ...w, start: to } : w)) }
 }
 
 export function addDiagonal(room: Room, a: string, b: string, length: number): Room {
   let n = room.diagonals.length + 1
   while (room.diagonals.some((d) => d.id === `d${n}`)) n++
   return { ...room, diagonals: [...room.diagonals, { id: `d${n}`, a, b, length }] }
