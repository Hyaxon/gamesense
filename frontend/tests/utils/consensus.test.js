import { describe, expect, it } from 'vitest'

import {
  getConsensusNote,
  getModelsComparedLabel,
  getVenueLabel,
  getWinShares,
} from '../../src/utils/consensus.js'

const A = { id: 'a', name: 'Michigan' }
const B = { id: 'b', name: 'Oklahoma' }

describe('getWinShares', () => {
  it('gives the favored team the confidence when Team A is favored', () => {
    const shares = getWinShares(
      { predictedWinnerTeamId: 'a', confidence: 0.54 },
      A,
      B,
    )

    expect(shares).toMatchObject({
      favored: A,
      favoredPct: 54,
      aPct: 54,
      bPct: 46,
    })
  })

  it('gives Team A the rest when Team B is favored', () => {
    const shares = getWinShares(
      { predictedWinnerTeamId: 'b', confidence: 0.58 },
      A,
      B,
    )

    expect(shares).toMatchObject({
      favored: B,
      favoredPct: 58,
      aPct: 42,
      bPct: 58,
    })
  })

  it('always adds up to 100, even when rounding', () => {
    for (const confidence of [0.5, 0.505, 0.625, 0.6666, 0.999, 1]) {
      for (const winner of ['a', 'b']) {
        const { aPct, bPct } = getWinShares(
          { predictedWinnerTeamId: winner, confidence },
          A,
          B,
        )
        expect(aPct + bPct).toBe(100)
      }
    }
  })
})

describe('getVenueLabel', () => {
  it('says neutral site for a neutral game', () => {
    expect(getVenueLabel({ isNeutralSite: true, homeTeamId: 'a' }, A, B)).toBe(
      'Neutral site',
    )
  })

  it('names the home team otherwise, whichever team it is', () => {
    expect(getVenueLabel({ isNeutralSite: false, homeTeamId: 'a' }, A, B)).toBe(
      'Michigan home',
    )
    expect(getVenueLabel({ isNeutralSite: false, homeTeamId: 'b' }, A, B)).toBe(
      'Oklahoma home',
    )
  })
})

describe('getModelsComparedLabel', () => {
  it('counts the models, with a singular form for one', () => {
    expect(getModelsComparedLabel(8)).toBe('All 8 models compared')
    expect(getModelsComparedLabel(1)).toBe('1 model compared')
  })
})

describe('getConsensusNote', () => {
  it('describes how the consensus was combined', () => {
    expect(getConsensusNote('WEIGHTED_AVERAGE')).toBe(
      'Weighted average of all prediction models.',
    )
    expect(getConsensusNote('AVERAGE')).toBe(
      'Average of all prediction models.',
    )
    expect(getConsensusNote('MAJORITY_VOTE')).toBe(
      'Combined result of all prediction models.',
    )
    expect(getConsensusNote(undefined)).toBe(
      'Combined result of all prediction models.',
    )
  })
})
