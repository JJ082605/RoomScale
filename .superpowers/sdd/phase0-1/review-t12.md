# Review package: base-t12 -> head-t12 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files frontend/src/room/PlanEditor.tsx and frontend/src/room/PlanEditor.tsx differ
Files frontend/src/room/PlanScene.tsx and frontend/src/room/PlanScene.tsx differ
Files frontend/src/room/ProjectPage.tsx and frontend/src/room/ProjectPage.tsx differ
Only in frontend/src/room: openings.ts
Only in frontend/src/room/panels: CeilingPanel.tsx
Only in frontend/src/room/panels: LengthField.tsx
Only in frontend/src/room/panels: OpeningsPanel.test.tsx
Only in frontend/src/room/panels: OpeningsPanel.tsx
Only in frontend/src/room/panels: SurfacesPanel.tsx

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t12/frontend/src/room/PlanEditor.tsx head-t12/frontend/src/room/PlanEditor.tsx
--- base-t12/frontend/src/room/PlanEditor.tsx	2026-11-22 22:07:19
+++ head-t12/frontend/src/room/PlanEditor.tsx	2026-11-22 22:09:56
@@ -1,20 +1,21 @@
 import { useEffect, useRef, useState } from 'react'
 import type { Point, Room } from '../api/types'
-import { snapPoint } from './geometry'
-import { fitView, hitCorner, hitWall, toScreen, toWorld, zoomAt, type View } from './planView'
+import { snapPoint, wallSegment } from './geometry'
+import { addBeam, slideOpening, type OpeningKind } from './openings'
+import { fitView, hitCorner, hitWall, toScreen, toWorld, wallFrame, zoomAt, type View } from './planView'
 import PlanScene from './PlanScene'
 import { hasContent, insertCorner, moveCorner, removeCorner, removeCornerLoses, roomFromCorners } from './roomEdit'
 import { useRoomStore } from './store'
 import { formatLength } from './units'
 
-export type Tool = 'select' | 'draw' | 'absorb' | 'diagonal'
+export type Tool = 'select' | 'draw' | 'absorb' | 'diagonal' | 'beam'
 
 interface Props {
   tool: Tool
   onToolChange: (t: Tool) => void
   /** Corners (wall ids) picked so far by the diagonal tool. */
   diagPicked: string[]
   onCornerPicked: (wallId: string) => void
   /** Increment to refit the view to the room. */
   fitSignal?: number
 }
@@ -33,20 +34,23 @@
   const unit = useRoomStore((s) => s.unit)
   const setRoom = useRoomStore((s) => s.setRoom)
   const select = useRoomStore((s) => s.select)
 
   const sketch = project?.room ?? null
   const svgRef = useRef<SVGSVGElement>(null)
   const [view, setView] = useState<View>({ tx: 400, ty: 300, s: 0.1 })
   const [drawPts, setDrawPts] = useState<Point[]>([])
   const [cursor, setCursor] = useState<Point | null>(null)
   const [drag, setDrag] = useState<{ id: string; to: Point } | null>(null)
+  const [beamStart, setBeamStart] = useState<Point | null>(null)
+  // dragging a door/window along its wall; grab = distance from the opening's start to where it was grabbed
+  const openingDrag = useRef<{ kind: OpeningKind; id: string; wallId: string; grab: number } | null>(null)
   // while a corner is being dragged show the sketch so the walls follow the cursor
   const room: Room | null = drag ? sketch : exact ?? sketch
   const panRef = useRef<{ x: number; y: number; view: View } | null>(null)
   const fitted = useRef<string | null>(null)
 
   const size = () => {
     const r = svgRef.current?.getBoundingClientRect()
     return { w: r && r.width > 0 ? r.width : 800, h: r && r.height > 0 ? r.height : 600 }
   }
   const fit = (r: Room) => {
@@ -78,29 +82,31 @@
     el.addEventListener('wheel', onWheel, { passive: false })
     return () => el.removeEventListener('wheel', onWheel)
   }, [project !== null])
 
   // leaving draw mode (any way) clears the in-progress shape; Esc cancels
   useEffect(() => {
     if (tool !== 'draw') {
       setDrawPts([])
       setCursor(null)
     }
+    if (tool !== 'beam') setBeamStart(null)
   }, [tool])
   useEffect(() => {
     const onKey = (e: KeyboardEvent) => {
       const tag = (e.target as HTMLElement | null)?.tagName
       if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
       if (e.key === 'Escape') {
         setDrawPts([])
         setCursor(null)
         setDrag(null)
+        setBeamStart(null)
         if (tool !== 'select') onToolChange('select')
       } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected?.kind === 'corner' && sketch) {
         if (removeCornerLoses(sketch, selected.id) && !window.confirm('Removing this corner also removes measurements, diagonals or a slope on the walls next to it. Continue?')) return
         setRoom(removeCorner(sketch, selected.id))
         select(null)
       }
     }
     window.addEventListener('keydown', onKey)
     return () => window.removeEventListener('keydown', onKey)
   }, [tool, selected, sketch, onToolChange, setRoom, select])
@@ -141,20 +147,32 @@
           onToolChange('select')
           select(null)
           return
         }
       }
       const last = drawPts[drawPts.length - 1]
       if (last && Math.hypot(last.x - w.x, last.y - w.y) < 1) return
       setDrawPts([...drawPts, w])
       return
     }
+    if (tool === 'beam') {
+      const w = snapped(e, beamStart)
+      if (!beamStart) setBeamStart(w)
+      else if (Math.hypot(w.x - beamStart.x, w.y - beamStart.y) >= 1) {
+        const r = addBeam(sketch, beamStart, w)
+        setRoom(r.room)
+        select({ kind: 'beam', id: r.id })
+        setBeamStart(null)
+        onToolChange('select')
+      }
+      return
+    }
     const corner = hitCorner(room, view, p.x, p.y)
     if (tool === 'diagonal') {
       if (corner) onCornerPicked(corner)
       return
     }
     if (tool === 'absorb') {
       const wall = hitWall(room, view, p.x, p.y, 14)
       if (wall) {
         setRoom({ ...sketch, closure_wall_id: wall })
         select({ kind: 'wall', id: wall })
@@ -173,64 +191,89 @@
     if (wall) {
       select({ kind: 'wall', id: wall })
       return
     }
     select(null)
     panRef.current = { x: e.clientX, y: e.clientY, view }
     svgRef.current!.setPointerCapture?.(e.pointerId)
   }
 
   const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
-    if (panRef.current) {
+    if (openingDrag.current) {
+      const od = openingDrag.current
+      const [a, b] = wallSegment(sketch, od.wallId)
+      const f = wallFrame(a, b)
+      const w = worldOf(e)
+      setRoom(slideOpening(sketch, od.kind, od.id, (w.x - a.x) * f.ux + (w.y - a.y) * f.uy - od.grab))
+    } else if (panRef.current) {
       const { x, y, view: v0 } = panRef.current
       setView({ ...v0, tx: v0.tx + e.clientX - x, ty: v0.ty + e.clientY - y })
     } else if (drag) {
       const i = sketch.walls.findIndex((w) => w.id === drag.id)
       const prev = sketch.walls[(i + sketch.walls.length - 1) % sketch.walls.length].start
       const to = snapped(e, prev)
       setDrag({ id: drag.id, to })
       setRoom(moveCorner(sketch, drag.id, to))
     } else if (tool === 'draw') {
       setCursor(snapped(e, drawPts.length ? drawPts[drawPts.length - 1] : null))
+    } else if (tool === 'beam' && beamStart) {
+      setCursor(snapped(e, beamStart))
     }
   }
 
   const endPointer = () => {
     panRef.current = null
+    openingDrag.current = null
     setDrag(null)
   }
 
   const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
     if (tool !== 'select') return
     if ((e.target as Element).closest('[data-child]')) return
     const p = local(e)
     if (hitCorner(room, view, p.x, p.y)) return
     const wall = hitWall(room, view, p.x, p.y)
     if (wall) setRoom(insertCorner(sketch, wall))
   }
 
-  const cursorStyle = tool === 'draw' || tool === 'diagonal' ? 'crosshair' : tool === 'absorb' ? 'pointer' : 'default'
+  const startOpeningDrag = (kind: OpeningKind, id: string, e: React.PointerEvent) => {
+    const o = (kind === 'door' ? sketch.doors : sketch.windows).find((x) => x.id === id)
+    if (!o) return
+    const [a, b] = wallSegment(sketch, o.wall_id)
+    const f = wallFrame(a, b)
+    const w = worldOf(e)
+    openingDrag.current = { kind, id, wallId: o.wall_id, grab: (w.x - a.x) * f.ux + (w.y - a.y) * f.uy - o.offset }
+    svgRef.current?.setPointerCapture?.(e.pointerId)
+  }
 
+  const cursorStyle = tool === 'draw' || tool === 'beam' || tool === 'diagonal' ? 'crosshair' : tool === 'absorb' ? 'pointer' : 'default'
+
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
       <PlanScene room={room} sketch={sketch} view={view} unit={unit} tool={tool} issues={issues}
-        selected={selected} select={select} keepout={keepout} keeplow={keeplow} drag={drag} diagPicked={diagPicked} />
+        selected={selected} select={select} keepout={keepout} keeplow={keeplow} drag={drag} diagPicked={diagPicked} onOpeningDown={startOpeningDrag} />
+
+      {tool === 'beam' && beamStart && (
+        <g stroke="#78350f" strokeWidth={2} strokeDasharray="6 4">
+          <line x1={S(beamStart).x} y1={S(beamStart).y} x2={S(cursor ?? beamStart).x} y2={S(cursor ?? beamStart).y} />
+        </g>
+      )}
 
       {/* draw preview */}
       {tool === 'draw' && drawPts.length > 0 && (
         <g stroke="#2563eb" strokeWidth={2} fill="none">
           <polyline points={poly([...drawPts, ...(cursor ? [cursor] : [])].map(S))} />
           {drawPts.map((p, i) => (
             <circle key={i} cx={S(p).x} cy={S(p).y} r={i === 0 ? 7 : 4} fill="#fff" />
           ))}
           {cursor && drawPts.length > 0 && (
             <text x={S(cursor).x + 10} y={S(cursor).y - 10} fontSize={12} fill="#2563eb" stroke="none">
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t12/frontend/src/room/PlanScene.tsx head-t12/frontend/src/room/PlanScene.tsx
--- base-t12/frontend/src/room/PlanScene.tsx	2026-11-22 22:07:13
+++ head-t12/frontend/src/room/PlanScene.tsx	2026-11-22 22:09:56
@@ -15,24 +15,26 @@
   view: View
   unit: 'cm' | 'in'
   tool: Tool
   issues: RoomIssue[]
   selected: Selection
   select: (s: Selection) => void
   keepout: Zone[]
   keeplow: Zone[]
   drag: { id: string; to: Point } | null
   diagPicked: string[]
+  /** Pointer went down on a door/window (already selected); lets the editor start a drag along the wall. */
+  onOpeningDown?: (kind: 'door' | 'window', id: string, e: React.PointerEvent) => void
 }
 
 /** The static drawing of the room: zones, walls, openings, beams, diagonals, labels and corner handles. */
-export default function PlanScene({ room, sketch, view, unit, tool, issues, selected, select, keepout, keeplow, drag, diagPicked }: Props) {
+export default function PlanScene({ room, sketch, view, unit, tool, issues, selected, select, keepout, keeplow, drag, diagPicked, onOpeningDown }: Props) {
   const issueIds = new Set(issues.map((i) => i.element_id).filter(Boolean) as string[])
   const S = (p: Point) => toScreen(view, p)
   const wallEnds = (i: number): [Point, Point] => wallSegment(room, room.walls[i].id)
   const isSel = (kind: string, id: string) => selected?.kind === kind && selected.id === id
   const stroke = (kind: string, id: string, base: string) =>
     issueIds.has(id) ? RED : isSel(kind, id) ? '#2563eb' : base
   const along = (wallId: string, offset: number) => {
     const i = room.walls.findIndex((w) => w.id === wallId)
     if (i < 0) return null
     const [a, b] = wallEnds(i)
@@ -96,41 +98,41 @@
     const hinge = d.hinge === 'start' ? w.p : end
     const closed = d.hinge === 'start' ? end : w.p
     const dir = d.swing === 'in' ? w.f.inn : w.f.out
     const open = { x: hinge.x + dir.x * d.width, y: hinge.y + dir.y * d.width }
     const [H, C, O] = [S(hinge), S(closed), S(open)]
     const cross = (C.x - H.x) * (O.y - H.y) - (C.y - H.y) * (O.x - H.x)
     const r = d.width * view.s
     const col = stroke('door', d.id, '#374151')
     return (
       <g key={d.id} data-child="1" data-testid={`door-${d.id}`} stroke={col} fill="none" strokeWidth={isSel('door', d.id) || issueIds.has(d.id) ? 2.5 : 1.5}
-        onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'door', id: d.id }) } }}>
+        onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'door', id: d.id }); onOpeningDown?.('door', d.id, e) } }}>
         <line x1={S(w.p).x} y1={S(w.p).y} x2={S(end).x} y2={S(end).y} stroke="#f8fafc" strokeWidth={Math.max(3, w.t * view.s)} />
         <line x1={H.x} y1={H.y} x2={O.x} y2={O.y} />
         <path d={`M ${C.x} ${C.y} A ${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${O.x} ${O.y}`} strokeDasharray="4 3" />
       </g>
     )
   })}
 
   {/* windows: double line across the wall thickness */}
   {room.windows.map((win) => {
     const w = along(win.wall_id, win.offset)
     if (!w) return null
     const end = { x: w.p.x + w.f.ux * win.width, y: w.p.y + w.f.uy * win.width }
     const col = stroke('window', win.id, '#0ea5e9')
     const line = (k: number) => {
       const o = { x: w.f.out.x * w.t * k, y: w.f.out.y * w.t * k }
       const a = S({ x: w.p.x + o.x, y: w.p.y + o.y }), b = S({ x: end.x + o.x, y: end.y + o.y })
       return <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={col} strokeWidth={2} />
     }
     return (
-      <g key={win.id} data-child="1" onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'window', id: win.id }) } }}>
+      <g key={win.id} data-child="1" onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'window', id: win.id }); onOpeningDown?.('window', win.id, e) } }}>
         {line(0.3)}{line(0.7)}
       </g>
     )
   })}
 
   {/* beams: dashed rectangles */}
   {room.beams.map((b) => {
     const f = wallFrame(b.start, b.end)
     const h = b.width / 2
     const pts = [
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t12/frontend/src/room/ProjectPage.tsx head-t12/frontend/src/room/ProjectPage.tsx
--- base-t12/frontend/src/room/ProjectPage.tsx	2026-11-22 22:07:13
+++ head-t12/frontend/src/room/ProjectPage.tsx	2026-11-22 22:09:56
@@ -1,14 +1,17 @@
 import { useEffect, useState } from 'react'
 import { useParams } from 'react-router-dom'
 import ClosureBanner from './ClosureBanner'
 import DiagonalPanel from './panels/DiagonalPanel'
+import CeilingPanel from './panels/CeilingPanel'
+import OpeningsPanel from './panels/OpeningsPanel'
+import SurfacesPanel from './panels/SurfacesPanel'
 import WallPanel from './panels/WallPanel'
 import PlanEditor, { type Tool } from './PlanEditor'
 import { rectangleRoom } from './geometry'
 import { areAdjacent, hasContent, roomFromCorners } from './roomEdit'
 import { useRoomStore } from './store'
 import { LengthParseError, parseLength } from './units'
 
 export default function ProjectPage() {
   const { id } = useParams()
   const s = useRoomStore()
@@ -71,20 +74,21 @@
         <button aria-pressed={tool === 'draw'} onClick={() => changeTool('draw')}>Draw room</button>
         <button aria-pressed={showRect} onClick={() => setShowRect(!showRect)}>Rectangle room</button>
         <button onClick={() => setFitSignal((n) => n + 1)}>Fit</button>
         <label>Units{' '}
           <select value={s.unit} onChange={(e) => s.setUnit(e.target.value as 'cm' | 'in')}>
             <option value="cm">cm</option>
             <option value="in">inches</option>
           </select>
         </label>
         {tool === 'draw' && <span>Click corners; click the first corner to close; Shift turns off angle snap; Esc cancels.</span>}
+        {tool === 'beam' && <span>Click the beam's start and end points; Esc cancels.</span>}
         {tool === 'absorb' && <span>Click the wall that should absorb the gap.</span>}
       </div>
       {showRect && (
         <div className="form-actions">
           <input aria-label="Width" placeholder="Width" value={w} onChange={(e) => setW(e.target.value)} />
           ×
           <input aria-label="Length" placeholder="Length" value={l} onChange={(e) => setL(e.target.value)} />
           <button onClick={makeRect}>Create</button>
           {rectErr && <span className="form-error">{rectErr}</span>}
         </div>
@@ -111,23 +115,25 @@
               setDiagMsg('Those corners share a wall. Pick two corners that are not next to each other.')
               return
             }
             setDiagMsg(null)
             setPicked((p) => (p.length >= 2 || p.includes(cid) ? p : [...p, cid]))
           }}
         />
         <div className="view3d-placeholder">3D view</div>
         <aside className="side-panels">
           <WallPanel />
+          <OpeningsPanel />
           <DiagonalPanel active={tool === 'diagonal'} picked={picked} message={diagMsg} onStart={() => changeTool('diagonal')} onDone={() => changeTool('select')} />
           {s.issues.length > 0 && (
             <section>
               <h3>Issues</h3>
               <ul>{s.issues.map((i, k) => <li key={k}>{i.message}</li>)}</ul>
             </section>
           )}
-          {/* Task 12: openings / ceiling / surfaces panels go here */}
+          <CeilingPanel onBeamTool={() => changeTool('beam')} />
+          <SurfacesPanel />
         </aside>
       </div>
     </div>
   )
 }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t12/frontend/src/room/openings.ts head-t12/frontend/src/room/openings.ts
--- base-t12/frontend/src/room/openings.ts	1969-12-31 19:00:00
+++ head-t12/frontend/src/room/openings.ts	2026-11-22 22:09:20
@@ -0,0 +1,68 @@
+import type { Beam, CeilingSlope, Door, Point, Room, Window } from '../api/types'
+import { wallLength } from './geometry'
+
+export type OpeningKind = 'door' | 'window'
+
+const freshId = (taken: string[], prefix: string) => {
+  let n = taken.length + 1
+  while (taken.includes(`${prefix}${n}`)) n++
+  return `${prefix}${n}`
+}
+const allIds = (r: Room) => [...r.doors, ...r.windows, ...r.slopes, ...r.beams, ...r.diagonals].map((x) => x.id)
+
+/** Add a door (width 800) or window (width 1000) centered on a wall of the given length. Returns the room and new id. */
+export function addOpening(room: Room, kind: OpeningKind, wallId: string, wallLen: number): { room: Room; id: string } {
+  const id = freshId(allIds(room), kind === 'door' ? 'd' : 'win')
+  const width = kind === 'door' ? 800 : 1000
+  const offset = Math.max(0, Math.round((wallLen - width) / 2))
+  if (kind === 'door') {
+    const d: Door = { id, wall_id: wallId, offset, width, height: 2000, hinge: 'start', swing: 'in' }
+    return { room: { ...room, doors: [...room.doors, d] }, id }
+  }
+  const w: Window = { id, wall_id: wallId, offset, width, sill_height: 900, height: 1200 }
+  return { room: { ...room, windows: [...room.windows, w] }, id }
+}
+
+export function updateOpening(room: Room, kind: OpeningKind, id: string, patch: Partial<Door & Window>): Room {
+  const up = <T extends { id: string }>(xs: T[]) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x))
+  return kind === 'door' ? { ...room, doors: up(room.doors) } : { ...room, windows: up(room.windows) }
+}
+
+/** Slide an opening along its wall, clamped to [0, wallLen - width]. */
+export function slideOpening(room: Room, kind: OpeningKind, id: string, offset: number): Room {
+  const o = (kind === 'door' ? room.doors : room.windows).find((x) => x.id === id)
+  if (!o) return room
+  const max = Math.max(0, wallLength(room, o.wall_id) - o.width)
+  return updateOpening(room, kind, id, { offset: Math.min(max, Math.max(0, Math.round(offset))) })
+}
+
+export function removeOpening(room: Room, kind: OpeningKind, id: string): Room {
+  return kind === 'door'
+    ? { ...room, doors: room.doors.filter((x) => x.id !== id) }
+    : { ...room, windows: room.windows.filter((x) => x.id !== id) }
+}
+
+/** Slope angle in degrees (0.1 precision) from rise over depth. */
+export function riseOverDepth(rise: number, depth: number): number {
+  return Math.round((Math.atan(rise / depth) * 180) / Math.PI * 10) / 10
+}
+
+export function addSlope(room: Room, wallId: string): { room: Room; id: string } {
+  const id = freshId(allIds(room), 's')
+  const s: CeilingSlope = { id, wall_id: wallId, knee_height: 1000, angle_deg: 30 }
+  return { room: { ...room, slopes: [...room.slopes, s] }, id }
+}
+export const updateSlope = (room: Room, id: string, patch: Partial<CeilingSlope>): Room => ({
+  ...room, slopes: room.slopes.map((x) => (x.id === id ? { ...x, ...patch } : x)),
+})
+export const removeSlope = (room: Room, id: string): Room => ({ ...room, slopes: room.slopes.filter((x) => x.id !== id) })
+
+export function addBeam(room: Room, start: Point, end: Point): { room: Room; id: string } {
+  const id = freshId(allIds(room), 'b')
+  const b: Beam = { id, start, end, width: 100, drop: 200 }
+  return { room: { ...room, beams: [...room.beams, b] }, id }
+}
+export const updateBeam = (room: Room, id: string, patch: Partial<Beam>): Room => ({
+  ...room, beams: room.beams.map((x) => (x.id === id ? { ...x, ...patch } : x)),
+})
+export const removeBeam = (room: Room, id: string): Room => ({ ...room, beams: room.beams.filter((x) => x.id !== id) })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t12/frontend/src/room/panels/CeilingPanel.tsx head-t12/frontend/src/room/panels/CeilingPanel.tsx
--- base-t12/frontend/src/room/panels/CeilingPanel.tsx	1969-12-31 19:00:00
+++ head-t12/frontend/src/room/panels/CeilingPanel.tsx	2026-11-22 22:09:42
@@ -0,0 +1,91 @@
+import { useState } from 'react'
+import { addSlope, removeBeam, removeSlope, riseOverDepth, updateBeam, updateSlope } from '../openings'
+import { useRoomStore } from '../store'
+import { LengthParseError, parseLength } from '../units'
+import LengthField from './LengthField'
+
+export default function CeilingPanel({ onBeamTool }: { onBeamTool: () => void }) {
+  const project = useRoomStore((s) => s.project)
+  const selected = useRoomStore((s) => s.selected)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const select = useRoomStore((s) => s.select)
+  const [rise, setRise] = useState('')
+  const [depth, setDepth] = useState('')
+  const [angleText, setAngleText] = useState<string | null>(null)
+  const [angleErr, setAngleErr] = useState<string | null>(null)
+  const sketch = project?.room ?? null
+  if (!sketch) return null
+
+  const slope = selected?.kind === 'slope' ? sketch.slopes.find((s) => s.id === selected.id) : undefined
+  const beam = selected?.kind === 'beam' ? sketch.beams.find((b) => b.id === selected.id) : undefined
+  const wallSel = selected?.kind === 'wall' ? selected.id : null
+
+  let helper: number | null = null
+  let helperErr: string | null = null
+  if (rise.trim() && depth.trim()) {
+    try {
+      const r = parseLength(rise, unit), d = parseLength(depth, unit)
+      if (d <= 0) helperErr = 'Depth must be more than zero.'
+      else helper = riseOverDepth(r, d)
+    } catch (e) {
+      helperErr = e instanceof LengthParseError ? e.message : String(e)
+    }
+  }
+  const setAngle = (deg: number) => {
+    if (!(deg > 0 && deg < 90)) return 'Angle must be between 0 and 90 degrees.'
+    setRoom(updateSlope(sketch, slope!.id, { angle_deg: deg }))
+    return null
+  }
+
+  return (
+    <section className="ceiling-panel">
+      <h3>Ceiling</h3>
+      <LengthField label="Ceiling height" valueMm={sketch.ceiling_height} unit={unit}
+        onCommit={(mm) => (mm <= 0 ? 'Height must be more than zero.' : (setRoom({ ...sketch, ceiling_height: mm }), null))} />
+      <div className="form-actions">
+        <button disabled={!wallSel} onClick={() => { const r = addSlope(sketch, wallSel!); setRoom(r.room); select({ kind: 'slope', id: r.id }) }}>
+          Add slope to selected wall
+        </button>
+        <button onClick={onBeamTool}>Add beam (click two points)</button>
+      </div>
+      {slope && (
+        <div>
+          <h4>Slope on wall {sketch.walls.findIndex((w) => w.id === slope.wall_id) + 1}</h4>
+          <LengthField label="Knee height" valueMm={slope.knee_height} unit={unit} resetKey={slope.id}
+            onCommit={(mm) => (mm < 0 ? 'Knee height cannot be negative.' : (setRoom(updateSlope(sketch, slope.id, { knee_height: mm })), null))} />
+          <label>Angle (degrees)
+            <input value={angleText ?? String(slope.angle_deg)} onChange={(e) => setAngleText(e.target.value)}
+              onBlur={() => {
+                if (angleText === null) return
+                const v = Number(angleText.replace(',', '.'))
+                const e = Number.isFinite(v) && angleText.trim() ? (v === slope.angle_deg ? null : setAngle(v)) : 'Enter the angle as a number.'
+                setAngleErr(e)
+                if (!e) setAngleText(null)
+              }} />
+          </label>
+          {angleErr && <p className="form-error">{angleErr}</p>}
+          <fieldset>
+            <legend>Rise over depth</legend>
+            <label>Rise<input value={rise} onChange={(e) => setRise(e.target.value)} /></label>
+            <label>Depth<input value={depth} onChange={(e) => setDepth(e.target.value)} /></label>
+            {helper !== null && <p>Angle: <span data-testid="rise-angle">{helper.toFixed(1)}</span>°{' '}
+              <button onClick={() => { setAngle(helper!); setAngleText(null) }}>Use this angle</button></p>}
+            {helperErr && <p className="form-error">{helperErr}</p>}
+          </fieldset>
+          <button onClick={() => { setRoom(removeSlope(sketch, slope.id)); select({ kind: 'wall', id: slope.wall_id }) }}>Delete slope</button>
+        </div>
+      )}
+      {beam && (
+        <div>
+          <h4>Beam</h4>
+          <LengthField label="Beam width" valueMm={beam.width} unit={unit} resetKey={beam.id}
+            onCommit={(mm) => (mm <= 0 ? 'Width must be more than zero.' : (setRoom(updateBeam(sketch, beam.id, { width: mm })), null))} />
+          <LengthField label="Beam drop" valueMm={beam.drop} unit={unit} resetKey={beam.id}
+            onCommit={(mm) => (mm <= 0 ? 'Drop must be more than zero.' : (setRoom(updateBeam(sketch, beam.id, { drop: mm })), null))} />
+          <button onClick={() => { setRoom(removeBeam(sketch, beam.id)); select(null) }}>Delete beam</button>
+        </div>
+      )}
+    </section>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t12/frontend/src/room/panels/LengthField.tsx head-t12/frontend/src/room/panels/LengthField.tsx
--- base-t12/frontend/src/room/panels/LengthField.tsx	1969-12-31 19:00:00
+++ head-t12/frontend/src/room/panels/LengthField.tsx	2026-11-22 22:09:20
@@ -0,0 +1,43 @@
+import { useEffect, useState } from 'react'
+import { formatLength, LengthParseError, parseLength } from '../units'
+import type { Units } from '../../api/types'
+
+interface Props {
+  label: string
+  valueMm: number
+  unit: Units
+  /** Called with the parsed mm when it differs from valueMm. Return an error message to reject it. */
+  onCommit: (mm: number) => string | null
+  /** Changes when the edited element changes, to drop in-progress text. */
+  resetKey?: string
+}
+
+/** A length input that commits only when the user edited it and the parsed value differs from the stored one. */
+export default function LengthField({ label, valueMm, unit, onCommit, resetKey }: Props) {
+  const [text, setText] = useState<string | null>(null)
+  const [err, setErr] = useState<string | null>(null)
+  useEffect(() => { setText(null); setErr(null) }, [resetKey, unit])
+  const shown = formatLength(valueMm, unit)
+  const commit = () => {
+    if (text === null) return
+    if (text === shown) return setText(null)
+    try {
+      const mm = parseLength(text, unit)
+      if (mm === valueMm) { setErr(null); return setText(null) }
+      const e = onCommit(mm)
+      setErr(e)
+      if (!e) setText(null)
+    } catch (e) {
+      setErr(e instanceof LengthParseError ? e.message : String(e))
+    }
+  }
+  return (
+    <div>
+      <label>{label}
+        <input value={text ?? shown} onChange={(e) => setText(e.target.value)} onBlur={commit}
+          onKeyDown={(e) => { if (e.key === 'Enter') commit() }} />
+      </label>
+      {err && <p className="form-error">{err}</p>}
+    </div>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t12/frontend/src/room/panels/OpeningsPanel.test.tsx head-t12/frontend/src/room/panels/OpeningsPanel.test.tsx
--- base-t12/frontend/src/room/panels/OpeningsPanel.test.tsx	1969-12-31 19:00:00
+++ head-t12/frontend/src/room/panels/OpeningsPanel.test.tsx	2026-11-22 22:09:20
@@ -0,0 +1,48 @@
+import { afterEach, describe, expect, it } from 'vitest'
+import { cleanup, fireEvent, render, screen } from '@testing-library/react'
+import type { Project } from '../../api/types'
+import { rectangleRoom } from '../geometry'
+import { useRoomStore } from '../store'
+import CeilingPanel from './CeilingPanel'
+import OpeningsPanel from './OpeningsPanel'
+
+const project = (): Project => ({
+  schema_version: 1, id: 'p1', name: 'P', created_at: 'x', updated_at: 'x', room: rectangleRoom(4000, 3000),
+})
+afterEach(() => { cleanup(); useRoomStore.getState().reset() })
+
+describe('OpeningsPanel', () => {
+  it('adds door centered on selected wall', () => {
+    useRoomStore.setState({ project: project(), exact: null, unit: 'cm', selected: { kind: 'wall', id: 'w1' } })
+    render(<OpeningsPanel />)
+    fireEvent.click(screen.getByText('Add door'))
+    const doors = useRoomStore.getState().project!.room.doors
+    expect(doors).toHaveLength(1)
+    expect(doors[0].width).toBe(800)
+    expect(doors[0].offset).toBe(1600)
+  })
+
+  it('rejects offset that pushes door past wall end', () => {
+    const p = project()
+    p.room.doors = [{ id: 'd1', wall_id: 'w1', offset: 1600, width: 800, height: 2000, hinge: 'start', swing: 'in' }]
+    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
+    render(<OpeningsPanel />)
+    const input = screen.getByLabelText(/Offset/)
+    fireEvent.change(input, { target: { value: '350' } })
+    fireEvent.blur(input)
+    expect(screen.getByText(/past the end of the wall/)).toBeTruthy()
+    expect(useRoomStore.getState().project!.room.doors[0].offset).toBe(1600)
+  })
+})
+
+describe('CeilingPanel', () => {
+  it('rise over depth converts to angle', () => {
+    const p = project()
+    p.room.slopes = [{ id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 }]
+    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'slope', id: 's1' } })
+    render(<CeilingPanel onBeamTool={() => {}} />)
+    fireEvent.change(screen.getByLabelText('Rise'), { target: { value: '1000' } })
+    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '1000' } })
+    expect(screen.getByTestId('rise-angle').textContent).toBe('45.0')
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t12/frontend/src/room/panels/OpeningsPanel.tsx head-t12/frontend/src/room/panels/OpeningsPanel.tsx
--- base-t12/frontend/src/room/panels/OpeningsPanel.tsx	1969-12-31 19:00:00
+++ head-t12/frontend/src/room/panels/OpeningsPanel.tsx	2026-11-22 22:09:42
@@ -0,0 +1,81 @@
+import { wallLength } from '../geometry'
+import { addOpening, removeOpening, updateOpening, type OpeningKind } from '../openings'
+import { useRoomStore } from '../store'
+import { formatLength } from '../units'
+import LengthField from './LengthField'
+
+export default function OpeningsPanel() {
+  const project = useRoomStore((s) => s.project)
+  const exact = useRoomStore((s) => s.exact)
+  const selected = useRoomStore((s) => s.selected)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const select = useRoomStore((s) => s.select)
+  const sketch = project?.room ?? null
+  if (!sketch) return null
+  const room = exact ?? sketch
+
+  const kind: OpeningKind | null = selected?.kind === 'door' || selected?.kind === 'window' ? selected.kind : null
+  const opening = kind
+    ? (kind === 'door' ? sketch.doors : sketch.windows).find((o) => o.id === selected!.id)
+    : undefined
+  const wallId = opening ? opening.wall_id : selected?.kind === 'wall' ? selected.id : null
+  if (!wallId || !sketch.walls.some((w) => w.id === wallId)) return null
+  const len = wallLength(room, wallId)
+  const corner = sketch.walls.findIndex((w) => w.id === wallId) + 1
+
+  const add = (k: OpeningKind) => {
+    const r = addOpening(sketch, k, wallId, len)
+    setRoom(r.room)
+    select({ kind: k, id: r.id })
+  }
+  const patch = (p: Record<string, unknown>) => setRoom(updateOpening(sketch, kind!, opening!.id, p))
+
+  return (
+    <section className="openings-panel">
+      <h3>{opening ? (kind === 'door' ? 'Door' : 'Window') : `Openings on wall ${corner}`}</h3>
+      {!opening && (
+        <div className="form-actions">
+          <button onClick={() => add('door')}>Add door</button>
+          <button onClick={() => add('window')}>Add window</button>
+        </div>
+      )}
+      {opening && kind && (
+        <>
+          <LengthField label={`Offset from corner ${corner}`} valueMm={opening.offset} unit={unit} resetKey={opening.id}
+            onCommit={(mm) => {
+              if (mm + opening.width > len) return `Offset puts it past the end of the wall (wall is ${formatLength(len, unit)}, door/window is ${formatLength(opening.width, unit)} wide).`
+              patch({ offset: mm })
+              return null
+            }} />
+          <LengthField label="Width" valueMm={opening.width} unit={unit} resetKey={opening.id}
+            onCommit={(mm) => {
+              if (mm <= 0) return 'Width must be more than zero.'
+              if (opening.offset + mm > len) return 'Width puts it past the end of the wall.'
+              patch({ width: mm })
+              return null
+            }} />
+          <LengthField label="Height" valueMm={opening.height} unit={unit} resetKey={opening.id}
+            onCommit={(mm) => (mm <= 0 ? 'Height must be more than zero.' : (patch({ height: mm }), null))} />
+          {kind === 'window' && 'sill_height' in opening && (
+            <LengthField label="Sill height" valueMm={opening.sill_height} unit={unit} resetKey={opening.id}
+              onCommit={(mm) => (patch({ sill_height: mm }), null)} />
+          )}
+          {kind === 'door' && 'hinge' in opening && (
+            <div className="form-actions">
+              <button onClick={() => patch({ hinge: opening.hinge === 'start' ? 'end' : 'start' })}>
+                Hinge: {opening.hinge === 'start' ? 'left' : 'right'}
+              </button>
+              <button onClick={() => patch({ swing: opening.swing === 'in' ? 'out' : 'in' })}>
+                Swing: {opening.swing}
+              </button>
+            </div>
+          )}
+          <button onClick={() => { setRoom(removeOpening(sketch, kind, opening.id)); select({ kind: 'wall', id: wallId }) }}>
+            Delete
+          </button>
+        </>
+      )}
+    </section>
+  )
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t12/frontend/src/room/panels/SurfacesPanel.tsx head-t12/frontend/src/room/panels/SurfacesPanel.tsx
--- base-t12/frontend/src/room/panels/SurfacesPanel.tsx	1969-12-31 19:00:00
+++ head-t12/frontend/src/room/panels/SurfacesPanel.tsx	2026-11-22 22:09:42
@@ -0,0 +1,26 @@
+import type { FloorMaterial, Surfaces } from '../../api/types'
+import { useRoomStore } from '../store'
+
+const MATERIALS: FloorMaterial[] = ['wood', 'tile', 'carpet', 'concrete', 'other']
+
+export default function SurfacesPanel() {
+  const project = useRoomStore((s) => s.project)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const sketch = project?.room
+  if (!sketch) return null
+  const sf = sketch.surfaces
+  const set = (p: Partial<Surfaces>) => setRoom({ ...sketch, surfaces: { ...sf, ...p } })
+  return (
+    <section className="surfaces-panel">
+      <h3>Surfaces</h3>
+      <label>Wall color <input type="color" value={sf.wall_color.toLowerCase()} onChange={(e) => set({ wall_color: e.target.value.toUpperCase() })} /></label>
+      <label>Floor color <input type="color" value={sf.floor_color.toLowerCase()} onChange={(e) => set({ floor_color: e.target.value.toUpperCase() })} /></label>
+      <label>Ceiling color <input type="color" value={sf.ceiling_color.toLowerCase()} onChange={(e) => set({ ceiling_color: e.target.value.toUpperCase() })} /></label>
+      <label>Floor material{' '}
+        <select value={sf.floor_material} onChange={(e) => set({ floor_material: e.target.value as FloorMaterial })}>
+          {MATERIALS.map((m) => <option key={m} value={m}>{m}</option>)}
+        </select>
+      </label>
+    </section>
+  )
+}
