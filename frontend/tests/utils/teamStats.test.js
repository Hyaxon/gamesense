import { describe, expect, it } from 'vitest'

import {
  calculateSeasonStats,
  getAvailableSeasons,
  getTeamHomeStates,
  predictMatchup,
} from '../../src/utils/teamStats.js'

const completedGame = (overrides = {}) => ({
  season: 2025,
  status: 'FINAL',
  scheduledAt: '2025-09-01T00:00:00Z',
  homeTeamId: 'home',
  awayTeamId: 'away',
  homeScore: 24,
  awayScore: 17,
  ...overrides,
})

describe('team season stats', () => {
  it('uses only completed games with valid scores', () => {
    const games = [
      completedGame(),
      completedGame({
        scheduledAt: '2025-09-08T00:00:00Z',
        homeTeamId: 'away',
        awayTeamId: 'home',
        homeScore: 14,
        awayScore: 28,
      }),
      completedGame({ status: 'SCHEDULED', season: 2026 }),
      completedGame({ homeScore: null }),
    ]

    const stats = calculateSeasonStats(games, 2025)

    expect(stats.get('home')).toMatchObject({
      games: 2,
      wins: 2,
      losses: 0,
      pointsFor: 52,
      pointsAgainst: 31,
    })
    expect(stats.get('away')).toMatchObject({
      games: 2,
      wins: 0,
      losses: 2,
    })
    expect(stats.has(undefined)).toBe(false)
  })

  it('offers only seasons with completed stats for both selected teams', () => {
    const games = [
      completedGame({ season: 2024 }),
      completedGame({ season: 2025 }),
      completedGame({ season: 2026, awayTeamId: 'other' }),
    ]

    expect(getAvailableSeasons(games, 'away', 'home')).toEqual([2025, 2024])
  })

  it('infers a team home state from non-neutral home venues', () => {
    const games = [
      completedGame({ venue: { name: 'Stadium', state: 'OK' } }),
      completedGame({
        venue: { name: 'Neutral Stadium', state: 'TX' },
        isNeutralSite: true,
      }),
      completedGame({
        venue: { name: 'Another Stadium', state: 'OK' },
        scheduledAt: '2025-09-08T00:00:00Z',
      }),
    ]

    expect(getTeamHomeStates(games).get('home')).toBe('OK')
    expect(getTeamHomeStates(games).has('away')).toBe(false)
  })

  it('predicts probabilities that respond to team performance and game location', () => {
    const games = [
      completedGame(),
      completedGame({
        scheduledAt: '2025-09-08T00:00:00Z',
        homeTeamId: 'home',
        awayTeamId: 'other',
        homeScore: 35,
        awayScore: 10,
      }),
    ]
    const stats = calculateSeasonStats(games, 2025)

    const neutralPrediction = predictMatchup(stats, 'away', 'home', 'neutral')
    const leftHomePrediction = predictMatchup(stats, 'away', 'home', 'left')
    const rightHomePrediction = predictMatchup(stats, 'away', 'home', 'right')

    expect(rightHomePrediction.winnerTeamId).toBe('home')
    expect(rightHomePrediction.rightWinProbability).toBeGreaterThan(0.5)
    expect(
      neutralPrediction.leftWinProbability +
        neutralPrediction.rightWinProbability,
    ).toBeCloseTo(1)
    expect(leftHomePrediction.leftWinProbability).toBeGreaterThan(
      neutralPrediction.leftWinProbability,
    )
    expect(rightHomePrediction.leftWinProbability).toBeLessThan(
      neutralPrediction.leftWinProbability,
    )
  })
})
