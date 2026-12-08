import { afterEach, expect, it, vi } from 'vitest'
import { getTeams } from '../../src/services/teamsApi'

afterEach(() => vi.unstubAllGlobals())

it('requests every team and forwards cancellation', async () => {
  const teams = [{ id: 't1', name: 'Oklahoma Sooners', conference: 'SEC' }]
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => teams })
  vi.stubGlobal('fetch', fetchMock)
  const signal = new AbortController().signal
  await expect(getTeams({ signal })).resolves.toBe(teams)
  expect(fetchMock).toHaveBeenCalledWith('/api/teams', { signal })
})

it('propagates HTTP errors', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }))
  await expect(getTeams()).rejects.toThrow('503')
})
