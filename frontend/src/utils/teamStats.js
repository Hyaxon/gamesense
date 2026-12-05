function isCompletedGame(game) {
  return (
    game.status === 'FINAL' &&
    Number.isInteger(game.season) &&
    game.homeTeamId &&
    game.awayTeamId &&
    Number.isFinite(game.homeScore) &&
    Number.isFinite(game.awayScore)
  )
}

export function getTeams(games) {
  const teamsById = new Map()

  games.forEach((game) => {
    const gameTeams = [game.homeTeam, game.awayTeam]
    gameTeams.forEach((team) => {
      if (team?.id && team.name) {
        teamsById.set(team.id, team)
      }
    })
  })

  return [...teamsById.values()].sort((first, second) =>
    first.name.localeCompare(second.name),
  )
}

export function getTeamHomeStates(games) {
  const statesByTeam = new Map()

  games.forEach((game) => {
    const state = game.venue?.state?.trim()
    if (!state || game.isNeutralSite === true || !game.homeTeamId) {
      return
    }

    const stateCounts = statesByTeam.get(game.homeTeamId) || new Map()
    stateCounts.set(state, (stateCounts.get(state) || 0) + 1)
    statesByTeam.set(game.homeTeamId, stateCounts)
  })

  return new Map(
    [...statesByTeam].map(([teamId, stateCounts]) => [
      teamId,
      [...stateCounts].sort(
        ([firstState, firstCount], [secondState, secondCount]) =>
          secondCount - firstCount || firstState.localeCompare(secondState),
      )[0][0],
    ]),
  )
}

export function getAvailableSeasons(games, awayTeamId, homeTeamId) {
  const seasonsByTeam = new Map()

  games.filter(isCompletedGame).forEach((game) => {
    if (!seasonsByTeam.has(game.awayTeamId)) {
      seasonsByTeam.set(game.awayTeamId, new Set())
    }
    if (!seasonsByTeam.has(game.homeTeamId)) {
      seasonsByTeam.set(game.homeTeamId, new Set())
    }
    seasonsByTeam.get(game.awayTeamId).add(game.season)
    seasonsByTeam.get(game.homeTeamId).add(game.season)
  })

  let seasons = [
    ...new Set([...seasonsByTeam.values()].flatMap((set) => [...set])),
  ]
  if (awayTeamId && homeTeamId) {
    const awaySeasons = seasonsByTeam.get(awayTeamId) || new Set()
    const homeSeasons = seasonsByTeam.get(homeTeamId) || new Set()
    seasons = seasons.filter(
      (season) => awaySeasons.has(season) && homeSeasons.has(season),
    )
  } else if (awayTeamId || homeTeamId) {
    const teamSeasons = seasonsByTeam.get(awayTeamId || homeTeamId) || new Set()
    seasons = seasons.filter((season) => teamSeasons.has(season))
  }

  return seasons.sort((first, second) => second - first)
}

export function calculateSeasonStats(games, season) {
  const statsByTeamId = new Map()
  const completedGames = games
    .filter((game) => isCompletedGame(game) && game.season === season)
    .sort(
      (first, second) =>
        Date.parse(first.scheduledAt) - Date.parse(second.scheduledAt),
    )

  function getStats(teamId) {
    if (!statsByTeamId.has(teamId)) {
      statsByTeamId.set(teamId, {
        games: 0,
        wins: 0,
        losses: 0,
        ties: 0,
        pointsFor: 0,
        pointsAgainst: 0,
        rating: 1500,
      })
    }
    return statsByTeamId.get(teamId)
  }

  completedGames.forEach((game) => {
    const home = getStats(game.homeTeamId)
    const away = getStats(game.awayTeamId)
    const homeWon = game.homeScore > game.awayScore
    const awayWon = game.awayScore > game.homeScore
    const homeResult = homeWon ? 1 : awayWon ? 0 : 0.5
    const gameHomeAdvantage = game.isNeutralSite === true ? 0 : 65
    const homeExpectation =
      1 / (1 + 10 ** ((away.rating - (home.rating + gameHomeAdvantage)) / 400))
    const ratingChange = 20 * (homeResult - homeExpectation)

    home.games += 1
    away.games += 1
    home.pointsFor += game.homeScore
    home.pointsAgainst += game.awayScore
    away.pointsFor += game.awayScore
    away.pointsAgainst += game.homeScore
    if (homeWon) {
      home.wins += 1
      away.losses += 1
    } else if (awayWon) {
      away.wins += 1
      home.losses += 1
    } else {
      home.ties += 1
      away.ties += 1
    }

    home.rating += ratingChange
    away.rating -= ratingChange
  })

  return statsByTeamId
}

export function predictMatchup(statsByTeamId, leftTeamId, rightTeamId, site) {
  const left = statsByTeamId.get(leftTeamId)
  const right = statsByTeamId.get(rightTeamId)
  if (!left || !right || leftTeamId === rightTeamId) {
    return null
  }

  const leftHomeAdvantage = site === 'left' ? 65 : 0
  const rightHomeAdvantage = site === 'right' ? 65 : 0
  const leftWinProbability =
    1 /
    (1 +
      10 **
        ((right.rating + rightHomeAdvantage - left.rating - leftHomeAdvantage) /
          400))

  return {
    leftWinProbability,
    rightWinProbability: 1 - leftWinProbability,
    winnerTeamId: leftWinProbability >= 0.5 ? leftTeamId : rightTeamId,
  }
}
