import { describe, expect, it } from 'vitest'

import { MOCK_TEAMS } from '../../src/mock/teamsMock.js'
import {
  VENUE_NEUTRAL,
  VENUE_TEAM_A_HOME,
  VENUE_TEAM_B_HOME,
  buildMatchupRequest,
  getSeasonOptions,
  getVenueLabel,
  getVenueOptions,
} from '../../src/utils/matchupRequest.js'

const [teamA, teamB] = MOCK_TEAMS
const base = {
  teamAId: teamA.id,
  teamBId: teamB.id,
  season: 2025,
  venue: VENUE_NEUTRAL,
}

describe('matchupRequest', () => {
  it('lists the current season first, newest to oldest', () => {
    expect(getSeasonOptions(2026, 3)).toEqual([2026, 2025, 2024])
  })

  it('offers neutral site and each team home, in the design order', () => {
    expect(getVenueOptions(teamA, teamB)).toEqual([
      { value: VENUE_NEUTRAL, label: 'Neutral site' },
      { value: VENUE_TEAM_A_HOME, label: 'Oklahoma home' },
      { value: VENUE_TEAM_B_HOME, label: 'Michigan home' },
    ])
  })

  it('falls back to generic labels before teams are picked', () => {
    expect(getVenueOptions(null, null).map((o) => o.label)).toEqual([
      'Neutral site',
      'Team A home',
      'Team B home',
    ])
    expect(getVenueLabel(VENUE_TEAM_B_HOME, teamA, null)).toBe('Team B home')
  })

  it('makes Team B home at a neutral site', () => {
    expect(buildMatchupRequest(base)).toEqual({
      homeTeamId: teamB.id,
      awayTeamId: teamA.id,
      season: 2025,
      isNeutralSite: true,
    })
  })

  it('makes Team A home when Team A hosts', () => {
    expect(buildMatchupRequest({ ...base, venue: VENUE_TEAM_A_HOME })).toEqual({
      homeTeamId: teamA.id,
      awayTeamId: teamB.id,
      season: 2025,
      isNeutralSite: false,
    })
  })

  it('makes Team B home when Team B hosts', () => {
    expect(buildMatchupRequest({ ...base, venue: VENUE_TEAM_B_HOME })).toEqual({
      homeTeamId: teamB.id,
      awayTeamId: teamA.id,
      season: 2025,
      isNeutralSite: false,
    })
  })

  it('returns null for a missing team, the same team twice, or a bad season', () => {
    expect(buildMatchupRequest({ ...base, teamAId: '' })).toBeNull()
    expect(buildMatchupRequest({ ...base, teamBId: '' })).toBeNull()
    expect(buildMatchupRequest({ ...base, teamBId: teamA.id })).toBeNull()
    expect(buildMatchupRequest({ ...base, season: NaN })).toBeNull()
  })
})
