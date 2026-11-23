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
const withH = (n: number): Room => ({ ...sketch0, ceiling_height: n })
const project = (room: Room): Project => ({
  schema_version: 1, id: 'p1', name: 'P', room, created_at: 'x', updated_at: 'x',
})
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Mocks derive everything from their input, so a stale response is detectable. delay(path, room) => ms. */
function wireBackend(delay: (path: string, room: Room) => number = () => 0) {
  h.get.mockImplementation(async (path: string) => {
    if (path.startsWith('/api/projects/')) return project(sketch0)
    if (path === '/api/settings') return { units: 'cm' }
    throw new Error(path)
  })
  h.put.mockImplementation(async (_p: string, body: { room: Room }) => project(body.room))
  h.post.mockImplementation(async (path: string, body: { room: Room }) => {
    const wait = delay(path, body.room)
    if (wait) await sleep(wait)
    const ch = body.room.ceiling_height
    if (path === '/api/rooms/validate')
      return { room: body.room, issues: [{ code: 'h', message: `h${ch}`, element_id: null }], walls: [] }
    if (path === '/api/rooms/reconcile')
      return { room: withH(ch + 1), gap_mm: ch, residuals: [] }
    if (path === '/api/rooms/derived') return { keepout: [], keeplow: [] }
    throw new Error(path)
  })
}

const st = () => useRoomStore.getState()
const callsTo = (path: string) => h.post.mock.calls.filter((c) => c[0] === path)

beforeEach(() => {
  vi.useFakeTimers()
  Object.values(h).forEach((m) => m.mockReset())
})
afterEach(() => {
  st().reset() // may flush a pending save: do it while the mocks still exist
  vi.useRealTimers()
})

describe('room store', () => {
  it('sketch is saved, exact is display only', async () => {
    wireBackend()
    await st().load('p1')
    st().setRoom(withH(2600))
    await vi.advanceTimersByTimeAsync(150)
    expect(st().exact?.ceiling_height).toBe(2601)
    expect(st().project?.room.ceiling_height).toBe(2600) // reconcile output not fed back
    expect(st().gapMm).toBe(2600)
    expect(st().issues[0].message).toBe('h2601')
    await vi.advanceTimersByTimeAsync(500)
    expect(h.put).toHaveBeenCalledTimes(1)
    expect(h.put.mock.calls[0][1].room.ceiling_height).toBe(2600)
  })

  it('load() alone does not PUT', async () => {
    wireBackend()
    await st().load('p1')
    await vi.advanceTimersByTimeAsync(3000)
    expect(h.put).not.toHaveBeenCalled()
    expect(st().exact).not.toBeNull()
  })

  it('coalesces rapid edits into one compute chain', async () => {
    wireBackend()
    await st().load('p1')
    await vi.advanceTimersByTimeAsync(150)
    h.post.mockClear()
    st().setRoom(withH(2600))
    st().setRoom(withH(2610))
    st().setRoom(withH(2620))
    await vi.advanceTimersByTimeAsync(150)
    expect(h.post).toHaveBeenCalledTimes(4) // validate, reconcile, validate, derived
    expect(st().gapMm).toBe(2620)
  })

  it('adopts the orientation-normalized sketch, reconciles it, clears selection, saves it', async () => {
    wireBackend()
    await st().load('p1')
    await vi.advanceTimersByTimeAsync(150)
    h.put.mockClear()
    h.post.mockClear()
    const flipped = { ...sketch0, walls: [...sketch0.walls].reverse() }
    const normalized = withH(2501)
    st().select({ kind: 'wall', id: 'w1' })
    h.post.mockImplementationOnce(async () => ({ room: normalized, issues: [], walls: [] }))
    st().setRoom(flipped)
    await vi.advanceTimersByTimeAsync(150)
    expect(st().project?.room).toEqual(normalized)
    expect(st().selected).toBeNull()
    expect(callsTo('/api/rooms/reconcile')[0][1].room).toEqual(normalized)
    await vi.advanceTimersByTimeAsync(500)
    expect(h.put.mock.calls.at(-1)?.[1].room).toEqual(normalized)
  })

  for (const slowPath of ['/api/rooms/validate', '/api/rooms/reconcile']) {
    it(`a slow older ${slowPath} response does not overwrite a newer edit`, async () => {
      wireBackend((path, room) => (path === slowPath && room.ceiling_height % 100 === 0 && room.ceiling_height === 2600 ? 400 : 0))
      await st().load('p1')
      await vi.advanceTimersByTimeAsync(150)
      st().setRoom(withH(2600))
      await vi.advanceTimersByTimeAsync(150) // older compute now in flight and slow
      st().setRoom(withH(2700))
      await vi.advanceTimersByTimeAsync(2000)
      expect(st().project?.room.ceiling_height).toBe(2700)
      expect(st().exact?.ceiling_height).toBe(2701)
      expect(st().gapMm).toBe(2700)
      expect(st().issues[0].message).toBe('h2701')
    })
  }

  it('409 on save blocks and stops autosaving', async () => {
    wireBackend()
    await st().load('p1')
    h.put.mockRejectedValue(new ApiError(409, 'newer file'))
    st().setRoom(withH(2600))
    await vi.advanceTimersByTimeAsync(700)
    expect(st().blockedReason).toBe('newer file')
    st().setRoom(withH(2700))
    await vi.advanceTimersByTimeAsync(2000)
    expect(h.put).toHaveBeenCalledTimes(1)
  })

  it('never autosaves a project that failed to load', async () => {
    wireBackend()
    h.get.mockImplementation(async (p: string) => {
      if (p === '/api/settings') return { units: 'cm' }
      throw new ApiError(409, 'unreadable')
    })
    await st().load('p1')
    expect(st().blockedReason).toBe('unreadable')
    st().setRoom(sketch0)
    await vi.advanceTimersByTimeAsync(2000)
    expect(h.put).not.toHaveBeenCalled()
    expect(st().project).toBeNull()
  })

  it('a non-409 save failure sets saveError and clears on the next success', async () => {
    wireBackend()
    await st().load('p1')
    h.put.mockRejectedValueOnce(new ApiError(500, 'disk full'))
    st().setRoom(withH(2600))
    await vi.advanceTimersByTimeAsync(700)
    expect(st().saveError).toBe('disk full')
    expect(st().blockedReason).toBeNull()
    st().setRoom(withH(2700))
    await vi.advanceTimersByTimeAsync(700)
    expect(st().saveError).toBeNull()
  })

  it('a failed compute sets computeError, keeps previous results, and clears on success', async () => {
    wireBackend()
    await st().load('p1')
    await vi.advanceTimersByTimeAsync(150)
    const before = st().exact
    expect(before).not.toBeNull()
    const ok = h.post.getMockImplementation()!
    h.post.mockImplementation(async (path: string) => {
      if (path === '/api/rooms/reconcile') throw new Error('network down')
      return ok(path, { room: sketch0 })
    })
    st().setRoom(withH(2600))
    await vi.advanceTimersByTimeAsync(150)
    expect(st().computeError).toBe('network down')
    expect(st().exact).toBe(before)
    h.post.mockImplementation(ok)
    st().setRoom(withH(2700))
    await vi.advanceTimersByTimeAsync(150)
    expect(st().computeError).toBeNull()
    expect(st().exact?.ceiling_height).toBe(2701)
  })

  it('serializes saves: an edit during an in-flight PUT is saved after it', async () => {
    wireBackend()
    await st().load('p1')
    let release!: () => void
    h.put.mockImplementationOnce(
      (_p: string, body: { room: Room }) => new Promise((r) => { release = () => r(project(body.room)) }),
    )
    st().setRoom(withH(2600))
    await vi.advanceTimersByTimeAsync(500) // PUT 1 in flight
    st().setRoom(withH(2700))
    void st().save() // while PUT 1 is in flight
    await vi.advanceTimersByTimeAsync(100)
    expect(h.put).toHaveBeenCalledTimes(1)
    release()
    await vi.advanceTimersByTimeAsync(10)
    expect(h.put).toHaveBeenCalledTimes(2)
    expect(h.put.mock.calls[1][1].room.ceiling_height).toBe(2700)
  })

  it('load(otherId) flushes an edit made less than 500 ms earlier', async () => {
    wireBackend()
    await st().load('p1')
    st().setRoom(withH(2600))
    await vi.advanceTimersByTimeAsync(200)
    expect(h.put).not.toHaveBeenCalled()
    await st().load('p2')
    expect(h.put).toHaveBeenCalledTimes(1)
    expect(h.put.mock.calls[0][0]).toBe('/api/projects/p1')
    expect(h.put.mock.calls[0][1].room.ceiling_height).toBe(2600)
  })

  it('flush() saves a pending edit now', async () => {
    wireBackend()
    await st().load('p1')
    st().setRoom(withH(2600))
    await st().flush()
    expect(h.put).toHaveBeenCalledTimes(1)
  })

  it('pagehide with a pending edit sends a keepalive PUT, and only once', async () => {
    wireBackend()
    await st().load('p1')
    const f = vi.fn().mockResolvedValue(new Response('{}'))
    vi.stubGlobal('fetch', f)
    try {
      st().setRoom(withH(2700))
      window.dispatchEvent(new Event('pagehide'))
      expect(f).toHaveBeenCalledTimes(1)
      const [url, init] = f.mock.calls[0]
      expect(url).toBe('/api/projects/p1')
      expect(init.method).toBe('PUT')
      expect(init.keepalive).toBe(true)
      expect(JSON.parse(init.body).room.ceiling_height).toBe(2700)
      window.dispatchEvent(new Event('pagehide'))
      expect(f).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('pagehide with nothing pending sends nothing', async () => {
    wireBackend()
    await st().load('p1')
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    try {
      window.dispatchEvent(new Event('pagehide'))
      expect(f).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
