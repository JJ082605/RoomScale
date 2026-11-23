import { useEffect, useRef, useState } from 'react'
import type { Point, Room } from '../api/types'
import { snapPoint, wallSegment } from './geometry'
import { addBeam, slideOpening, type OpeningKind } from './openings'
import { fitView, hitCorner, hitWall, toScreen, toWorld, wallFrame, zoomAt, type View } from './planView'
import PlanScene from './PlanScene'
import { hasContent, insertCorner, moveCorner, removeCorner, removeCornerLoses, roomFromCorners } from './roomEdit'
import { useRoomStore } from './store'
import { formatLength } from './units'
import { confirmAction } from '../ui/confirm'

export type Tool = 'select' | 'draw' | 'absorb' | 'diagonal' | 'beam'

interface Props {
  tool: Tool
  onToolChange: (t: Tool) => void
  /** Corners (wall ids) picked so far by the diagonal tool. */
  diagPicked: string[]
  onCornerPicked: (wallId: string) => void
  /** Increment to refit the view to the room. */
  fitSignal?: number
}

const GRID_MM = 10
const poly = (pts: Point[]) => pts.map((p) => `${p.x},${p.y}`).join(' ')
const CONFIRM_REPLACE = 'Replace the room? Your measurements, doors, windows and other items will be removed.'

export default function PlanEditor({ tool, onToolChange, diagPicked, onCornerPicked, fitSignal = 0 }: Props) {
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
  const svgRef = useRef<SVGSVGElement>(null)
  const [view, setView] = useState<View>({ tx: 400, ty: 300, s: 0.1 })
  const [drawPts, setDrawPts] = useState<Point[]>([])
  const [cursor, setCursor] = useState<Point | null>(null)
  const [drag, setDrag] = useState<{ id: string; to: Point } | null>(null)
  const [beamStart, setBeamStart] = useState<Point | null>(null)
  // dragging a door/window along its wall; grab = distance from the opening's start to where it was grabbed
  const openingDrag = useRef<{ kind: OpeningKind; id: string; wallId: string; grab: number } | null>(null)
  // while a corner is being dragged show the sketch so the walls follow the cursor
  const room: Room | null = drag ? sketch : exact ?? sketch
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

  useEffect(() => {
    if (fitSignal > 0 && sketch) fit(sketch)
  }, [fitSignal]) // eslint-disable-line react-hooks/exhaustive-deps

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
    return () => el.removeEventListener('wheel', onWheel)
  }, [project !== null])

  // leaving draw mode (any way) clears the in-progress shape; Esc cancels
  useEffect(() => {
    if (tool !== 'draw') {
      setDrawPts([])
      setCursor(null)
    }
    if (tool !== 'beam') setBeamStart(null)
  }, [tool])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'Escape') {
        setDrawPts([])
        setCursor(null)
        setDrag(null)
        setBeamStart(null)
        if (tool !== 'select') onToolChange('select')
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected?.kind === 'corner' && sketch) {
        const cornerId = selected.id
        void (async () => {
          if (removeCornerLoses(sketch, cornerId) && !(await confirmAction('Removing this corner also removes measurements, diagonals or a slope on the walls next to it. Continue?', 'Remove corner'))) return
          const current = useRoomStore.getState().project?.room
          if (!current || !current.walls.some((w) => w.id === cornerId)) return
          setRoom(removeCorner(current, cornerId))
          select(null)
        })()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tool, selected, sketch, onToolChange, setRoom, select])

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

  const S = (p: Point) => toScreen(view, p)

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const p = local(e)
    if (tool === 'draw') {
      const w = snapped(e, drawPts.length ? drawPts[drawPts.length - 1] : null)
      if (drawPts.length >= 3) {
        const f = S(drawPts[0])
        if (Math.hypot(f.x - p.x, f.y - p.y) <= 12) {
          const pts = drawPts
          void (async () => {
            if (hasContent(sketch) && !(await confirmAction(CONFIRM_REPLACE, 'Replace room'))) return
            const current = useRoomStore.getState().project?.room ?? sketch
            const next = roomFromCorners(current, pts)
            setRoom(next)
            fit(next)
            setDrawPts([])
            setCursor(null)
            onToolChange('select')
            select(null)
          })()
          return
        }
      }
      const last = drawPts[drawPts.length - 1]
      if (last && Math.hypot(last.x - w.x, last.y - w.y) < 1) return
      setDrawPts([...drawPts, w])
      return
    }
    if (tool === 'beam') {
      const w = snapped(e, beamStart)
      if (!beamStart) setBeamStart(w)
      else if (Math.hypot(w.x - beamStart.x, w.y - beamStart.y) >= 1) {
        const r = addBeam(sketch, beamStart, w)
        setRoom(r.room)
        select({ kind: 'beam', id: r.id })
        setBeamStart(null)
        onToolChange('select')
      }
      return
    }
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
        onToolChange('select')
      }
      return
    }
    if (corner) {
      select({ kind: 'corner', id: corner })
      const start = room.walls.find((w) => w.id === corner)!.start
      setDrag({ id: corner, to: start })
      svgRef.current!.setPointerCapture?.(e.pointerId)
      return
    }
    const wall = hitWall(room, view, p.x, p.y)
    if (wall) {
      select({ kind: 'wall', id: wall })
      return
    }
    select(null)
    panRef.current = { x: e.clientX, y: e.clientY, view }
    svgRef.current!.setPointerCapture?.(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (openingDrag.current) {
      const od = openingDrag.current
      const [a, b] = wallSegment(sketch, od.wallId)
      const f = wallFrame(a, b)
      const w = worldOf(e)
      setRoom(slideOpening(sketch, od.kind, od.id, (w.x - a.x) * f.ux + (w.y - a.y) * f.uy - od.grab))
    } else if (panRef.current) {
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
    } else if (tool === 'beam' && beamStart) {
      setCursor(snapped(e, beamStart))
    }
  }

  const endPointer = () => {
    panRef.current = null
    openingDrag.current = null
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

  const startOpeningDrag = (kind: OpeningKind, id: string, e: React.PointerEvent) => {
    const o = (kind === 'door' ? sketch.doors : sketch.windows).find((x) => x.id === id)
    if (!o) return
    const [a, b] = wallSegment(sketch, o.wall_id)
    const f = wallFrame(a, b)
    const w = worldOf(e)
    openingDrag.current = { kind, id, wallId: o.wall_id, grab: (w.x - a.x) * f.ux + (w.y - a.y) * f.uy - o.offset }
    svgRef.current?.setPointerCapture?.(e.pointerId)
  }

  const cursorStyle = tool === 'draw' || tool === 'beam' || tool === 'diagonal' ? 'crosshair' : tool === 'absorb' ? 'pointer' : 'default'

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
        selected={selected} select={select} keepout={keepout} keeplow={keeplow} drag={drag} diagPicked={diagPicked} onOpeningDown={startOpeningDrag} />

      {tool === 'beam' && beamStart && (
        <g stroke="#78350f" strokeWidth={2} strokeDasharray="6 4">
          <line x1={S(beamStart).x} y1={S(beamStart).y} x2={S(cursor ?? beamStart).x} y2={S(cursor ?? beamStart).y} />
        </g>
      )}

      {/* draw preview */}
      {tool === 'draw' && drawPts.length > 0 && (
        <g stroke="#2563eb" strokeWidth={2} fill="none">
          <polyline points={poly([...drawPts, ...(cursor ? [cursor] : [])].map(S))} />
          {drawPts.map((p, i) => (
            <circle key={i} cx={S(p).x} cy={S(p).y} r={i === 0 ? 7 : 4} fill="#fff" />
          ))}
          {cursor && drawPts.length > 0 && (
            <text x={S(cursor).x + 10} y={S(cursor).y - 10} fontSize={12} fill="#2563eb" stroke="none">
              {formatLength(Math.hypot(cursor.x - drawPts[drawPts.length - 1].x, cursor.y - drawPts[drawPts.length - 1].y), unit)}
            </text>
          )}
        </g>
      )}
    </svg>
  )
}
