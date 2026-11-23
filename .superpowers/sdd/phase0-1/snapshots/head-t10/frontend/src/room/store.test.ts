import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { Project, Room } from '../api/types'
import { rectangleRoom } from './geometry'

const h = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  post: vi.fn(),
  del: vi.fn(),
}))
vi.mock('../api/client', async (orig) => ({ ...(await orig<object>()), api: h }))

import { useRoomStore } from './store'

const sketch0 = rectangleRoom(4000, 3000)
const project = (room: Room): Project => ({
  schema_version: 1, id: 'p1', name: 'P', room, created_at: 'x', updated_at: 'x',
})
const exactOf = (room: Room): Room => ({ ...room, ceiling_height: 2222 }) // marker: differs from sketch

function wireBackend(delays: Record<number, number> = {}) {
  h.get.mockImplementation(async (path: string) => {
    if (path.startsWith('/api/projects/')) return project(sketch0)
    if (path === '/api/settings') return { units: 'cm' }
    throw new Error(path)
  })
  h.put.mockImplementation(async (_p: string, body: { room: Room }) => project(body.room))
  h.post.mockImplementation(async (path: string, body: { room: Room }) => {
    const wait = delays[body.room.ceiling_height] ?? 0
    if (wait) await new Promise((r) => setTimeout(r, wait))
    if (path === '/api/rooms/validate') return { room: body.room, issues: [{ code: 'c', message: 'm', element_id: null }], walls: [] }
    if (path === '/api/rooms/reconcile') return { room: exactOf(body.room), gap_mm: 35, residuals: [] }
    if (path === '/api/rooms/derived') return { keepout: [], keeplow: [] }
    throw new Error(path)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  Object.values(h).forEach((m) => m.mockReset())
  useRoomStore.getState().reset()
})
afterEach(() => vi.useRealTimers())

describe('room store', () => {
  it('sketch is saved, exact is display only', async () => {
    wireBackend()
    await useRoomStore.getState().load('p1')
    const edited = { ...sketch0, ceiling_height: 2600 }
    useRoomStore.getState().setRoom(edited)
    await vi.advanceTimersByTimeAsync(150)
    const s = useRoomStore.getState()
    expect(s.exact?.ceiling_height).toBe(2222)
    expect(s.project?.room.ceiling_height).toBe(2600) // reconcile output not fed back
    expect(s.gapMm).toBe(35)
    expect(s.issues).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(500)
    expect(h.put).toHaveBeenCalledTimes(1)
    expect(h.put.mock.calls[0][1].room.ceiling_height).toBe(2600)
  })

  it('adopts the orientation-normalized sketch from validate', async () => {
    wireBackend()
    await useRoomStore.getState().load('p1')
    const flipped = { ...sketch0, walls: [...sketch0.walls].reverse() }
    const normalized = { ...sketch0, ceiling_height: 2501 }
    h.post.mockImplementationOnce(async () => ({ room: normalized, issues: [], walls: [] }))
    useRoomStore.getState().setRoom(flipped)
    await vi.advanceTimersByTimeAsync(150)
    expect(useRoomStore.getState().project?.room).toEqual(normalized)
  })

  it('a slow older response does not overwrite a newer edit', async () => {
    wireBackend({ 2600: 400 })
    await useRoomStore.getState().load('p1')
    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2600 })
    await vi.advanceTimersByTimeAsync(150) // older compute in flight (slow)
    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2700 })
    await vi.advanceTimersByTimeAsync(2000)
    const s = useRoomStore.getState()
    expect(s.project?.room.ceiling_height).toBe(2700)
    expect(s.exact?.ceiling_height).toBe(2222)
    expect(s.exact).toEqual(exactOf({ ...sketch0, ceiling_height: 2700 }))
  })

  it('409 on save blocks and stops autosaving', async () => {
    wireBackend()
    await useRoomStore.getState().load('p1')
    h.put.mockRejectedValue(new ApiError(409, 'newer file'))
    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2600 })
    await vi.advanceTimersByTimeAsync(700)
    expect(useRoomStore.getState().blockedReason).toBe('newer file')
    useRoomStore.getState().setRoom({ ...sketch0, ceiling_height: 2700 })
    await vi.advanceTimersByTimeAsync(2000)
    expect(h.put).toHaveBeenCalledTimes(1)
  })

  it('never autosaves a project that failed to load', async () => {
    wireBackend()
    h.get.mockImplementation(async (p: string) => {
      if (p === '/api/settings') return { units: 'cm' }
      throw new ApiError(409, 'unreadable')
    })
    await useRoomStore.getState().load('p1')
    expect(useRoomStore.getState().blockedReason).toBe('unreadable')
    useRoomStore.getState().setRoom(sketch0)
    await vi.advanceTimersByTimeAsync(2000)
    expect(h.put).not.toHaveBeenCalled()
    expect(useRoomStore.getState().project).toBeNull()
  })
})
