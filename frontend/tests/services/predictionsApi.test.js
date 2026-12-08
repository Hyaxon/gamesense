import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getPredictionErrorMessage,
  postCustomPrediction,
} from '../../src/services/predictionsApi'

afterEach(() => vi.unstubAllGlobals())

const request = {
  matchup: {
    homeTeamId: 'home',
    awayTeamId: 'away',
    season: 2026,
    isNeutralSite: true,
  },
}

describe('postCustomPrediction', () => {
  it('posts one CustomPredictionRequest and returns the response', async () => {
    const response = { matchup: request.matchup, predictions: [] }
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => response })
    vi.stubGlobal('fetch', fetchMock)

    await expect(postCustomPrediction(request)).resolves.toBe(response)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/predictions/custom')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(init.body)).toEqual(request)
  })

  it('shows the API error when the request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({
          code: 'INTERNAL_ERROR',
          message: 'No prediction models are available.',
        }),
      }),
    )
    await expect(postCustomPrediction(request)).rejects.toThrow(
      'No prediction models are available.',
    )
  })

  it('falls back to the status when the error has no body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        json: async () => {
          throw new SyntaxError('not JSON')
        },
      }),
    )
    await expect(postCustomPrediction(request)).rejects.toThrow('(502)')
  })

  it('explains when the backend cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
    )
    await expect(postCustomPrediction(request)).rejects.toThrow(
      'Could not reach the prediction service',
    )
  })
})

describe('getPredictionErrorMessage', () => {
  it('explains missing prediction data', () => {
    expect(
      getPredictionErrorMessage(404, {
        code: 'NOT_FOUND',
        message: 'Prediction data is unavailable.',
      }),
    ).toMatch(/not available for this matchup and season/)
  })

  it('names the problem with an invalid matchup', () => {
    expect(
      getPredictionErrorMessage(400, {
        code: 'VALIDATION_ERROR',
        message: 'Invalid prediction request.',
        details: [{ path: '/matchup', message: 'Teams must differ.' }],
      }),
    ).toBe('This matchup is not valid: Teams must differ.')
  })
})
