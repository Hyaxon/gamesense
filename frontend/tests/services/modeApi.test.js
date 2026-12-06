import { afterEach, expect, it, vi } from 'vitest'
import { getMode } from '../../src/services/modeApi'

afterEach(() => vi.unstubAllGlobals())

it('reads the demo flag from the backend', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ demo: true }) })
  vi.stubGlobal('fetch', fetchMock)
  await expect(getMode()).resolves.toEqual({ demo: true })
  expect(fetchMock).toHaveBeenCalledWith('/api/mode', { signal: undefined })
})

it('throws on an HTTP error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
  await expect(getMode()).rejects.toThrow('500')
})
