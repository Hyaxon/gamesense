import { afterEach, expect, it, vi } from 'vitest'
import { getModelPerformance } from '../../src/services/modelsApi'

afterEach(() => vi.unstubAllGlobals())

it('requests the season report and forwards cancellation', async () => {
  const report = { season: 2026, models: [] }
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => report })
  vi.stubGlobal('fetch', fetchMock)
  const signal = new AbortController().signal
  await expect(getModelPerformance({ season: 2026, signal })).resolves.toBe(
    report,
  )
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/models/performance?season=2026',
    { signal },
  )
})

it('propagates HTTP errors', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
  await expect(getModelPerformance({ season: 2026 })).rejects.toThrow('500')
})
