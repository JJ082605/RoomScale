import type { Point, Room } from '../api/types'

/** Screen = (tx + x*s, ty - y*s): world y points up, screen y points down. */
export interface View {
  tx: number
  ty: number
  s: number
}

export const toScreen = (v: View, p: Point): Point => ({ x: v.tx + p.x * v.s, y: v.ty - p.y * v.s })
export const toWorld = (v: View, sx: number, sy: number): Point => ({ x: (sx - v.tx) / v.s, y: (v.ty - sy) / v.s })

export function fitView(points: Point[], width: number, height: number, margin = 60): View {
  if (points.length === 0) return { tx: width / 2, ty: height / 2, s: 0.1 }
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const minX = Math.min(...xs), maxX = Math.max(...xs)
  const minY = Math.min(...ys), maxY = Math.max(...ys)
  const w = Math.max(maxX - minX, 1)
  const h = Math.max(maxY - minY, 1)
  const s = Math.min((width - 2 * margin) / w, (height - 2 * margin) / h)
  return {
    s,
    tx: width / 2 - ((minX + maxX) / 2) * s,
    ty: height / 2 + ((minY + maxY) / 2) * s,
  }
}

/** Zoom keeping the world point under the cursor fixed. */
export function zoomAt(v: View, sx: number, sy: number, factor: number): View {
  const s = Math.min(5, Math.max(0.005, v.s * factor))
  const w = toWorld(v, sx, sy)
  return { s, tx: sx - w.x * s, ty: sy + w.y * s }
}

export const cornerPoints = (room: Room): Point[] => room.walls.map((w) => w.start)

/** Id of the wall whose START corner is within radiusPx of the screen point, else null. */
export function hitCorner(room: Room, v: View, sx: number, sy: number, radiusPx = 10): string | null {
  let best: string | null = null
  let bestD = radiusPx
  for (const w of room.walls) {
    const p = toScreen(v, w.start)
    const d = Math.hypot(p.x - sx, p.y - sy)
    if (d <= bestD) {
      best = w.id
      bestD = d
    }
  }
  return best
}

export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Id of the wall nearest the screen point within tolPx, else null. */
export function hitWall(room: Room, v: View, sx: number, sy: number, tolPx = 8): string | null {
  const n = room.walls.length
  const p = { x: sx, y: sy }
  let best: string | null = null
  let bestD = tolPx
  room.walls.forEach((w, i) => {
    const d = distToSegment(p, toScreen(v, w.start), toScreen(v, room.walls[(i + 1) % n].start))
    if (d <= bestD) {
      best = w.id
      bestD = d
    }
  })
  return best
}

/** Unit vectors along a wall and the outward normal (right of travel for a counter-clockwise room). */
export function wallFrame(a: Point, b: Point) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len
  return { ux, uy, out: { x: uy, y: -ux }, inn: { x: -uy, y: ux }, len }
}
