import type { Beam, CeilingSlope, Door, Point, Room, Window } from '../api/types'
import { wallLength } from './geometry'

export type OpeningKind = 'door' | 'window'

export const freshId = (taken: string[], prefix: string) => {
  let n = taken.length + 1
  while (taken.includes(`${prefix}${n}`)) n++
  return `${prefix}${n}`
}
export const allIds = (r: Room) => [...r.doors, ...r.windows, ...r.slopes, ...r.beams, ...r.diagonals].map((x) => x.id)

/** Add a door (width 800) or window (width 1000) centered on a wall of the given length. Returns the room and new id. */
export function addOpening(room: Room, kind: OpeningKind, wallId: string, wallLen: number): { room: Room; id: string } | null {
  const id = freshId(allIds(room), kind === 'door' ? 'd' : 'win')
  const width = kind === 'door' ? 800 : 1000
  if (wallLen < width) return null
  const offset = Math.round((wallLen - width) / 2)
  if (kind === 'door') {
    const d: Door = { id, wall_id: wallId, offset, width, height: 2000, hinge: 'start', swing: 'in' }
    return { room: { ...room, doors: [...room.doors, d] }, id }
  }
  const w: Window = { id, wall_id: wallId, offset, width, sill_height: 900, height: 1200 }
  return { room: { ...room, windows: [...room.windows, w] }, id }
}

export function updateOpening(room: Room, kind: OpeningKind, id: string, patch: Partial<Door & Window>): Room {
  const up = <T extends { id: string }>(xs: T[]) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x))
  return kind === 'door' ? { ...room, doors: up(room.doors) } : { ...room, windows: up(room.windows) }
}

/** Slide an opening along its wall, clamped to [0, wallLen - width]. */
export function slideOpening(room: Room, kind: OpeningKind, id: string, offset: number): Room {
  const o = (kind === 'door' ? room.doors : room.windows).find((x) => x.id === id)
  if (!o) return room
  const max = Math.max(0, wallLength(room, o.wall_id) - o.width)
  return updateOpening(room, kind, id, { offset: Math.min(max, Math.max(0, Math.round(offset))) })
}

export function removeOpening(room: Room, kind: OpeningKind, id: string): Room {
  return kind === 'door'
    ? { ...room, doors: room.doors.filter((x) => x.id !== id) }
    : { ...room, windows: room.windows.filter((x) => x.id !== id) }
}

/** Slope angle in degrees (0.1 precision) from rise over depth. */
export function riseOverDepth(rise: number, depth: number): number {
  return Math.round((Math.atan(rise / depth) * 180) / Math.PI * 10) / 10
}

export function addSlope(room: Room, wallId: string): { room: Room; id: string } {
  const id = freshId(allIds(room), 's')
  const s: CeilingSlope = { id, wall_id: wallId, knee_height: 1000, angle_deg: 30 }
  return { room: { ...room, slopes: [...room.slopes, s] }, id }
}
export const updateSlope = (room: Room, id: string, patch: Partial<CeilingSlope>): Room => ({
  ...room, slopes: room.slopes.map((x) => (x.id === id ? { ...x, ...patch } : x)),
})
export const removeSlope = (room: Room, id: string): Room => ({ ...room, slopes: room.slopes.filter((x) => x.id !== id) })

export function addBeam(room: Room, start: Point, end: Point): { room: Room; id: string } {
  const id = freshId(allIds(room), 'b')
  const b: Beam = { id, start, end, width: 100, drop: 200 }
  return { room: { ...room, beams: [...room.beams, b] }, id }
}
export const updateBeam = (room: Room, id: string, patch: Partial<Beam>): Room => ({
  ...room, beams: room.beams.map((x) => (x.id === id ? { ...x, ...patch } : x)),
})
export const removeBeam = (room: Room, id: string): Room => ({ ...room, beams: room.beams.filter((x) => x.id !== id) })
