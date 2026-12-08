import { getTeamDisplayName } from './teamSelection'

/** A CustomPredictionRequest for one matchup. It has no `methods`, so the API runs every
 * available model, and no `simulations`, so no simulation settings are sent. */
export function buildCustomPredictionRequest(matchup) {
  return { matchup }
}

/** The { id, name, color } shape the result sections take. Team A and Team B use the same
 * side colors as the team pickers. */
export function toResultTeam(team, side) {
  if (!team) return undefined
  return {
    id: team.id,
    name: getTeamDisplayName(team),
    color: side === 'a' ? 'var(--color-away)' : 'var(--color-home)',
  }
}

/** A simulation outcome as a prediction row: the team more likely to win, with that chance. */
export function simulationToPrediction(simulation, matchup) {
  const homeFavored =
    simulation.homeWinProbability >= simulation.awayWinProbability
  return {
    id: simulation.id,
    method: simulation.method,
    predictedWinnerTeamId: homeFavored
      ? matchup.homeTeamId
      : matchup.awayTeamId,
    confidence: homeFavored
      ? simulation.homeWinProbability
      : simulation.awayWinProbability,
  }
}

/** Maps a PredictionResponse to what the result sections show. Simulations become ordinary
 * prediction rows (no trial details), and failures are kept so the page can name them. */
export function mapPredictionResponse(response) {
  const matchup = response.matchup
  const predictions = [
    ...(response.predictions ?? []),
    ...(response.simulations ?? []).map((simulation) =>
      simulationToPrediction(simulation, matchup),
    ),
  ]
  return {
    matchup,
    aggregate: response.aggregate,
    predictions,
    failures: response.failures ?? [],
  }
}
