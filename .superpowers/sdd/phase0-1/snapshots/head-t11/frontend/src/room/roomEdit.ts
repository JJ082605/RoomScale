import type { Point, Room } from '../api/types'
import { rectangleRoom } from './geometry'

function nextWallId(room: Room): string {
  let n = room.walls.length + 1
  while (room.walls.some((w) => w.id === `w${n}`)) n++
  return `w${n}`
}

/** Insert a corner at the midpoint of a wall. The split wall's measurement no longer applies, so it is dropped. */
export function insertCorner(room: Room, wallId: string): Room {
  const i = room.walls.findIndex((w) => w.id === wallId)
  if (i < 0) return room
  const a = room.walls[i].start
  const b = room.walls[(i + 1) % room.walls.length].start
  const mid: Point = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }
  const walls = [...room.walls]
  walls.splice(i + 1, 0, { id: nextWallId(room), start: mid, thickness: room.walls[i].thickness })
  const { [wallId]: _dropped, ...measurements } = room.wall_measurements
  return { ...room, walls, wall_measurements: measurements }
}

/**
 * Remove the corner that starts `wallId` (that wall goes away; the previous wall now runs to the next corner).
 * Needs at least 4 walls. Openings and measurements on the two affected walls, and diagonals at the corner, are dropped.
 */
export function removeCorner(room: Room, wallId: string): Room {
  const n = room.walls.length
  const i = room.walls.findIndex((w) => w.id === wallId)
  if (i < 0 || n <= 3) return room
  const prevId = room.walls[(i + n - 1) % n].id
  const gone = new Set([wallId, prevId])
  const measurements = Object.fromEntries(Object.entries(room.wall_measurements).filter(([k]) => !gone.has(k)))
  return {
    ...room,
    walls: room.walls.filter((w) => w.id !== wallId),
    doors: room.doors.filter((d) => !gone.has(d.wall_id)),
    windows: room.windows.filter((d) => !gone.has(d.wall_id)),
    slopes: room.slopes.filter((d) => !gone.has(d.wall_id)),
    diagonals: room.diagonals.filter((d) => d.a !== wallId && d.b !== wallId),
    wall_measurements: measurements,
    closure_wall_id: room.closure_wall_id === wallId || room.closure_wall_id === prevId ? null : room.closure_wall_id,
  }
}

/** A fresh room from drawn/typed corners, keeping the old room's ceiling height and surfaces. */
export function roomFromCorners(base: Room, corners: Point[]): Room {
  const fresh = rectangleRoom(1, 1)
  return {
    ...fresh,
    ceiling_height: base.ceiling_height,
    surfaces: base.surfaces,
    walls: corners.map((start, i) => ({ id: `w${i + 1}`, start, thickness: 100 })),
  }
}

export function moveCorner(room: Room, wallId: string, to: Point): Room {
  return { ...room, walls: room.walls.map((w) => (w.id === wallId ? { ...w, start: to } : w)) }
}

export function addDiagonal(room: Room, a: string, b: string, length: number): Room {
  let n = room.diagonals.length + 1
  while (room.diagonals.some((d) => d.id === `d${n}`)) n++
  return { ...room, diagonals: [...room.diagonals, { id: `d${n}`, a, b, length }] }
}
