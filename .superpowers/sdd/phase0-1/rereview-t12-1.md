# Review package: head-t13 -> head-t12-fix2 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files frontend/src/room/PlanScene.tsx and frontend/src/room/PlanScene.tsx differ
Files frontend/src/room/openings.ts and frontend/src/room/openings.ts differ
Files frontend/src/room/panels/CeilingPanel.tsx and frontend/src/room/panels/CeilingPanel.tsx differ
Files frontend/src/room/panels/LengthField.tsx and frontend/src/room/panels/LengthField.tsx differ
Files frontend/src/room/panels/OpeningsPanel.test.tsx and frontend/src/room/panels/OpeningsPanel.test.tsx differ
Files frontend/src/room/panels/OpeningsPanel.tsx and frontend/src/room/panels/OpeningsPanel.tsx differ
Files frontend/src/room/panels/WallPanel.tsx and frontend/src/room/panels/WallPanel.tsx differ
Files frontend/src/room/units.test.ts and frontend/src/room/units.test.ts differ
Files frontend/src/room/units.ts and frontend/src/room/units.ts differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t13/frontend/src/room/PlanScene.tsx head-t12-fix2/frontend/src/room/PlanScene.tsx
--- head-t13/frontend/src/room/PlanScene.tsx	2026-11-22 22:09:56
+++ head-t12-fix2/frontend/src/room/PlanScene.tsx	2026-11-22 22:17:15
@@ -135,21 +135,21 @@
   {room.beams.map((b) => {
     const f = wallFrame(b.start, b.end)
     const h = b.width / 2
     const pts = [
       { x: b.start.x + f.out.x * h, y: b.start.y + f.out.y * h },
       { x: b.end.x + f.out.x * h, y: b.end.y + f.out.y * h },
       { x: b.end.x - f.out.x * h, y: b.end.y - f.out.y * h },
       { x: b.start.x - f.out.x * h, y: b.start.y - f.out.y * h },
     ]
     return (
-      <polygon key={b.id} data-child="1" points={poly(pts.map(S))} fill="none" strokeDasharray="6 4"
+      <polygon key={b.id} data-child="1" points={poly(pts.map(S))} fill="transparent" strokeDasharray="6 4"
         stroke={stroke('beam', b.id, '#78350f')} strokeWidth={2}
         onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'beam', id: b.id }) } }} />
     )
   })}
 
   {/* diagonals */}
   {room.diagonals.map((d) => {
     const a = room.walls.find((w) => w.id === d.a)?.start
     const b = room.walls.find((w) => w.id === d.b)?.start
     if (!a || !b) return null
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t13/frontend/src/room/openings.ts head-t12-fix2/frontend/src/room/openings.ts
--- head-t13/frontend/src/room/openings.ts	2026-11-22 22:09:20
+++ head-t12-fix2/frontend/src/room/openings.ts	2026-11-22 22:17:15
@@ -4,24 +4,25 @@
 export type OpeningKind = 'door' | 'window'
 
 const freshId = (taken: string[], prefix: string) => {
   let n = taken.length + 1
   while (taken.includes(`${prefix}${n}`)) n++
   return `${prefix}${n}`
 }
 const allIds = (r: Room) => [...r.doors, ...r.windows, ...r.slopes, ...r.beams, ...r.diagonals].map((x) => x.id)
 
 /** Add a door (width 800) or window (width 1000) centered on a wall of the given length. Returns the room and new id. */
-export function addOpening(room: Room, kind: OpeningKind, wallId: string, wallLen: number): { room: Room; id: string } {
+export function addOpening(room: Room, kind: OpeningKind, wallId: string, wallLen: number): { room: Room; id: string } | null {
   const id = freshId(allIds(room), kind === 'door' ? 'd' : 'win')
   const width = kind === 'door' ? 800 : 1000
-  const offset = Math.max(0, Math.round((wallLen - width) / 2))
+  if (wallLen < width) return null
+  const offset = Math.round((wallLen - width) / 2)
   if (kind === 'door') {
     const d: Door = { id, wall_id: wallId, offset, width, height: 2000, hinge: 'start', swing: 'in' }
     return { room: { ...room, doors: [...room.doors, d] }, id }
   }
   const w: Window = { id, wall_id: wallId, offset, width, sill_height: 900, height: 1200 }
   return { room: { ...room, windows: [...room.windows, w] }, id }
 }
 
 export function updateOpening(room: Room, kind: OpeningKind, id: string, patch: Partial<Door & Window>): Room {
   const up = <T extends { id: string }>(xs: T[]) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x))
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t13/frontend/src/room/panels/CeilingPanel.tsx head-t12-fix2/frontend/src/room/panels/CeilingPanel.tsx
--- head-t13/frontend/src/room/panels/CeilingPanel.tsx	2026-11-22 22:09:42
+++ head-t12-fix2/frontend/src/room/panels/CeilingPanel.tsx	2026-11-22 22:17:15
@@ -3,89 +3,102 @@
 import { useRoomStore } from '../store'
 import { LengthParseError, parseLength } from '../units'
 import LengthField from './LengthField'
 
 export default function CeilingPanel({ onBeamTool }: { onBeamTool: () => void }) {
   const project = useRoomStore((s) => s.project)
   const selected = useRoomStore((s) => s.selected)
   const unit = useRoomStore((s) => s.unit)
   const setRoom = useRoomStore((s) => s.setRoom)
   const select = useRoomStore((s) => s.select)
-  const [rise, setRise] = useState('')
-  const [depth, setDepth] = useState('')
-  const [angleText, setAngleText] = useState<string | null>(null)
-  const [angleErr, setAngleErr] = useState<string | null>(null)
   const sketch = project?.room ?? null
   if (!sketch) return null
 
   const slope = selected?.kind === 'slope' ? sketch.slopes.find((s) => s.id === selected.id) : undefined
   const beam = selected?.kind === 'beam' ? sketch.beams.find((b) => b.id === selected.id) : undefined
   const wallSel = selected?.kind === 'wall' ? selected.id : null
 
-  let helper: number | null = null
-  let helperErr: string | null = null
-  if (rise.trim() && depth.trim()) {
-    try {
-      const r = parseLength(rise, unit), d = parseLength(depth, unit)
-      if (d <= 0) helperErr = 'Depth must be more than zero.'
-      else helper = riseOverDepth(r, d)
-    } catch (e) {
-      helperErr = e instanceof LengthParseError ? e.message : String(e)
-    }
-  }
-  const setAngle = (deg: number) => {
-    if (!(deg > 0 && deg < 90)) return 'Angle must be between 0 and 90 degrees.'
-    setRoom(updateSlope(sketch, slope!.id, { angle_deg: deg }))
-    return null
-  }
-
   return (
     <section className="ceiling-panel">
       <h3>Ceiling</h3>
       <LengthField label="Ceiling height" valueMm={sketch.ceiling_height} unit={unit}
         onCommit={(mm) => (mm <= 0 ? 'Height must be more than zero.' : (setRoom({ ...sketch, ceiling_height: mm }), null))} />
       <div className="form-actions">
         <button disabled={!wallSel} onClick={() => { const r = addSlope(sketch, wallSel!); setRoom(r.room); select({ kind: 'slope', id: r.id }) }}>
           Add slope to selected wall
         </button>
         <button onClick={onBeamTool}>Add beam (click two points)</button>
       </div>
-      {slope && (
-        <div>
-          <h4>Slope on wall {sketch.walls.findIndex((w) => w.id === slope.wall_id) + 1}</h4>
-          <LengthField label="Knee height" valueMm={slope.knee_height} unit={unit} resetKey={slope.id}
-            onCommit={(mm) => (mm < 0 ? 'Knee height cannot be negative.' : (setRoom(updateSlope(sketch, slope.id, { knee_height: mm })), null))} />
-          <label>Angle (degrees)
-            <input value={angleText ?? String(slope.angle_deg)} onChange={(e) => setAngleText(e.target.value)}
-              onBlur={() => {
-                if (angleText === null) return
-                const v = Number(angleText.replace(',', '.'))
-                const e = Number.isFinite(v) && angleText.trim() ? (v === slope.angle_deg ? null : setAngle(v)) : 'Enter the angle as a number.'
-                setAngleErr(e)
-                if (!e) setAngleText(null)
-              }} />
-          </label>
-          {angleErr && <p className="form-error">{angleErr}</p>}
-          <fieldset>
-            <legend>Rise over depth</legend>
-            <label>Rise<input value={rise} onChange={(e) => setRise(e.target.value)} /></label>
-            <label>Depth<input value={depth} onChange={(e) => setDepth(e.target.value)} /></label>
-            {helper !== null && <p>Angle: <span data-testid="rise-angle">{helper.toFixed(1)}</span>°{' '}
-              <button onClick={() => { setAngle(helper!); setAngleText(null) }}>Use this angle</button></p>}
-            {helperErr && <p className="form-error">{helperErr}</p>}
-          </fieldset>
-          <button onClick={() => { setRoom(removeSlope(sketch, slope.id)); select({ kind: 'wall', id: slope.wall_id }) }}>Delete slope</button>
-        </div>
-      )}
+      {slope && <SlopeEditor key={slope.id} slopeId={slope.id} />}
       {beam && (
         <div>
           <h4>Beam</h4>
           <LengthField label="Beam width" valueMm={beam.width} unit={unit} resetKey={beam.id}
             onCommit={(mm) => (mm <= 0 ? 'Width must be more than zero.' : (setRoom(updateBeam(sketch, beam.id, { width: mm })), null))} />
           <LengthField label="Beam drop" valueMm={beam.drop} unit={unit} resetKey={beam.id}
             onCommit={(mm) => (mm <= 0 ? 'Drop must be more than zero.' : (setRoom(updateBeam(sketch, beam.id, { drop: mm })), null))} />
           <button onClick={() => { setRoom(removeBeam(sketch, beam.id)); select(null) }}>Delete beam</button>
         </div>
       )}
     </section>
+  )
+}
+
+/** Keyed by slope id so typed text can never be applied to a different slope. */
+function SlopeEditor({ slopeId }: { slopeId: string }) {
+  const project = useRoomStore((s) => s.project)
+  const unit = useRoomStore((s) => s.unit)
+  const setRoom = useRoomStore((s) => s.setRoom)
+  const select = useRoomStore((s) => s.select)
+  const [rise, setRise] = useState('')
+  const [depth, setDepth] = useState('')
+  const [angleText, setAngleText] = useState<string | null>(null)
+  const [angleErr, setAngleErr] = useState<string | null>(null)
+  const sketch = project?.room
+  const slope = sketch?.slopes.find((x) => x.id === slopeId)
+  if (!sketch || !slope) return null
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
+  const validAngle = (deg: number) => deg > 0 && deg < 90
+  const setAngle = (deg: number) => {
+    if (!validAngle(deg)) return 'Angle must be between 0 and 90 degrees.'
+    setRoom(updateSlope(sketch, slope.id, { angle_deg: deg }))
+    return null
+  }
+  return (
+    <div>
+      <h4>Slope on wall {sketch.walls.findIndex((w) => w.id === slope.wall_id) + 1}</h4>
+      <LengthField label="Knee height" valueMm={slope.knee_height} unit={unit}
+        onCommit={(mm) => (mm < 0 ? 'Knee height cannot be negative.' : (setRoom(updateSlope(sketch, slope.id, { knee_height: mm })), null))} />
+      <label>Angle (degrees)
+        <input value={angleText ?? String(slope.angle_deg)} onChange={(e) => setAngleText(e.target.value)}
+          onBlur={() => {
+            if (angleText === null) return
+            const v = Number(angleText.replace(',', '.'))
+            const e = Number.isFinite(v) && angleText.trim() ? (v === slope.angle_deg ? null : setAngle(v)) : 'Enter the angle as a number.'
+            setAngleErr(e)
+            if (!e) setAngleText(null)
+          }} />
+      </label>
+      {angleErr && <p className="form-error">{angleErr}</p>}
+      <fieldset>
+        <legend>Rise over depth</legend>
+        <label>Rise<input value={rise} onChange={(e) => setRise(e.target.value)} /></label>
+        <label>Depth<input value={depth} onChange={(e) => setDepth(e.target.value)} /></label>
+        {helper !== null && <p>Angle: <span data-testid="rise-angle">{helper.toFixed(1)}</span>°{' '}
+          <button disabled={!validAngle(helper)} onClick={() => { const e = setAngle(helper!); setAngleErr(e); if (!e) setAngleText(null) }}>Use this angle</button></p>}
+        {helperErr && <p className="form-error">{helperErr}</p>}
+      </fieldset>
+      <button onClick={() => { setRoom(removeSlope(sketch, slope.id)); select({ kind: 'wall', id: slope.wall_id }) }}>Delete slope</button>
+    </div>
   )
 }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t13/frontend/src/room/panels/LengthField.tsx head-t12-fix2/frontend/src/room/panels/LengthField.tsx
--- head-t13/frontend/src/room/panels/LengthField.tsx	2026-11-22 22:09:20
+++ head-t12-fix2/frontend/src/room/panels/LengthField.tsx	2026-11-22 22:18:15
@@ -3,33 +3,35 @@
 import type { Units } from '../../api/types'
 
 interface Props {
   label: string
   valueMm: number
   unit: Units
   /** Called with the parsed mm when it differs from valueMm. Return an error message to reject it. */
   onCommit: (mm: number) => string | null
   /** Changes when the edited element changes, to drop in-progress text. */
   resetKey?: string
+  /** Accept 0 (default: lengths must be greater than zero). */
+  allowZero?: boolean
 }
 
 /** A length input that commits only when the user edited it and the parsed value differs from the stored one. */
-export default function LengthField({ label, valueMm, unit, onCommit, resetKey }: Props) {
+export default function LengthField({ label, valueMm, unit, onCommit, resetKey, allowZero }: Props) {
   const [text, setText] = useState<string | null>(null)
   const [err, setErr] = useState<string | null>(null)
   useEffect(() => { setText(null); setErr(null) }, [resetKey, unit])
   const shown = formatLength(valueMm, unit)
   const commit = () => {
     if (text === null) return
     if (text === shown) return setText(null)
     try {
-      const mm = parseLength(text, unit)
+      const mm = parseLength(text, unit, { allowZero })
       if (mm === valueMm) { setErr(null); return setText(null) }
       const e = onCommit(mm)
       setErr(e)
       if (!e) setText(null)
     } catch (e) {
       setErr(e instanceof LengthParseError ? e.message : String(e))
     }
   }
   return (
     <div>
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t13/frontend/src/room/panels/OpeningsPanel.test.tsx head-t12-fix2/frontend/src/room/panels/OpeningsPanel.test.tsx
--- head-t13/frontend/src/room/panels/OpeningsPanel.test.tsx	2026-11-22 22:09:20
+++ head-t12-fix2/frontend/src/room/panels/OpeningsPanel.test.tsx	2026-11-22 22:18:15
@@ -1,12 +1,12 @@
 import { afterEach, describe, expect, it } from 'vitest'
-import { cleanup, fireEvent, render, screen } from '@testing-library/react'
+import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
 import type { Project } from '../../api/types'
 import { rectangleRoom } from '../geometry'
 import { useRoomStore } from '../store'
 import CeilingPanel from './CeilingPanel'
 import OpeningsPanel from './OpeningsPanel'
 
 const project = (): Project => ({
   schema_version: 1, id: 'p1', name: 'P', created_at: 'x', updated_at: 'x', room: rectangleRoom(4000, 3000),
 })
 afterEach(() => { cleanup(); useRoomStore.getState().reset() })
@@ -28,21 +28,89 @@
     useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
     render(<OpeningsPanel />)
     const input = screen.getByLabelText(/Offset/)
     fireEvent.change(input, { target: { value: '350' } })
     fireEvent.blur(input)
     expect(screen.getByText(/past the end of the wall/)).toBeTruthy()
     expect(useRoomStore.getState().project!.room.doors[0].offset).toBe(1600)
   })
 })
 
+describe('OpeningsPanel fixes', () => {
+  const withDoor = () => {
+    const p = project()
+    p.room.doors = [{ id: 'd1', wall_id: 'w1', offset: 1600, width: 800, height: 2000, hinge: 'start', swing: 'in' }]
+    p.room.windows = [{ id: 'win1', wall_id: 'w1', offset: 100, width: 1000, sill_height: 900, height: 1200 }]
+    return p
+  }
+  it('labels hinge start as Right (seen from inside)', () => {
+    useRoomStore.setState({ project: withDoor(), exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
+    render(<OpeningsPanel />)
+    fireEvent.click(screen.getByText(/Hinge: Right \(seen from inside\)/))
+    expect(useRoomStore.getState().project!.room.doors[0].hinge).toBe('end')
+    expect(screen.getByText(/Hinge: Left \(seen from inside\)/)).toBeTruthy()
+  })
+  it('rejects negative offset and negative sill height', () => {
+    useRoomStore.setState({ project: withDoor(), exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
+    render(<OpeningsPanel />)
+    const off = screen.getByLabelText(/Offset/)
+    fireEvent.change(off, { target: { value: '-5' } })
+    fireEvent.blur(off)
+    expect(screen.getByText(/Can't read/)).toBeTruthy()
+    expect(useRoomStore.getState().project!.room.doors[0].offset).toBe(1600)
+    cleanup()
+    useRoomStore.setState({ selected: { kind: 'window', id: 'win1' } })
+    render(<OpeningsPanel />)
+    const sill = screen.getByLabelText(/Sill height/)
+    fireEvent.change(sill, { target: { value: '-5' } })
+    fireEvent.blur(sill)
+    expect(screen.getByText(/Can't read/)).toBeTruthy()
+    expect(useRoomStore.getState().project!.room.windows[0].sill_height).toBe(900)
+  })
+  it('offset 0 commits', () => {
+    useRoomStore.setState({ project: withDoor(), exact: null, unit: 'cm', selected: { kind: 'door', id: 'd1' } })
+    render(<OpeningsPanel />)
+    const off = screen.getByLabelText(/Offset/)
+    fireEvent.change(off, { target: { value: '0' } })
+    fireEvent.blur(off)
+    expect(useRoomStore.getState().project!.room.doors[0].offset).toBe(0)
+  })
+  it('does not add a door to a wall shorter than the door', () => {
+    const p = project()
+    p.room.walls[1] = { ...p.room.walls[1], start: { x: 4000, y: 0 } }
+    p.room.walls[2] = { ...p.room.walls[2], start: { x: 4000, y: 500 } }
+    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'wall', id: 'w2' } })
+    render(<OpeningsPanel />)
+    fireEvent.click(screen.getByText('Add door'))
+    expect(useRoomStore.getState().project!.room.doors).toHaveLength(0)
+    expect(screen.getByText(/too short/)).toBeTruthy()
+  })
+})
+
 describe('CeilingPanel', () => {
   it('rise over depth converts to angle', () => {
     const p = project()
     p.room.slopes = [{ id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 }]
     useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'slope', id: 's1' } })
     render(<CeilingPanel onBeamTool={() => {}} />)
     fireEvent.change(screen.getByLabelText('Rise'), { target: { value: '1000' } })
     fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '1000' } })
     expect(screen.getByTestId('rise-angle').textContent).toBe('45.0')
+  })
+  it('typed angle text is not applied to another slope; invalid helper angle disables the button', () => {
+    const p = project()
+    p.room.slopes = [
+      { id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 },
+      { id: 's2', wall_id: 'w3', knee_height: 1000, angle_deg: 20 },
+    ]
+    useRoomStore.setState({ project: p, exact: null, unit: 'cm', selected: { kind: 'slope', id: 's1' } })
+    render(<CeilingPanel onBeamTool={() => {}} />)
+    fireEvent.change(screen.getByLabelText(/Angle \(degrees\)/), { target: { value: '45' } })
+    act(() => useRoomStore.getState().select({ kind: 'slope', id: 's2' }))
+    fireEvent.blur(screen.getByLabelText(/Angle \(degrees\)/))
+    const slopes = useRoomStore.getState().project!.room.slopes
+    expect(slopes.map((s) => s.angle_deg)).toEqual([30, 20])
+    fireEvent.change(screen.getByLabelText('Rise'), { target: { value: '1000000' } })
+    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '1' } })
+    expect((screen.getByText('Use this angle') as HTMLButtonElement).disabled).toBe(true)
   })
 })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t13/frontend/src/room/panels/OpeningsPanel.tsx head-t12-fix2/frontend/src/room/panels/OpeningsPanel.tsx
--- head-t13/frontend/src/room/panels/OpeningsPanel.tsx	2026-11-22 22:09:42
+++ head-t12-fix2/frontend/src/room/panels/OpeningsPanel.tsx	2026-11-22 22:18:15
@@ -1,77 +1,84 @@
+import { useState } from 'react'
 import { wallLength } from '../geometry'
 import { addOpening, removeOpening, updateOpening, type OpeningKind } from '../openings'
 import { useRoomStore } from '../store'
 import { formatLength } from '../units'
 import LengthField from './LengthField'
 
 export default function OpeningsPanel() {
   const project = useRoomStore((s) => s.project)
   const exact = useRoomStore((s) => s.exact)
   const selected = useRoomStore((s) => s.selected)
   const unit = useRoomStore((s) => s.unit)
   const setRoom = useRoomStore((s) => s.setRoom)
   const select = useRoomStore((s) => s.select)
+  const [addErr, setAddErr] = useState<string | null>(null)
   const sketch = project?.room ?? null
   if (!sketch) return null
   const room = exact ?? sketch
 
   const kind: OpeningKind | null = selected?.kind === 'door' || selected?.kind === 'window' ? selected.kind : null
   const opening = kind
     ? (kind === 'door' ? sketch.doors : sketch.windows).find((o) => o.id === selected!.id)
     : undefined
   const wallId = opening ? opening.wall_id : selected?.kind === 'wall' ? selected.id : null
   if (!wallId || !sketch.walls.some((w) => w.id === wallId)) return null
   const len = wallLength(room, wallId)
   const corner = sketch.walls.findIndex((w) => w.id === wallId) + 1
 
   const add = (k: OpeningKind) => {
     const r = addOpening(sketch, k, wallId, len)
+    if (!r) return setAddErr(`This wall (${formatLength(len, unit)}) is too short for a ${k}.`)
+    setAddErr(null)
     setRoom(r.room)
     select({ kind: k, id: r.id })
   }
   const patch = (p: Record<string, unknown>) => setRoom(updateOpening(sketch, kind!, opening!.id, p))
 
   return (
     <section className="openings-panel">
       <h3>{opening ? (kind === 'door' ? 'Door' : 'Window') : `Openings on wall ${corner}`}</h3>
       {!opening && (
         <div className="form-actions">
           <button onClick={() => add('door')}>Add door</button>
           <button onClick={() => add('window')}>Add window</button>
         </div>
       )}
+      {!opening && addErr && <p className="form-error">{addErr}</p>}
       {opening && kind && (
         <>
-          <LengthField label={`Offset from corner ${corner}`} valueMm={opening.offset} unit={unit} resetKey={opening.id}
+          <LengthField label={`Offset from corner ${corner}`} valueMm={opening.offset} unit={unit} resetKey={opening.id} allowZero
             onCommit={(mm) => {
               if (mm + opening.width > len) return `Offset puts it past the end of the wall (wall is ${formatLength(len, unit)}, door/window is ${formatLength(opening.width, unit)} wide).`
               patch({ offset: mm })
               return null
             }} />
           <LengthField label="Width" valueMm={opening.width} unit={unit} resetKey={opening.id}
             onCommit={(mm) => {
               if (mm <= 0) return 'Width must be more than zero.'
               if (opening.offset + mm > len) return 'Width puts it past the end of the wall.'
               patch({ width: mm })
               return null
             }} />
           <LengthField label="Height" valueMm={opening.height} unit={unit} resetKey={opening.id}
             onCommit={(mm) => (mm <= 0 ? 'Height must be more than zero.' : (patch({ height: mm }), null))} />
           {kind === 'window' && 'sill_height' in opening && (
-            <LengthField label="Sill height" valueMm={opening.sill_height} unit={unit} resetKey={opening.id}
+            <LengthField label="Sill height" valueMm={opening.sill_height} unit={unit} resetKey={opening.id} allowZero
               onCommit={(mm) => (patch({ sill_height: mm }), null)} />
           )}
           {kind === 'door' && 'hinge' in opening && (
             <div className="form-actions">
+              {/* The room is counter-clockwise, so its interior is left of the wall direction. A person inside
+                  facing the wall has the wall's START corner on their right: hinge 'start' = right, 'end' = left. */}
               <button onClick={() => patch({ hinge: opening.hinge === 'start' ? 'end' : 'start' })}>
-                Hinge: {opening.hinge === 'start' ? 'left' : 'right'}
+                Hinge: {opening.hinge === 'start' ? 'Right (seen from inside)' : 'Left (seen from inside)'}
               </button>
               <button onClick={() => patch({ swing: opening.swing === 'in' ? 'out' : 'in' })}>
                 Swing: {opening.swing}
               </button>
             </div>
           )}
           <button onClick={() => { setRoom(removeOpening(sketch, kind, opening.id)); select({ kind: 'wall', id: wallId }) }}>
             Delete
           </button>
         </>
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t13/frontend/src/room/panels/WallPanel.tsx head-t12-fix2/frontend/src/room/panels/WallPanel.tsx
--- head-t13/frontend/src/room/panels/WallPanel.tsx	2026-11-22 22:06:01
+++ head-t12-fix2/frontend/src/room/panels/WallPanel.tsx	2026-11-22 22:17:31
@@ -1,87 +1,39 @@
-import { useEffect, useState } from 'react'
 import { wallLength } from '../geometry'
 import { useRoomStore } from '../store'
-import { formatLength, LengthParseError, parseLength } from '../units'
+import LengthField from './LengthField'
 
 export default function WallPanel() {
   const project = useRoomStore((s) => s.project)
   const exact = useRoomStore((s) => s.exact)
   const selected = useRoomStore((s) => s.selected)
   const unit = useRoomStore((s) => s.unit)
   const setRoom = useRoomStore((s) => s.setRoom)
   const sketch = project?.room ?? null
   const room = exact ?? sketch
   const id = selected?.kind === 'wall' ? selected.id : null
   const wall = id && sketch ? sketch.walls.find((w) => w.id === id) : undefined
-
-  // null = the user is not editing; the field then always shows the current stored/drawn value
-  const [lenText, setLenText] = useState<string | null>(null)
-  const [thickText, setThickText] = useState<string | null>(null)
-  const [err, setErr] = useState<string | null>(null)
-
-  useEffect(() => {
-    setLenText(null)
-    setThickText(null)
-    setErr(null)
-  }, [id, unit])
-
   if (!sketch || !room || !id || !wall) return null
   const n = sketch.walls.findIndex((w) => w.id === id) + 1
   const stored = sketch.wall_measurements[id]
-  const measured = stored !== undefined
-  const shownLen = formatLength(stored ?? wallLength(room, id), unit)
-  const shownThick = formatLength(wall.thickness, unit)
 
-  const fail = (e: unknown) => setErr(e instanceof LengthParseError ? e.message : String(e))
-
-  const commitLen = () => {
-    if (lenText === null) return
-    if (lenText === shownLen) return setLenText(null) // untouched text: never re-round a stored value
-    try {
-      const mm = parseLength(lenText, unit)
-      setErr(null)
-      setLenText(null)
-      if (mm !== stored) setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } })
-    } catch (e) {
-      fail(e)
-    }
-  }
-  const commitThick = () => {
-    if (thickText === null) return
-    if (thickText === shownThick) return setThickText(null)
-    try {
-      const mm = parseLength(thickText, unit)
-      setErr(null)
-      setThickText(null)
-      if (mm !== wall.thickness) {
-        setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) })
-      }
-    } catch (e) {
-      fail(e)
-    }
-  }
   const clear = () => {
     const { [id]: _gone, ...rest } = sketch.wall_measurements
     setRoom({ ...sketch, wall_measurements: rest })
   }
-  const enter = (fn: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter') fn() }
 
   return (
     <section className="wall-panel">
       <h3>Wall {n}</h3>
-      <label>Length (tape measure)
-        <input value={lenText ?? shownLen} onChange={(e) => setLenText(e.target.value)} onBlur={commitLen} onKeyDown={enter(commitLen)} />
-      </label>
-      <label>Thickness
-        <input value={thickText ?? shownThick} onChange={(e) => setThickText(e.target.value)} onBlur={commitThick} onKeyDown={enter(commitThick)} />
-      </label>
-      {err && <p className="form-error">{err}</p>}
+      <LengthField label="Length (tape measure)" valueMm={stored ?? wallLength(room, id)} unit={unit} resetKey={id}
+        onCommit={(mm) => (setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } }), null)} />
+      <LengthField label="Thickness" valueMm={wall.thickness} unit={unit} resetKey={id}
+        onCommit={(mm) => (setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) }), null)} />
       <div className="form-actions">
         <button onClick={() => setRoom({ ...sketch, closure_wall_id: id })} disabled={sketch.closure_wall_id === id}>
           {sketch.closure_wall_id === id ? 'This wall absorbs the gap' : 'Use this wall to absorb the gap'}
         </button>
-        <button onClick={clear} disabled={!measured}>Clear measurement</button>
+        <button onClick={clear} disabled={stored === undefined}>Clear measurement</button>
       </div>
     </section>
   )
 }
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t13/frontend/src/room/units.test.ts head-t12-fix2/frontend/src/room/units.test.ts
--- head-t13/frontend/src/room/units.test.ts	2026-11-22 20:27:42
+++ head-t12-fix2/frontend/src/room/units.test.ts	2026-11-22 22:18:15
@@ -41,10 +41,18 @@
   it('rounds to the nearest eighth and uses fraction glyphs', () => {
     expect(formatLength(3505 - 3, 'in')).toBe('11′ 5⅞″')
     expect(formatLength(3505 + 3, 'in')).toBe('11′ 6⅛″')
     expect(formatLength(3048, 'in')).toBe('10′ 0″')
     expect(formatLength(254, 'in')).toBe('10″')
   })
   it('carries 11 7/8+ into the next foot', () => {
     expect(formatLength(3657, 'in')).toBe('12′ 0″')
   })
 })
+
+describe('parseLength allowZero', () => {
+  it('accepts 0 only when allowed; negatives always rejected', () => {
+    expect(parseLength('0', 'cm', { allowZero: true })).toBe(0)
+    expect(() => parseLength('0', 'cm')).toThrow()
+    expect(() => parseLength('-5', 'cm', { allowZero: true })).toThrow()
+  })
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t13/frontend/src/room/units.ts head-t12-fix2/frontend/src/room/units.ts
--- head-t13/frontend/src/room/units.ts	2026-11-22 20:27:57
+++ head-t12-fix2/frontend/src/room/units.ts	2026-11-22 22:18:15
@@ -19,35 +19,35 @@
   m: 1000,
   in: MM_PER_INCH,
   '"': MM_PER_INCH,
   '″': MM_PER_INCH,
   ft: MM_PER_FOOT,
   "'": MM_PER_FOOT,
   '′': MM_PER_FOOT,
 }
 
 /** Parse user text into integer mm. An explicit unit in the text overrides `unit`. */
-export function parseLength(text: string, unit: Units): number {
+export function parseLength(text: string, unit: Units, opts: { allowZero?: boolean } = {}): number {
   const s = text.trim().toLowerCase().replace(',', '.')
   if (s === '') throw new LengthParseError('Enter a length')
 
   let mm: number
   const fi = FEET_INCHES.exec(s)
   if (fi) {
     mm = parseFloat(fi[1]) * MM_PER_FOOT + (fi[2] ? parseFloat(fi[2]) * MM_PER_INCH : 0)
   } else {
     const m = SINGLE.exec(s)
     if (!m) throw new LengthParseError(`Can't read "${text.trim()}" as a length`)
     mm = parseFloat(m[1]) * UNIT_MM[m[2] ?? (unit === 'cm' ? 'cm' : 'in')]
   }
   const out = Math.round(mm)
-  if (!Number.isFinite(out) || out <= 0) throw new LengthParseError('Length must be greater than zero')
+  if (!Number.isFinite(out) || out < 0 || (out === 0 && !opts.allowZero)) throw new LengthParseError(opts.allowZero ? 'Length cannot be negative' : 'Length must be greater than zero')
   return out
 }
 
 const FRACTIONS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞']
 
 export function formatLength(mm: number, unit: Units): string {
   if (unit === 'cm') return `${(mm / 10).toFixed(1)} cm`
   const sign = mm < 0 ? '-' : ''
   const eighths = Math.round((Math.abs(mm) / MM_PER_INCH) * 8)
   const feet = Math.floor(eighths / 96)
