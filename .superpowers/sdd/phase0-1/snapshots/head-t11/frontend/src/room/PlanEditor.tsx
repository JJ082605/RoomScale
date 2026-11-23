import { useEffect, useMemo, useRef, useState } from 'react'
import type { Point, Room } from '../api/types'
import { snapPoint, wallLength } from './geometry'
import { fitView, hitCorner, hitWall, toScreen, toWorld, wallFrame, zoomAt, type View } from './planView'
import { insertCorner, moveCorner, removeCorner, roomFromCorners } from './roomEdit'
import { useRoomStore } from './store'
import { formatLength } from './units'

export type Tool = 'select' | 'draw' | 'absorb' | 'diagonal'

interface Props {
  tool: Tool
  onToolChange: (t: Tool) => void
  /** Corners (wall ids) picked so far by the diagonal tool. */
  diagPicked: string[]
  onCornerPicked: (wallId: string) => void
}

const GRID_MM = 10
const SLOPE_BAND_MM = 400
const RED = '#dc2626'
const poly = (pts: Point[]) => pts.map((p) => `${p.x},${p.y}`).join(' ')

export default function PlanEditor({ tool, onToolChange, diagPicked, onCornerPicked }: Props) {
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
  const room: Room | null = exact ?? sketch
  const svgRef = useRef<SVGSVGElement>(null)
  const [view, setView] = useState<View>({ tx: 400, ty: 300, s: 0.1 })
  const [drawPts, setDrawPts] = useState<Point[]>([])
  const [cursor, setCursor] = useState<Point | null>(null)
  const [drag, setDrag] = useState<{ id: string; to: Point } | null>(null)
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
  }, [tool])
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
        setRoom(removeCorner(sketch, selected.id))
        select(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tool, selected, sketch, onToolChange, setRoom, select])

  const issueIds = useMemo(() => new Set(issues.map((i) => i.element_id).filter(Boolean) as string[]), [issues])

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

  const n = room.walls.length
  const S = (p: Point) => toScreen(view, p)
  const wallEnds = (i: number): [Point, Point] => [room.walls[i].start, room.walls[(i + 1) % n].start]

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const p = local(e)
    if (tool === 'draw') {
      const w = snapped(e, drawPts.length ? drawPts[drawPts.length - 1] : null)
      if (drawPts.length >= 3) {
        const f = S(drawPts[0])
        if (Math.hypot(f.x - p.x, f.y - p.y) <= 12) {
          setRoom(roomFromCorners(sketch, drawPts))
          setDrawPts([])
          setCursor(null)
          onToolChange('select')
          select(null)
          return
        }
      }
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
    if (panRef.current) {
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
    }
  }

  const endPointer = () => {
    panRef.current = null
    setDrag(null)
  }

  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool !== 'select') return
    const p = local(e)
    if (hitCorner(room, view, p.x, p.y)) return
    const wall = hitWall(room, view, p.x, p.y)
    if (wall) setRoom(insertCorner(sketch, wall))
  }

  const isSel = (kind: string, id: string) => selected?.kind === kind && selected.id === id
  const stroke = (kind: string, id: string, base: string) =>
    issueIds.has(id) ? RED : isSel(kind, id) ? '#2563eb' : base
  const cursorStyle = tool === 'draw' || tool === 'diagonal' ? 'crosshair' : tool === 'absorb' ? 'pointer' : 'default'

  const wallById = (id: string) => room.walls.findIndex((w) => w.id === id)
  /** Point at `offset` mm along a wall, with its frame. */
  const along = (wallId: string, offset: number) => {
    const i = wallById(wallId)
    if (i < 0) return null
    const [a, b] = wallEnds(i)
    const f = wallFrame(a, b)
    return { a, b, f, p: { x: a.x + f.ux * offset, y: a.y + f.uy * offset }, t: room.walls[i].thickness }
  }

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
      <defs>
        <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#92400e" strokeWidth="2" />
        </pattern>
      </defs>

      {keepout.map((z, i) => (
        <polygon key={`ko${i}`} points={poly(z.polygon.map(S))} fill="#ef4444" fillOpacity={0.15} />
      ))}
      {keeplow.map((z, i) => (
        <polygon key={`kl${i}`} points={poly(z.polygon.map(S))} fill="#3b82f6" fillOpacity={0.15} />
      ))}

      {/* floor */}
      <polygon points={poly(room.walls.map((w) => S(w.start)))} fill="#8881" stroke="none" />

      {/* slopes: hatched band along the sloped wall */}
      {room.slopes.map((sl) => {
        const w = along(sl.wall_id, 0)
        if (!w) return null
        const d = { x: w.f.inn.x * SLOPE_BAND_MM, y: w.f.inn.y * SLOPE_BAND_MM }
        const pts = [w.a, w.b, { x: w.b.x + d.x, y: w.b.y + d.y }, { x: w.a.x + d.x, y: w.a.y + d.y }]
        return (
          <polygon key={sl.id} points={poly(pts.map(S))} fill="url(#hatch)" fillOpacity={0.6}
            stroke={stroke('slope', sl.id, '#92400e')} strokeWidth={issueIds.has(sl.id) || isSel('slope', sl.id) ? 2 : 1}
            onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'slope', id: sl.id }) } }} />
        )
      })}

      {/* walls, thickness outward */}
      {room.walls.map((w, i) => {
        const [a, b] = wallEnds(i)
        const f = wallFrame(a, b)
        const t = w.thickness
        const o = { x: f.out.x * t, y: f.out.y * t }
        const quad = [a, b, { x: b.x + o.x, y: b.y + o.y }, { x: a.x + o.x, y: a.y + o.y }]
        const closure = sketch.closure_wall_id === w.id
        const hot = tool === 'absorb'
        return (
          <g key={w.id}>
            <polygon points={poly(quad.map(S))}
              fill={issueIds.has(w.id) ? RED : isSel('wall', w.id) ? '#2563eb' : hot ? '#f59e0b' : closure ? '#a78bfa' : '#6b7280'}
              fillOpacity={0.85} stroke="none" />
          </g>
        )
      })}

      {/* doors */}
      {room.doors.map((d) => {
        const w = along(d.wall_id, d.offset)
        if (!w) return null
        const end = { x: w.p.x + w.f.ux * d.width, y: w.p.y + w.f.uy * d.width }
        const hinge = d.hinge === 'start' ? w.p : end
        const closed = d.hinge === 'start' ? end : w.p
        const dir = d.swing === 'in' ? w.f.inn : w.f.out
        const open = { x: hinge.x + dir.x * d.width, y: hinge.y + dir.y * d.width }
        const [H, C, O] = [S(hinge), S(closed), S(open)]
        const cross = (C.x - H.x) * (O.y - H.y) - (C.y - H.y) * (O.x - H.x)
        const r = d.width * view.s
        const col = stroke('door', d.id, '#374151')
        return (
          <g key={d.id} stroke={col} fill="none" strokeWidth={isSel('door', d.id) || issueIds.has(d.id) ? 2.5 : 1.5}
            onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'door', id: d.id }) } }}>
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
          <g key={win.id} onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'window', id: win.id }) } }}>
            {line(0.3)}{line(0.7)}
          </g>
        )
      })}

      {/* beams: dashed rectangles */}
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
          <polygon key={b.id} points={poly(pts.map(S))} fill="none" strokeDasharray="6 4"
            stroke={stroke('beam', b.id, '#78350f')} strokeWidth={2}
            onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'beam', id: b.id }) } }} />
        )
      })}

      {/* diagonals */}
      {room.diagonals.map((d) => {
        const a = room.walls.find((w) => w.id === d.a)?.start
        const b = room.walls.find((w) => w.id === d.b)?.start
        if (!a || !b) return null
        const A = S(a), B = S(b)
        return (
          <g key={d.id} stroke={stroke('diagonal', d.id, '#7c3aed')} strokeDasharray="2 4" strokeWidth={1.5}>
            <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} />
            <text x={(A.x + B.x) / 2} y={(A.y + B.y) / 2 - 4} fontSize={11} fill="#7c3aed" stroke="none" textAnchor="middle">
              {formatLength(d.length, unit)} M
            </text>
          </g>
        )
      })}

      {/* length labels */}
      {room.walls.map((w, i) => {
        const [a, b] = wallEnds(i)
        const f = wallFrame(a, b)
        const mid = S({ x: (a.x + b.x) / 2 + f.inn.x * 250, y: (a.y + b.y) / 2 + f.inn.y * 250 })
        const measured = sketch.wall_measurements[w.id] !== undefined
        return (
          <text key={w.id} x={mid.x} y={mid.y} fontSize={12} textAnchor="middle" dominantBaseline="middle"
            fill={issueIds.has(w.id) ? RED : 'currentColor'} style={{ pointerEvents: 'none' }}>
            {formatLength(wallLength(room, w.id), unit)}
            {measured && <tspan dx={4} fontSize={9} fontWeight="bold" fill="#16a34a">M</tspan>}
          </text>
        )
      })}

      {/* corner handles */}
      {tool !== 'draw' && room.walls.map((w) => {
        const p = S(drag?.id === w.id ? drag.to : w.start)
        const picked = diagPicked.includes(w.id)
        return (
          <circle key={w.id} cx={p.x} cy={p.y} r={picked ? 7 : 5}
            fill={picked ? '#7c3aed' : isSel('corner', w.id) ? '#2563eb' : '#fff'}
            stroke="#374151" strokeWidth={1.5} />
        )
      })}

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
