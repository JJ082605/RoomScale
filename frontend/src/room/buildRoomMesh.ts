import { ShapeUtils, Vector2 } from 'three'
import type { Point, Room } from '../api/types'
import { heightAtSlopesOnly } from './geometry'

/**
 * Pure (no WebGL) mesh data for the 3D view. Meters, y up: plan (x, y) at height h
 * maps to three (x/1000, h/1000, -y/1000).
 */
export interface MeshData {
  positions: Float32Array
  indices: Uint32Array
}
export interface WallMesh extends MeshData {
  wallId: string
}
/** A box: `size` is [length along the beam, drop, width] on the box's local x, y, z axes. */
export interface BeamBox {
  center: [number, number, number]
  size: [number, number, number]
  rotationY: number
}
export interface RoomMesh {
  floor: MeshData
  walls: WallMesh[]
  ceiling: MeshData
  beams: BeamBox[]
}

type V3 = [number, number, number]
const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]
const DEFAULT_GRID_MM = 250

const toThree = (x: number, y: number, h: number): V3 => [x / 1000, h / 1000, -y / 1000]
/** A horizontal plan direction as a three.js direction. */
const planDir = (dx: number, dy: number): V3 => [dx, 0, -dy]

/** Collects triangles, winding each one so its normal points along `facing`. */
class Builder {
  private pos: number[] = []
  private idx: number[] = []
  private keys = new Map<string, number>()

  vertex(p: V3): number {
    this.pos.push(p[0], p[1], p[2])
    return this.pos.length / 3 - 1
  }

  /** Reuses a vertex already added under the same key. */
  shared(key: string, make: () => V3): number {
    let i = this.keys.get(key)
    if (i === undefined) this.keys.set(key, (i = this.vertex(make())))
    return i
  }

  tri(a: number, b: number, c: number, facing: V3) {
    const p = this.pos
    const u = [p[3 * b] - p[3 * a], p[3 * b + 1] - p[3 * a + 1], p[3 * b + 2] - p[3 * a + 2]]
    const w = [p[3 * c] - p[3 * a], p[3 * c + 1] - p[3 * a + 1], p[3 * c + 2] - p[3 * a + 2]]
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    const dot = n[0] * facing[0] + n[1] * facing[1] + n[2] * facing[2]
    if (dot < 0) this.idx.push(a, c, b)
    else this.idx.push(a, b, c)
  }

  done(): MeshData {
    return { positions: new Float32Array(this.pos), indices: new Uint32Array(this.idx) }
  }
}

const empty = (): MeshData => ({ positions: new Float32Array(0), indices: new Uint32Array(0) })

function buildFloor(poly: Point[]): MeshData {
  const b = new Builder()
  const ids = poly.map((p) => b.vertex(toThree(p.x, p.y, 0)))
  const faces = ShapeUtils.triangulateShape(poly.map((p) => new Vector2(p.x, p.y)), [])
  for (const [i, j, k] of faces) b.tri(ids[i], ids[j], ids[k], UP)
  return b.done()
}

interface Rect { u0: number; u1: number; v0: number; v1: number }

/**
 * Wall i as a closed slab: the interior face (on the polygon edge) extruded outward by the
 * thickness. Wall-local 2D: u along the wall (0..len), v up. Doors are notches in the outline,
 * windows are holes. Both vertical faces wind to face the room, so from outside the nearest
 * walls are back-facing and disappear (dollhouse view).
 */
function buildWall(room: Room, i: number, grid: number): WallMesh | null {
  const n = room.walls.length
  const wall = room.walls[i]
  const a = wall.start
  const end = room.walls[(i + 1) % n].start
  const len = Math.hypot(end.x - a.x, end.y - a.y)
  if (len < 2) return null
  const dx = (end.x - a.x) / len
  const dy = (end.y - a.y) / len
  const [ox, oy] = [dy, -dx] // outward = right-hand side of travel (CCW polygon)
  const t = Math.max(1, wall.thickness)

  const us: number[] = []
  for (let u = 0; u < len - 0.5; u += grid) us.push(u)
  us.push(len)
  const tops = us.map((u) => Math.max(1, heightAtSlopesOnly(room, a.x + u * dx, a.y + u * dy)))
  const topAt = (u: number) => {
    const k = Math.min(us.length - 2, Math.max(0, us.findIndex((x) => x > u) - 1))
    const f = (u - us[k]) / (us[k + 1] - us[k])
    return tops[k] + f * (tops[k + 1] - tops[k])
  }
  const minTop = (u0: number, u1: number) =>
    Math.min(topAt(u0), topAt(u1), ...tops.filter((_, k) => us[k] > u0 && us[k] < u1))

  // Openings, clamped inside the wall; anything invalid or overlapping is skipped.
  const accepted: Rect[] = []
  const fit = (offset: number, width: number, v0: number, v1: number): Rect | null => {
    const u0 = Math.min(Math.max(offset, 1), len - 1)
    const u1 = Math.min(Math.max(offset + width, 1), len - 1)
    if (u1 - u0 < 1) return null
    const r = { u0, u1, v0, v1: Math.min(v1, minTop(u0, u1) - 1) }
    if (r.v1 - r.v0 < 1) return null
    const clash = accepted.some((o) => r.u0 < o.u1 + 1 && r.u1 > o.u0 - 1 && r.v0 < o.v1 + 1 && r.v1 > o.v0 - 1)
    if (clash) return null
    accepted.push(r)
    return r
  }
  const doors = room.doors
    .filter((d) => d.wall_id === wall.id)
    .sort((p, q) => p.offset - q.offset)
    .map((d) => fit(d.offset, d.width, 0, d.height))
    .filter((r): r is Rect => r !== null)
    .sort((p, q) => p.u0 - q.u0)
  const windows = room.windows
    .filter((w) => w.wall_id === wall.id)
    .map((w) => fit(w.offset, w.width, Math.max(1, w.sill_height), w.sill_height + w.height))
    .filter((r): r is Rect => r !== null)

  const contour: Vector2[] = [new Vector2(0, 0)] // counter-clockwise
  for (const d of doors) contour.push(new Vector2(d.u0, 0), new Vector2(d.u0, d.v1), new Vector2(d.u1, d.v1), new Vector2(d.u1, 0))
  contour.push(new Vector2(len, 0))
  for (let k = us.length - 1; k >= 0; k--) contour.push(new Vector2(us[k], tops[k]))
  const holes = windows.map((r) => [
    new Vector2(r.u0, r.v0), new Vector2(r.u0, r.v1), new Vector2(r.u1, r.v1), new Vector2(r.u1, r.v0),
  ]) // clockwise
  const loops = [contour, ...holes]

  const b = new Builder()
  const at = (p: Vector2, w: number) => b.vertex(toThree(a.x + p.x * dx + w * ox, a.y + p.x * dy + w * oy, p.y))
  const inward = planDir(-ox, -oy)
  const faces = ShapeUtils.triangulateShape(contour.slice(), holes.map((h) => h.slice()))
  const flat = loops.flat()
  for (const w of [0, t]) {
    const ids = flat.map((p) => at(p, w))
    for (const [x, y, z] of faces) b.tri(ids[x], ids[y], ids[z], inward)
  }
  // Edges (top, bottom, ends, reveals): each faces away from the wall material.
  const along = planDir(dx, dy)
  for (const loop of loops) {
    for (let k = 0; k < loop.length; k++) {
      const p = loop[k]
      const q = loop[(k + 1) % loop.length]
      const [nu, nv] = [q.y - p.y, -(q.x - p.x)]
      const facing: V3 = [nu * along[0], nv, nu * along[2]]
      const p0 = at(p, 0), q0 = at(q, 0), q1 = at(q, t), p1 = at(p, t)
      b.tri(p0, q0, q1, facing)
      b.tri(p0, q1, p1, facing)
    }
  }
  return { wallId: wall.id, ...b.done() }
}

/** Sutherland–Hodgman clip of a polygon against one axis-aligned half-plane. */
function clip(poly: Point[], axis: 'x' | 'y', limit: number, keepBelow: boolean): Point[] {
  const inside = (p: Point) => (keepBelow ? p[axis] <= limit : p[axis] >= limit)
  const out: Point[] = []
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k]
    const q = poly[(k + 1) % poly.length]
    if (inside(p)) out.push(p)
    if (inside(p) !== inside(q)) {
      const f = (limit - p[axis]) / (q[axis] - p[axis])
      out.push({ x: p.x + f * (q.x - p.x), y: p.y + f * (q.y - p.y) })
    }
  }
  return out
}

/**
 * The floor polygon cut into grid cells, each piece triangulated, every vertex at the slopes-only height.
 * Pieces in neighbouring cells share their boundary vertices, so the surface has no cracks.
 */
function buildCeiling(room: Room, poly: Point[], grid: number): MeshData {
  const b = new Builder()
  const xs = poly.map((p) => p.x)
  const ys = poly.map((p) => p.y)
  const vertex = (p: Point) =>
    b.shared(`${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`, () => toThree(p.x, p.y, heightAtSlopesOnly(room, p.x, p.y)))
  for (let x0 = Math.floor(Math.min(...xs) / grid) * grid; x0 < Math.max(...xs); x0 += grid) {
    for (let y0 = Math.floor(Math.min(...ys) / grid) * grid; y0 < Math.max(...ys); y0 += grid) {
      let piece = clip(poly, 'x', x0, false)
      piece = clip(piece, 'x', x0 + grid, true)
      piece = clip(piece, 'y', y0, false)
      piece = clip(piece, 'y', y0 + grid, true)
      piece = piece.filter((p, k) => {
        const q = piece[(k + 1) % piece.length]
        return Math.abs(p.x - q.x) > 1e-6 || Math.abs(p.y - q.y) > 1e-6
      })
      if (piece.length < 3) continue
      const pts = piece.map((p) => new Vector2(p.x, p.y))
      if (Math.abs(ShapeUtils.area(pts)) < 1e-3) continue
      const ids = piece.map(vertex)
      for (const [i, j, k] of ShapeUtils.triangulateShape(pts, [])) b.tri(ids[i], ids[j], ids[k], DOWN)
    }
  }
  return b.done()
}

function buildBeams(room: Room): BeamBox[] {
  const out: BeamBox[] = []
  for (const bm of room.beams) {
    const dx = bm.end.x - bm.start.x
    const dy = bm.end.y - bm.start.y
    const length = Math.hypot(dx, dy)
    if (bm.drop <= 0 || bm.width <= 0 || length <= 0) continue
    const mx = (bm.start.x + bm.end.x) / 2
    const my = (bm.start.y + bm.end.y) / 2
    // Hang under the slope-aware ceiling so the box never pokes through it.
    const top = heightAtSlopesOnly(room, mx, my)
    const bottom = top - bm.drop
    const lo = Math.max(0, bottom)
    if (top - lo < 1) continue
    out.push({
      center: toThree(mx, my, (top + lo) / 2),
      size: [length / 1000, (top - lo) / 1000, bm.width / 1000],
      rotationY: Math.atan2(dy, dx),
    })
  }
  return out
}

export function buildRoomMesh(room: Room, opts: { ceilingGridMm?: number } = {}): RoomMesh {
  const grid = opts.ceilingGridMm && opts.ceilingGridMm > 0 ? opts.ceilingGridMm : DEFAULT_GRID_MM
  const poly = room.walls.map((w) => w.start)
  if (poly.length < 3) return { floor: empty(), walls: [], ceiling: empty(), beams: [] }
  const walls = room.walls.map((_, i) => buildWall(room, i, grid)).filter((w): w is WallMesh => w !== null)
  return { floor: buildFloor(poly), walls, ceiling: buildCeiling(room, poly, grid), beams: buildBeams(room) }
}
