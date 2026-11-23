import type { Point, Room } from '../api/types'

function wallIndex(room: Room, wallId: string): number {
  const i = room.walls.findIndex((w) => w.id === wallId)
  if (i < 0) throw new Error(`Unknown wall ${wallId}`)
  return i
}

/** Wall i runs from walls[i].start to walls[(i+1) % n].start. */
export function wallSegment(room: Room, wallId: string): [Point, Point] {
  const i = wallIndex(room, wallId)
  return [room.walls[i].start, room.walls[(i + 1) % room.walls.length].start]
}

export function wallLength(room: Room, wallId: string): number {
  const [a, b] = wallSegment(room, wallId)
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** Wall length from `primary` (e.g. the reconciled room), falling back to `fallback` when it lacks the wall. */
export function wallLengthIn(primary: Room, fallback: Room, wallId: string): number {
  return wallLength(primary.walls.some((w) => w.id === wallId) ? primary : fallback, wallId)
}

/** Same ids, order and defaults as the backend's new-project room. */
export function rectangleRoom(widthMm: number, lengthMm: number): Room {
  const corners: [number, number][] = [
    [0, 0],
    [widthMm, 0],
    [widthMm, lengthMm],
    [0, lengthMm],
  ]
  return {
    walls: corners.map(([x, y], i) => ({ id: `w${i + 1}`, start: { x, y }, thickness: 100 })),
    ceiling_height: 2500,
    doors: [],
    windows: [],
    slopes: [],
    beams: [],
    surfaces: {
      wall_color: '#F2F0EB',
      floor_material: 'wood',
      floor_color: '#B08B5E',
      ceiling_color: '#FFFFFF',
    },
    wall_measurements: {},
    diagonals: [],
    closure_wall_id: null,
  }
}

const roundTo = (v: number, step: number) => (step > 0 ? Math.round(v / step) * step : Math.round(v))

/**
 * Snap a drawn point. With angleSnap the segment prev->raw is forced to the nearest
 * multiple of 45 degrees (length kept); axis-aligned results keep the other coordinate
 * exactly. Always rounds to the grid.
 */
export function snapPoint(
  prev: Point,
  raw: Point,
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
  // Project the cursor onto the snapped ray so the point never runs ahead of it.
  const proj = (dx * sx + dy * sy) / Math.hypot(sx, sy)
  if (sx !== 0 && sy !== 0) {
    const c = roundTo(proj / Math.SQRT2, opts.gridMm)
    return { x: prev.x + sx * c, y: prev.y + sy * c }
  }
  const c = roundTo(proj, opts.gridMm)
  return { x: prev.x + sx * c, y: prev.y + sy * c }
}

export function distToSegment(px: number, py: number, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2))
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
}

/** Port of backend height_at (counter-clockwise room). */
export function heightAt(room: Room, x: number, y: number, withBeams = true): number {
  let h = room.ceiling_height
  const n = room.walls.length
  for (const s of room.slopes) {
    const i = room.walls.findIndex((w) => w.id === s.wall_id)
    if (i < 0) continue
    const a = room.walls[i].start
    const b = room.walls[(i + 1) % n].start
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length === 0) continue
    const ux = (b.x - a.x) / length
    const uy = (b.y - a.y) / length
    const t = (x - a.x) * ux + (y - a.y) * uy
    let d = (x - a.x) * -uy + (y - a.y) * ux
    if (t < 0 || t > length || d < -1) continue
    d = Math.max(0, d)
    h = Math.min(h, s.knee_height + d * Math.tan((s.angle_deg * Math.PI) / 180))
  }
  if (!withBeams) return h
  for (const b of room.beams) {
    if (distToSegment(x, y, b.start, b.end) <= b.width / 2) {
      h = Math.min(h, room.ceiling_height - b.drop)
    }
  }
  return h
}

/** heightAt without beams: the roof/ceiling surface itself. Beams hang below it. */
export function heightAtSlopesOnly(room: Room, x: number, y: number): number {
  return heightAt(room, x, y, false)
}
