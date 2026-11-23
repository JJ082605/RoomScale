import { describe, expect, it } from 'vitest'
import type { Room } from '../api/types'
import { buildRoomMesh } from './buildRoomMesh'
import { heightAt, heightAtSlopesOnly, rectangleRoom } from './geometry'

type Tri = [number, number, number][]

function triangles(positions: Float32Array, indices: Uint32Array): Tri[] {
  const out: Tri[] = []
  const v = (i: number): [number, number, number] => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]]
  for (let k = 0; k < indices.length; k += 3) out.push([v(indices[k]), v(indices[k + 1]), v(indices[k + 2])])
  return out
}

function area([a, b, c]: Tri): number {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2
}

/** Area of the wall's triangles lying in the interior face plane z = 0 (w1 runs along plan y = 0). */
function w1InteriorArea(room: Room): number {
  const w1 = buildRoomMesh(room).walls.find((w) => w.wallId === 'w1')!
  return triangles(w1.positions, w1.indices)
    .filter((t) => t.every((p) => Math.abs(p[2]) < 1e-6))
    .reduce((s, t) => s + area(t), 0)
}

function sloped(): Room {
  const r = rectangleRoom(4000, 3000)
  r.slopes = [{ id: 's1', wall_id: 'w1', knee_height: 1000, angle_deg: 45 }]
  return r
}

describe('buildRoomMesh', () => {
  it('floor area matches polygon', () => {
    const { floor } = buildRoomMesh(rectangleRoom(4000, 3000))
    const total = triangles(floor.positions, floor.indices).reduce((s, t) => s + area(t), 0)
    expect(Math.abs(total - 12.0)).toBeLessThan(0.001)
  })

  it('wall count equals walls', () => {
    const r = rectangleRoom(4000, 3000)
    expect(buildRoomMesh(r).walls.map((w) => w.wallId)).toEqual(r.walls.map((w) => w.id))
  })

  it('door makes a hole', () => {
    const plain = rectangleRoom(4000, 3000)
    const withDoor = rectangleRoom(4000, 3000)
    withDoor.doors = [{ id: 'd1', wall_id: 'w1', offset: 1000, width: 800, height: 2000, hinge: 'start', swing: 'in' }]
    const before = w1InteriorArea(plain)
    expect(Math.abs(before - 10.0)).toBeLessThan(0.001)
    const reduction = before - w1InteriorArea(withDoor)
    expect(Math.abs(reduction - 0.8 * 2.0)).toBeLessThan(0.016)
  })

  it('wall top follows slope', () => {
    const r = sloped()
    const mesh = buildRoomMesh(r)
    const n = r.walls.length
    for (const wm of mesh.walls) {
      const i = r.walls.findIndex((w) => w.id === wm.wallId)
      const a = r.walls[i].start
      const b = r.walls[(i + 1) % n].start
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      const tops: number[] = []
      for (let k = 0; k < wm.positions.length; k += 3) {
        const x = wm.positions[k] * 1000
        const y = wm.positions[k + 1]
        const py = -wm.positions[k + 2] * 1000
        const dist = Math.abs((x - a.x) * (b.y - a.y) - (py - a.y) * (b.x - a.x)) / len
        if (dist > 0.01 || y < 1e-6) continue // only the top edge of the interior face
        expect(y).toBeCloseTo(heightAt(r, x, py) / 1000, 3)
        tops.push(y)
      }
      expect(tops.length).toBeGreaterThan(0)
      if (wm.wallId === 'w1') tops.forEach((y) => expect(y).toBeCloseTo(1.0, 3))
      if (wm.wallId === 'w3') tops.forEach((y) => expect(y).toBeCloseTo(Math.min(2.5, 1.0 + 3.0), 3))
    }
  })

  it('ceiling vertices match the slopes-only height (beams hang below)', () => {
    const r = sloped()
    r.beams = [{ id: 'b1', start: { x: 0, y: 2000 }, end: { x: 4000, y: 2000 }, width: 200, drop: 300 }]
    const { ceiling } = buildRoomMesh(r)
    const count = ceiling.positions.length / 3
    expect(count).toBeGreaterThanOrEqual(17 * 13) // subdivided on the 250 mm grid
    for (let k = 0; k < ceiling.positions.length; k += 3) {
      const x = ceiling.positions[k] * 1000
      const py = -ceiling.positions[k + 2] * 1000
      expect(Math.abs(ceiling.positions[k + 1] - heightAtSlopesOnly(r, x, py) / 1000)).toBeLessThan(0.001)
    }
    const projected = triangles(ceiling.positions, ceiling.indices)
      .map((t) => t.map((p) => [p[0], 0, p[2]] as [number, number, number]) as Tri)
      .reduce((s, t) => s + area(t), 0)
    expect(Math.abs(projected - 12.0)).toBeLessThan(0.001)
  })

  it('a beam does not change any wall-top vertex height', () => {
    const plain = sloped()
    const beamed = sloped()
    beamed.beams = [{ id: 'b1', start: { x: 2000, y: 0 }, end: { x: 2000, y: 3000 }, width: 200, drop: 300 }]
    const ys = (r: Room) =>
      buildRoomMesh(r).walls.map((w) => Array.from(w.positions).filter((_, k) => k % 3 === 1))
    expect(ys(beamed)).toEqual(ys(plain))
  })

  it('beam top never exceeds the slopes-only ceiling at its midpoint', () => {
    const r = sloped()
    r.beams = [{ id: 'b1', start: { x: 0, y: 500 }, end: { x: 4000, y: 500 }, width: 200, drop: 300 }]
    const [box] = buildRoomMesh(r).beams
    const top = box.center[1] + box.size[1] / 2
    expect(top).toBeLessThanOrEqual(heightAtSlopesOnly(r, 2000, 500) / 1000 + 1e-9)
    const flat = rectangleRoom(4000, 3000)
    flat.beams = r.beams
    const [fb] = buildRoomMesh(flat).beams
    expect(fb.center[1] + fb.size[1] / 2).toBeCloseTo(2.5, 6)
    expect(fb.size[1]).toBeCloseTo(0.3, 6)
  })
})
