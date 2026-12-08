import { getTeamDisplayName, isSameTeam } from './teamSelection'

export const VENUE_HOME = 'home'
export const VENUE_NEUTRAL = 'neutral'

/** Season choices, newest first: the current season and the ones before it. */
export function getSeasonOptions(currentSeason, count = 6) {
  return Array.from({ length: count }, (_, i) => currentSeason - i)
}

export function getVenueLabel(venue, homeTeam) {
  if (venue === VENUE_NEUTRAL) return 'Neutral site'
  return homeTeam ? `${getTeamDisplayName(homeTeam)} home` : 'Home field'
}

/** Venue choices for the toggle. The home option is named after the home team once picked. */
export function getVenueOptions(homeTeam) {
  return [
    { value: VENUE_HOME, label: getVenueLabel(VENUE_HOME, homeTeam) },
    { value: VENUE_NEUTRAL, label: getVenueLabel(VENUE_NEUTRAL, homeTeam) },
  ]
}

/** Builds the `matchup` part of the shared CustomPredictionRequest, or null if the inputs are not valid yet. */
export function buildMatchupRequest({ awayTeamId, homeTeamId, season, venue }) {
  if (
    !awayTeamId ||
    !homeTeamId ||
    isSameTeam(awayTeamId, homeTeamId) ||
    !Number.isInteger(season)
  ) {
    return null
  }
  return {
    homeTeamId,
    awayTeamId,
    season,
    isNeutralSite: venue === VENUE_NEUTRAL,
  }
}
