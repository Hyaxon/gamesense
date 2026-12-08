import { getTeamDisplayName, isSameTeam } from './teamSelection'

export const VENUE_NEUTRAL = 'neutral'
export const VENUE_TEAM_A_HOME = 'team-a-home'
export const VENUE_TEAM_B_HOME = 'team-b-home'

/** Season choices, newest first: the current season and the ones before it. */
export function getSeasonOptions(currentSeason, count = 6) {
  return Array.from({ length: count }, (_, i) => currentSeason - i)
}

/** "Neutral site", or "{team} home" with a "Team A home" / "Team B home" fallback before a team is picked. */
export function getVenueLabel(venue, teamA, teamB) {
  if (venue === VENUE_TEAM_A_HOME) {
    return teamA ? `${getTeamDisplayName(teamA)} home` : 'Team A home'
  }
  if (venue === VENUE_TEAM_B_HOME) {
    return teamB ? `${getTeamDisplayName(teamB)} home` : 'Team B home'
  }
  return 'Neutral site'
}

/** Venue choices for the toggle, in the design's order. */
export function getVenueOptions(teamA, teamB) {
  return [VENUE_NEUTRAL, VENUE_TEAM_A_HOME, VENUE_TEAM_B_HOME].map((value) => ({
    value,
    label: getVenueLabel(value, teamA, teamB),
  }))
}

/** Builds the `matchup` part of the shared CustomPredictionRequest (matchup.schema.json),
 * or null if the inputs are not valid yet. The venue decides which team is home; at a
 * neutral site Team B is listed as home, as the schema still needs both ids. */
export function buildMatchupRequest({ teamAId, teamBId, season, venue }) {
  if (
    !teamAId ||
    !teamBId ||
    isSameTeam(teamAId, teamBId) ||
    !Number.isInteger(season)
  ) {
    return null
  }
  const teamAIsHome = venue === VENUE_TEAM_A_HOME
  return {
    homeTeamId: teamAIsHome ? teamAId : teamBId,
    awayTeamId: teamAIsHome ? teamBId : teamAId,
    season,
    isNeutralSite: venue === VENUE_NEUTRAL,
  }
}
