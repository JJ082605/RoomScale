import type { Point, Room } from '../api/types'
import { rectangleRoom } from './geometry'

function nextWallId(room: Room): string {
  let n = room.walls.length + 1
  while (room.walls.some((w) => w.id === `w${n}`)) n++
  return `w${n}`
}

const uniqueId = (taken: Set<string>, base: string) => {
  let id = base
  for (let k = 2; taken.has(id); k++) id = `${base}-${k}`
  return id
}

/**
 * Insert a corner at the midpoint of a wall. The split wall's measurement no longer applies, so it is dropped.
 * Doors/windows that start at or past the midpoint move to the new second half (offset - half). An opening that
 * straddles the midpoint stays on the first wall; validation flags it. A slope applies to a whole wall, so the
 * new half gets a copy of it.
 */
export function insertCorner(room: Room, wallId: string): Room {
  const i = room.walls.findIndex((w) => w.id === wallId)
  if (i < 0) return room
  const a = room.walls[i].start
  const b = room.walls[(i + 1) % room.walls.length].start
  const mid: Point = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }
  const half = Math.hypot(mid.x - a.x, mid.y - a.y)
  const newId = nextWallId(room)
  const walls = [...room.walls]
  walls.splice(i + 1, 0, { id: newId, start: mid, thickness: room.walls[i].thickness })
  const { [wallId]: _dropped, ...measurements } = room.wall_measurements
  const move = <T extends { wall_id: string; offset: number }>(items: T[]): T[] =>
    items.map((d) => (d.wall_id === wallId && d.offset >= half ? { ...d, wall_id: newId, offset: Math.round(d.offset - half) } : d))
  const taken = new Set(room.slopes.map((x) => x.id))
  const copies = room.slopes
    .filter((x) => x.wall_id === wallId)
    .map((x) => ({ ...x, id: uniqueId(taken, x.id), wall_id: newId }))
  return {
    ...room,
    walls,
    doors: move(room.doors),
    windows: move(room.windows),
    slopes: [...room.slopes, ...copies],
    wall_measurements: measurements,
  }
}

/** True when removing this corner would discard measurements, diagonals or slopes (openings are moved, not dropped). */
export function removeCornerLoses(room: Room, wallId: string): boolean {
  const n = room.walls.length
  const i = room.walls.findIndex((w) => w.id === wallId)
  if (i < 0) return false
  const prevId = room.walls[(i + n - 1) % n].id
  return (
    wallId in room.wall_measurements ||
    prevId in room.wall_measurements ||
    room.diagonals.some((d) => d.a === wallId || d.b === wallId) ||
    room.slopes.some((s) => s.wall_id === wallId)
  )
}

/**
 * Remove the corner that starts `wallId`. That wall goes away and the previous wall now runs to the next corner.
 * Needs at least 4 walls. The previous wall keeps its openings and slope; the removed wall's openings move onto the
 * merged wall (offset projected along the new segment; validation flags any that no longer fit). Measurements on both
 * walls, diagonals at the corner, the removed wall's slope, and closure_wall_id if it was the removed wall are dropped.
 */
export function removeCorner(room: Room, wallId: string): Room {
  const n = room.walls.length
  const i = room.walls.findIndex((w) => w.id === wallId)
  if (i < 0 || n <= 3) return room
  const prev = room.walls[(i + n - 1) % n]
  const removed = room.walls[i]
  const next = room.walls[(i + 1) % n]
  const gone = new Set([wallId, prev.id])
  const ru = unit(removed.start, next.start)
  const nu = unit(prev.start, next.start)
  const reproject = <T extends { wall_id: string; offset: number }>(items: T[]): T[] =>
    items.map((d) => {
      if (d.wall_id !== wallId) return d
      const px = removed.start.x + ru.x * d.offset
      const py = removed.start.y + ru.y * d.offset
      const off = (px - prev.start.x) * nu.x + (py - prev.start.y) * nu.y
      return { ...d, wall_id: prev.id, offset: Math.max(0, Math.round(off)) }
    })
  return {
    ...room,
    walls: room.walls.filter((w) => w.id !== wallId),
    doors: reproject(room.doors),
    windows: reproject(room.windows),
    slopes: room.slopes.filter((d) => d.wall_id !== wallId),
    diagonals: room.diagonals.filter((d) => d.a !== wallId && d.b !== wallId),
    wall_measurements: Object.fromEntries(Object.entries(room.wall_measurements).filter(([k]) => !gone.has(k))),
    closure_wall_id: room.closure_wall_id === wallId ? null : room.closure_wall_id,
  }
}

function unit(a: Point, b: Point): Point {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
}

/** Anything the user entered beyond bare corners (replacing the room would lose it). */
export function hasContent(room: Room): boolean {
  return (
    room.doors.length + room.windows.length + room.slopes.length + room.beams.length + room.diagonals.length > 0 ||
    Object.keys(room.wall_measurements).length > 0 ||
    room.closure_wall_id !== null
  )
}

function commonThickness(room: Room): number {
  const counts = new Map<number, number>()
  for (const w of room.walls) counts.set(w.thickness, (counts.get(w.thickness) ?? 0) + 1)
  let best = 100, bestN = 0
  for (const [t, c] of counts) if (c > bestN) { best = t; bestN = c }
  return best
}

/** A fresh room from drawn/typed corners, keeping the old room's ceiling height, surfaces and typical wall thickness. */
export function roomFromCorners(base: Room, corners: Point[]): Room {
  const fresh = rectangleRoom(1, 1)
  const thickness = commonThickness(base)
  return {
    ...fresh,
    ceiling_height: base.ceiling_height,
    surfaces: base.surfaces,
    walls: corners.map((start, i) => ({ id: `w${i + 1}`, start, thickness })),
  }
}

/** Corners (wall ids) that share a wall. */
export function areAdjacent(room: Room, a: string, b: string): boolean {
  const n = room.walls.length
  const i = room.walls.findIndex((w) => w.id === a)
  const j = room.walls.findIndex((w) => w.id === b)
  if (i < 0 || j < 0) return false
  return (i + 1) % n === j || (j + 1) % n === i
}

export function moveCorner(room: Room, wallId: string, to: Point): Room {
  return { ...room, walls: room.walls.map((w) => (w.id === wallId ? { ...w, start: to } : w)) }
}

export function addDiagonal(room: Room, a: string, b: string, length: number): Room {
  let n = room.diagonals.length + 1
  while (room.diagonals.some((d) => d.id === `d${n}`)) n++
  return { ...room, diagonals: [...room.diagonals, { id: `d${n}`, a, b, length }] }
}
