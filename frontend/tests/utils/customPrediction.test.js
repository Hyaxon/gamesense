import { describe, expect, it } from 'vitest'
import { MOCK_TEAMS } from '../../src/mock/teamsMock.js'
import {
  buildCustomPredictionRequest,
  mapPredictionResponse,
  toResultTeam,
} from '../../src/utils/customPrediction'
import {
  VENUE_NEUTRAL,
  VENUE_TEAM_A_HOME,
  VENUE_TEAM_B_HOME,
  buildMatchupRequest,
} from '../../src/utils/matchupRequest'
import { teamAWinProbability } from '../../src/utils/predictionMethods'

const [teamA, teamB] = MOCK_TEAMS

const requestFor = (venue, season = 2026) =>
  buildCustomPredictionRequest(
    buildMatchupRequest({
      teamAId: teamA.id,
      teamBId: teamB.id,
      season,
      venue,
    }),
  )

describe('buildCustomPredictionRequest', () => {
  it('sends only the matchup: no methods, so every model runs, and no simulations', () => {
    const request = requestFor(VENUE_NEUTRAL)
    expect(Object.keys(request)).toEqual(['matchup'])
  })

  it('reflects the season and each venue in the matchup', () => {
    expect(requestFor(VENUE_NEUTRAL, 2025).matchup).toEqual({
      homeTeamId: teamB.id,
      awayTeamId: teamA.id,
      season: 2025,
      isNeutralSite: true,
    })
    expect(requestFor(VENUE_TEAM_A_HOME).matchup).toEqual({
      homeTeamId: teamA.id,
      awayTeamId: teamB.id,
      season: 2026,
      isNeutralSite: false,
    })
    expect(requestFor(VENUE_TEAM_B_HOME).matchup).toEqual({
      homeTeamId: teamB.id,
      awayTeamId: teamA.id,
      season: 2026,
      isNeutralSite: false,
    })
  })
})

describe('toResultTeam', () => {
  it('uses the short name and the side color', () => {
    expect(toResultTeam(teamA, 'a')).toEqual({
      id: teamA.id,
      name: 'Oklahoma',
      color: 'var(--color-away)',
    })
    expect(toResultTeam(teamB, 'b').color).toBe('var(--color-home)')
    expect(toResultTeam(null, 'a')).toBeUndefined()
  })
})

describe('mapPredictionResponse', () => {
  // Team A plays at Team B (Team B is home), and Team B is favored.
  const matchup = {
    homeTeamId: teamB.id,
    awayTeamId: teamA.id,
    season: 2026,
    isNeutralSite: false,
  }
  const response = {
    matchup,
    predictions: [
      {
        id: 'p1',
        method: 'ELO',
        predictedWinnerTeamId: teamB.id,
        confidence: 0.7,
        generatedAt: '2026-12-08T12:00:00Z',
      },
    ],
    simulations: [
      {
        id: 's1',
        method: 'MONTE_CARLO',
        trials: 10000,
        homeWinProbability: 0.35,
        awayWinProbability: 0.65,
        simulatedAt: '2026-12-08T12:00:00Z',
      },
    ],
    aggregate: {
      id: 'agg',
      aggregationStrategy: 'WEIGHTED_AVERAGE',
      contributingResultIds: ['p1'],
      predictedWinnerTeamId: teamB.id,
      confidence: 0.6,
      generatedAt: '2026-12-08T12:00:00Z',
    },
    failures: [
      { method: 'GLICKO2', code: 'PREDICTION_FAILED', message: 'Timed out.' },
    ],
  }

  it('keeps the matchup, aggregate and failures', () => {
    const result = mapPredictionResponse(response)
    expect(result.matchup).toBe(matchup)
    expect(result.aggregate).toBe(response.aggregate)
    expect(result.failures).toEqual(response.failures)
  })

  it('adds simulations as ordinary rows without trial details', () => {
    const { predictions } = mapPredictionResponse(response)
    expect(predictions.map((p) => p.method)).toEqual(['ELO', 'MONTE_CARLO'])
    expect(predictions[1]).toEqual({
      id: 's1',
      method: 'MONTE_CARLO',
      predictedWinnerTeamId: teamA.id,
      confidence: 0.65,
    })
  })

  it("gives Team A's win probability when Team B is favored", () => {
    const { predictions, aggregate } = mapPredictionResponse(response)
    const pct = (p) => Math.round(teamAWinProbability(p, teamA.id) * 100)
    expect(pct(aggregate)).toBe(40)
    expect(pct(predictions[0])).toBe(30)
    expect(pct(predictions[1])).toBe(65)
  })

  it('treats missing optional fields as empty', () => {
    const result = mapPredictionResponse({ matchup, predictions: [] })
    expect(result.predictions).toEqual([])
    expect(result.failures).toEqual([])
    expect(result.aggregate).toBeUndefined()
  })
})
