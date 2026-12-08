import { describe, expect, it } from 'vitest'
import {
  mapModelAccuracy,
  mapTiersByMethod,
} from '../../src/utils/modelAccuracy'
import { PERFORMANCE } from '../fixtures/games'

describe('mapModelAccuracy', () => {
  it('maps each model tier to its badge', () => {
    const accuracy = mapModelAccuracy(PERFORMANCE)
    expect(accuracy['elo-v1'].badge).toEqual({
      label: 'High',
      className: 'tier-high',
    })
    expect(accuracy['coin-flip-v1'].badge.label).toBe('Low')
  })

  it('explains the measurement and the thresholds', () => {
    expect(mapModelAccuracy(PERFORMANCE)['elo-v1'].explanation).toBe(
      'Picked the winner in 67% of 1395 completed 2026 games, using only results from before each game. High: 65% or more. Medium: 58% to 65%. Low: below 58%.',
    )
  })

  it('gives no badge to models with too few games', () => {
    const accuracy = mapModelAccuracy(PERFORMANCE)['new-model']
    expect(accuracy.badge).toBeUndefined()
    expect(accuracy.explanation).toContain(
      'No accuracy label until it has 50 games.',
    )
  })

  it('has no entries without a report', () => {
    expect(mapModelAccuracy(undefined)).toEqual({})
    expect(mapModelAccuracy({ ...PERFORMANCE, models: [] })).toEqual({})
  })
})

describe('mapTiersByMethod', () => {
  it('maps each tiered model to its method and skips untiered ones', () => {
    expect(
      mapTiersByMethod({
        models: [
          { modelId: 'elo-v1', method: 'ELO', tier: 'HIGH' },
          { modelId: 'glicko2', method: 'GLICKO2', tier: null },
          { modelId: 'coin-flip-v1', method: 'RANDOM', tier: 'LOW' },
        ],
      }),
    ).toEqual({ ELO: 'HIGH', RANDOM: 'LOW' })
    expect(mapTiersByMethod(undefined)).toEqual({})
  })
})
