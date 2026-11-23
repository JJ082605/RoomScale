import type { Point, Room, RoomIssue, Zone } from '../api/types'
import { wallLength, wallSegment } from './geometry'
import { toScreen, wallFrame, type View } from './planView'
import type { Selection } from './store'
import { formatLength } from './units'
import type { Tool } from './PlanEditor'

const RED = '#dc2626'
const SLOPE_BAND_MM = 400
const poly = (pts: Point[]) => pts.map((p) => `${p.x},${p.y}`).join(' ')

interface Props {
  room: Room
  sketch: Room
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
  /** Pointer went down on a door/window (already selected); lets the editor start a drag along the wall. */
  onOpeningDown?: (kind: 'door' | 'window', id: string, e: React.PointerEvent) => void
}

/** The static drawing of the room: zones, walls, openings, beams, diagonals, labels and corner handles. */
export default function PlanScene({ room, sketch, view, unit, tool, issues, selected, select, keepout, keeplow, drag, diagPicked, onOpeningDown }: Props) {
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
    const f = wallFrame(a, b)
    return { a, b, f, p: { x: a.x + f.ux * offset, y: a.y + f.uy * offset }, t: room.walls[i].thickness }
  }
  return (
    <>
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
      <polygon key={sl.id} data-child="1" points={poly(pts.map(S))} fill="url(#hatch)" fillOpacity={0.6}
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
        <polygon data-testid={`wall-${i + 1}`} points={poly(quad.map(S))}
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
      <g key={d.id} data-child="1" data-testid={`door-${d.id}`} stroke={col} fill="none" strokeWidth={isSel('door', d.id) || issueIds.has(d.id) ? 2.5 : 1.5}
        onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'door', id: d.id }); onOpeningDown?.('door', d.id, e) } }}>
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
      <g key={win.id} data-child="1" onPointerDown={(e) => { if (tool === 'select') { e.stopPropagation(); select({ kind: 'window', id: win.id }); onOpeningDown?.('window', win.id, e) } }}>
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
      <polygon key={b.id} data-child="1" points={poly(pts.map(S))} fill="transparent" strokeDasharray="6 4"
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
      <text key={w.id} data-testid={`wall-label-${i + 1}`} x={mid.x} y={mid.y} fontSize={12} textAnchor="middle" dominantBaseline="middle"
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
    </>
  )
}
