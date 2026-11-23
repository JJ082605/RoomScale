import { describe, expect, it } from 'vitest'
import { rectangleRoom } from './geometry'
import { addDiagonal, areAdjacent, hasContent, insertCorner, removeCorner, removeCornerLoses, roomFromCorners } from './roomEdit'
import type { Door, Window as Win } from '../api/types'
import { fitView, hitCorner, hitWall, toScreen, toWorld, zoomAt } from './planView'

const r = rectangleRoom(4000, 3000)

describe('roomEdit', () => {
  it('insertCorner adds a midpoint corner with a fresh id and drops the split wall measurement', () => {
    const out = insertCorner({ ...r, wall_measurements: { w1: 4000, w2: 3000 } }, 'w1')
    expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w5', 'w2', 'w3', 'w4'])
    expect(out.walls[1].start).toEqual({ x: 2000, y: 0 })
    expect(out.wall_measurements).toEqual({ w2: 3000 })
  })

  it('removeCorner needs more than 3 walls and cleans references', () => {
    const room = { ...r, wall_measurements: { w1: 1, w2: 2, w3: 3 }, closure_wall_id: 'w2' }
    expect(removeCornerLoses(room, 'w2')).toBe(true)
    const out = removeCorner(room, 'w2')
    expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w3', 'w4'])
    expect(out.wall_measurements).toEqual({ w3: 3 })
    expect(out.closure_wall_id).toBeNull()
    expect(removeCorner(out, 'w3')).toBe(out)
  })

  it('roomFromCorners keeps ceiling and surfaces', () => {
    const base = { ...r, ceiling_height: 2700 }
    const out = roomFromCorners(base, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }])
    expect(out.ceiling_height).toBe(2700)
    expect(out.walls.map((w) => w.id)).toEqual(['w1', 'w2', 'w3'])
  })

  it('addDiagonal gives unique ids', () => {
    const out = addDiagonal(addDiagonal(r, 'w1', 'w3', 5000), 'w2', 'w4', 5000)
    expect(out.diagonals.map((d) => d.id)).toEqual(['d1', 'd2'])
  })

  it('addDiagonal ids never collide with doors, windows, slopes or beams', () => {
    const withDoor = { ...r, doors: [{ id: 'd1', wall_id: 'w1', offset: 100, width: 800, height: 2000, hinge: 'start' as const, swing: 'in' as const }] }
    const out = addDiagonal(withDoor, 'w1', 'w3', 5000)
    expect(out.diagonals[0].id).not.toBe('d1')
    const ids = [...out.doors, ...out.windows, ...out.slopes, ...out.beams, ...out.diagonals].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

const door = (id: string, wall_id: string, offset: number): Door => ({
  id, wall_id, offset, width: 900, height: 2000, hinge: 'start', swing: 'in',
})
const win = (id: string, wall_id: string, offset: number): Win => ({
  id, wall_id, offset, width: 800, sill_height: 900, height: 1200,
})

describe('openings on corner edits', () => {
  it('removeCorner keeps the previous wall elements and moves the removed wall openings onto the merged wall', () => {
    // remove corner w2 (4000,0): w1 now runs (0,0)->(4000,3000); w2 ran (4000,0)->(4000,3000)
    const room = { ...r, doors: [door('d1', 'w1', 500), door('d2', 'w2', 600)], windows: [win('x1', 'w2', 1000), win('x2', 'w3', 100)] }
    const out = removeCorner(room, 'w2')
    expect(out.doors.find((d) => d.id === 'd1')).toMatchObject({ wall_id: 'w1', offset: 500 })
    const d2 = out.doors.find((d) => d.id === 'd2')!
    expect(d2.wall_id).toBe('w1')
    // physical point (4000,600) projected on the (0,0)->(4000,3000) segment (unit 0.8,0.6)
    expect(d2.offset).toBe(Math.round(4000 * 0.8 + 600 * 0.6))
    expect(out.windows.find((d) => d.id === 'x2')).toMatchObject({ wall_id: 'w3', offset: 100 })
    expect(out.windows.find((d) => d.id === 'x1')!.wall_id).toBe('w1')
  })

  it('removeCorner does not need confirmation when nothing is lost', () => {
    expect(removeCornerLoses({ ...r, doors: [door('d1', 'w1', 500)] }, 'w2')).toBe(false)
  })

  it('insertCorner moves openings past the midpoint to the new wall and keeps straddlers', () => {
    const room = { ...r, doors: [door('d1', 'w1', 500), door('d2', 'w1', 2500), door('d3', 'w1', 1800)] }
    const out = insertCorner(room, 'w1')
    expect(out.doors.find((d) => d.id === 'd1')).toMatchObject({ wall_id: 'w1', offset: 500 })
    expect(out.doors.find((d) => d.id === 'd2')).toMatchObject({ wall_id: 'w5', offset: 500 })
    expect(out.doors.find((d) => d.id === 'd3')).toMatchObject({ wall_id: 'w1', offset: 1800 })
  })

  it('insertCorner copies a slope onto the new half', () => {
    const out = insertCorner({ ...r, slopes: [{ id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 30 }] }, 'w1')
    expect(out.slopes.map((s) => s.wall_id).sort()).toEqual(['w1', 'w5'])
  })
})

describe('room replacement helpers', () => {
  it('hasContent', () => {
    expect(hasContent(r)).toBe(false)
    expect(hasContent({ ...r, wall_measurements: { w1: 4000 } })).toBe(true)
    expect(hasContent({ ...r, closure_wall_id: 'w1' })).toBe(true)
    expect(hasContent(addDiagonal(r, 'w1', 'w3', 5000))).toBe(true)
    expect(hasContent({ ...r, doors: [door('d1', 'w1', 0)] })).toBe(true)
  })
  it('roomFromCorners keeps the most common wall thickness', () => {
    const base = { ...r, walls: r.walls.map((w, i) => ({ ...w, thickness: i === 0 ? 100 : 200 })) }
    const out = roomFromCorners(base, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }])
    expect(out.walls.every((w) => w.thickness === 200)).toBe(true)
  })
  it('areAdjacent', () => {
    expect(areAdjacent(r, 'w1', 'w2')).toBe(true)
    expect(areAdjacent(r, 'w4', 'w1')).toBe(true)
    expect(areAdjacent(r, 'w1', 'w3')).toBe(false)
  })
})

describe('planView', () => {
  const v = fitView(r.walls.map((w) => w.start), 800, 600)
  it('fitView contains the room and round-trips coordinates', () => {
    const p = toScreen(v, { x: 4000, y: 3000 })
    expect(p.x).toBeLessThan(800)
    expect(p.y).toBeGreaterThan(0)
    const w = toWorld(v, p.x, p.y)
    expect(w.x).toBeCloseTo(4000)
    expect(w.y).toBeCloseTo(3000)
  })
  it('zoomAt keeps the cursor point fixed', () => {
    const before = toWorld(v, 300, 200)
    const z = zoomAt(v, 300, 200, 1.5)
    const after = toWorld(z, 300, 200)
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
  })
  it('hit testing', () => {
    const c = toScreen(v, { x: 4000, y: 0 })
    expect(hitCorner(r, v, c.x + 3, c.y - 3)).toBe('w2')
    const m = toScreen(v, { x: 4000, y: 1500 })
    expect(hitCorner(r, v, m.x, m.y)).toBeNull()
    expect(hitWall(r, v, m.x + 2, m.y)).toBe('w2')
    expect(hitWall(r, v, 400, 300)).toBeNull()
    // inside the drawn band (50 mm outside the interior face, thickness 100)
    const band = toScreen(v, { x: 4050, y: 1500 })
    expect(hitWall(r, v, band.x, band.y, 0)).toBe('w2')
  })
})
