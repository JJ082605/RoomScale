import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from './client'

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('api client', () => {
  it('throws ApiError with status and detail on 404', async () => {
    mockFetch(404, { detail: 'nope' })
    const err = await api.get('/api/missing').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 404, detail: 'nope' })
  })

  it('parses JSON on 200', async () => {
    mockFetch(200, { ok: true })
    await expect(api.get<{ ok: boolean }>('/api/health')).resolves.toEqual({
      ok: true,
    })
  })
})
