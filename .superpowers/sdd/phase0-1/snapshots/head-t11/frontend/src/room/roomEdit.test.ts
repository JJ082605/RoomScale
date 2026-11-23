import { describe, expect, it } from 'vitest'
import { rectangleRoom } from './geometry'
import { addDiagonal, insertCorner, removeCorner, roomFromCorners } from './roomEdit'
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
    const room = { ...r, wall_measurements: { w1: 1, w2: 2, w3: 3 }, closure_wall_id: 'w1' }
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
  })
})
