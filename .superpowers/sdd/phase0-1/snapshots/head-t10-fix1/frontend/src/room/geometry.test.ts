import { describe, expect, it } from 'vitest'
import cases from '../../../shared/fixtures/height_cases.json'
import { heightAt, rectangleRoom, snapPoint, wallLength, wallSegment } from './geometry'
import type { Room } from '../api/types'

describe('rectangleRoom', () => {
  it('matches the backend default', () => {
    const r = rectangleRoom(4000, 3000)
    expect(r.walls.map((w) => [w.id, w.start.x, w.start.y, w.thickness])).toEqual([
      ['w1', 0, 0, 100],
      ['w2', 4000, 0, 100],
      ['w3', 4000, 3000, 100],
      ['w4', 0, 3000, 100],
    ])
    expect(r.ceiling_height).toBe(2500)
    expect(r.doors).toEqual([])
    expect(r.surfaces.wall_color).toBe('#F2F0EB')
  })
})

describe('wall helpers', () => {
  const r = rectangleRoom(4000, 3000)
  it('wallLength / wallSegment wrap around', () => {
    expect(wallLength(r, 'w1')).toBe(4000)
    expect(wallLength(r, 'w4')).toBe(3000)
    expect(wallSegment(r, 'w4')).toEqual([{ x: 0, y: 3000 }, { x: 0, y: 0 }])
  })
  it('throws on unknown wall', () => {
    expect(() => wallLength(r, 'nope')).toThrow()
  })
})

describe('snapPoint', () => {
  const on = { angleSnap: true, gridMm: 10 }
  it('snaps near-horizontal to horizontal', () => {
    expect(snapPoint({ x: 1000, y: 0 }, { x: 2000, y: 30 }, on)).toEqual({ x: 2000, y: 0 })
  })
  it('snaps near-diagonal to 45 degrees', () => {
    const p = snapPoint({ x: 0, y: 0 }, { x: 1000, y: 980 }, on)
    expect(p.x).toBe(p.y)
  })
  it('projects the cursor onto the snapped axis instead of using the hypotenuse', () => {
    expect(snapPoint({ x: 1000, y: 0 }, { x: 2000, y: 400 }, on)).toEqual({ x: 2000, y: 0 })
  })
  it('without angle snap only rounds to the grid', () => {
    expect(snapPoint({ x: 0, y: 0 }, { x: 1003, y: 487 }, { angleSnap: false, gridMm: 10 })).toEqual({ x: 1000, y: 490 })
  })
  it('returns the previous point for a zero-length move', () => {
    expect(snapPoint({ x: 5, y: 5 }, { x: 5, y: 5 }, on)).toEqual({ x: 5, y: 5 })
  })
})

describe('heightAt fixtures', () => {
  for (const c of cases as { name: string; room: unknown; x: number; y: number; expected: number }[]) {
    it(c.name, () => {
      const room = { doors: [], windows: [], slopes: [], beams: [], ...(c.room as object) } as unknown as Room
      expect(Math.abs(heightAt(room, c.x, c.y) - c.expected)).toBeLessThanOrEqual(0.5)
    })
  }
})
