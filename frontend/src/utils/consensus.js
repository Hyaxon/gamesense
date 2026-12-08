// Returns both teams' win percentages. They always add up to 100: the favored team's
// confidence is rounded and the other team gets the rest.
export function getWinShares(aggregate, teamA, teamB) {
  const favoredPct = Math.round(aggregate.confidence * 100)
  const aFavored = aggregate.predictedWinnerTeamId === teamA.id
  return {
    favored: aFavored ? teamA : teamB,
    favoredPct,
    aPct: aFavored ? favoredPct : 100 - favoredPct,
    bPct: aFavored ? 100 - favoredPct : favoredPct,
  }
}

// Returns where the game is played: a neutral site, or the home team's field.
export function getVenueLabel(matchup, teamA, teamB) {
  if (matchup.isNeutralSite) return 'Neutral site'
  const home = matchup.homeTeamId === teamA.id ? teamA : teamB
  return `${home.name} home`
}

// Returns the badge text for how many models were compared.
export function getModelsComparedLabel(count) {
  return count === 1 ? '1 model compared' : `All ${count} models compared`
}

// Returns the note under the consensus, based on how the consensus was combined.
export function getConsensusNote(strategy) {
  if (strategy === 'WEIGHTED_AVERAGE')
    return 'Weighted average of all prediction models.'
  if (strategy === 'AVERAGE') return 'Average of all prediction models.'
  return 'Combined result of all prediction models.'
}
