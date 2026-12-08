import { describe, expect, it } from 'vitest'

import { MOCK_TEAMS } from '../../src/mock/teamsMock.js'
import {
  VENUE_HOME,
  VENUE_NEUTRAL,
  buildMatchupRequest,
  getSeasonOptions,
  getVenueLabel,
  getVenueOptions,
} from '../../src/utils/matchupRequest.js'

const [away, home] = MOCK_TEAMS

describe('matchupRequest', () => {
  it('lists the current season first, newest to oldest', () => {
    expect(getSeasonOptions(2026, 3)).toEqual([2026, 2025, 2024])
  })

  it('labels the venue, naming the home team once picked', () => {
    expect(getVenueLabel(VENUE_NEUTRAL, home)).toBe('Neutral site')
    expect(getVenueLabel(VENUE_HOME, home)).toBe('Michigan home')
    expect(getVenueLabel(VENUE_HOME, null)).toBe('Home field')
    expect(getVenueOptions(home).map((o) => o.value)).toEqual([
      VENUE_HOME,
      VENUE_NEUTRAL,
    ])
  })

  it('builds the shared matchup shape for a valid form', () => {
    expect(
      buildMatchupRequest({
        awayTeamId: away.id,
        homeTeamId: home.id,
        season: 2025,
        venue: VENUE_NEUTRAL,
      }),
    ).toEqual({
      homeTeamId: home.id,
      awayTeamId: away.id,
      season: 2025,
      isNeutralSite: true,
    })
    expect(
      buildMatchupRequest({
        awayTeamId: away.id,
        homeTeamId: home.id,
        season: 2025,
        venue: VENUE_HOME,
      }).isNeutralSite,
    ).toBe(false)
  })

  it('returns null for a missing team, the same team twice, or a bad season', () => {
    const base = {
      awayTeamId: away.id,
      homeTeamId: home.id,
      season: 2025,
      venue: VENUE_HOME,
    }
    expect(buildMatchupRequest({ ...base, awayTeamId: '' })).toBeNull()
    expect(buildMatchupRequest({ ...base, homeTeamId: '' })).toBeNull()
    expect(buildMatchupRequest({ ...base, homeTeamId: away.id })).toBeNull()
    expect(buildMatchupRequest({ ...base, season: NaN })).toBeNull()
  })
})
