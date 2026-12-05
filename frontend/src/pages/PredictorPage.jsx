import { useEffect, useMemo, useState } from 'react'
import {
  calculateSeasonStats,
  getAvailableSeasons,
  getTeamHomeStates,
  getTeams,
  predictMatchup,
} from '../utils/teamStats'
import './PredictorPage.css'

function formatPercentage(value) {
  return `${Math.round(value * 100)}%`
}

function formatAverage(total, count) {
  return (total / count).toFixed(1)
}

function TeamStats({ team, stats }) {
  if (!stats) {
    return (
      <p className="team-stats-unavailable">
        No completed-game stats for {team.shortName || team.name} in this
        season.
      </p>
    )
  }

  return (
    <div className="team-stats">
      <h3>{team.shortName || team.name}</h3>
      <p>
        {stats.wins}-{stats.losses}
        {stats.ties > 0 ? `-${stats.ties}` : ''} record ·{' '}
        {formatPercentage(stats.wins / stats.games)} wins
      </p>
      <p>
        {formatAverage(stats.pointsFor, stats.games)} points for ·{' '}
        {formatAverage(stats.pointsAgainst, stats.games)} against per game
      </p>
      <p>{stats.games} completed games</p>
    </div>
  )
}

export default function PredictorPage() {
  const [games, setGames] = useState([])
  const [teams, setTeams] = useState([])
  const [loadingTeams, setLoadingTeams] = useState(true)
  const [teamsError, setTeamsError] = useState('')
  const [awayTeamId, setAwayTeamId] = useState('')
  const [homeTeamId, setHomeTeamId] = useState('')
  const [selectedSeason, setSelectedSeason] = useState('')
  const [site, setSite] = useState('neutral')
  const [generatedPrediction, setGeneratedPrediction] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function loadTeams() {
      try {
        const response = await fetch('/games')
        if (!response.ok) {
          throw new Error(`Could not load teams (HTTP ${response.status}).`)
        }

        const games = await response.json()
        if (!Array.isArray(games)) {
          throw new Error('The games API returned an invalid response.')
        }

        const availableTeams = getTeams(games)
        if (availableTeams.length === 0) {
          throw new Error('No teams were found in the games dataset.')
        }

        if (!cancelled) {
          setGames(games)
          setTeams(availableTeams)
          setTeamsError('')
        }
      } catch (error) {
        if (!cancelled) {
          setTeamsError(
            error instanceof Error ? error.message : 'Could not load teams.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoadingTeams(false)
        }
      }
    }

    loadTeams()
    return () => {
      cancelled = true
    }
  }, [])

  const awayTeam = teams.find((team) => team.id === awayTeamId)
  const homeTeam = teams.find((team) => team.id === homeTeamId)
  const homeStates = useMemo(() => getTeamHomeStates(games), [games])
  const availableSeasons = useMemo(
    () => getAvailableSeasons(games, awayTeamId, homeTeamId),
    [games, awayTeamId, homeTeamId],
  )
  const season =
    availableSeasons.find(
      (availableSeason) => availableSeason === selectedSeason,
    ) ?? availableSeasons[0]
  const seasonStats = useMemo(
    () => (season ? calculateSeasonStats(games, season) : new Map()),
    [games, season],
  )
  const awayStats = seasonStats.get(awayTeamId)
  const homeStats = seasonStats.get(homeTeamId)
  const prediction =
    awayStats && homeStats
      ? predictMatchup(seasonStats, awayTeamId, homeTeamId, site)
      : null
  const siteOptions = [
    { value: 'neutral', label: 'Neutral site' },
    {
      value: 'left',
      label: awayTeam
        ? `${homeStates.get(awayTeamId) || awayTeam.shortName || awayTeam.name} home`
        : 'Left team home',
    },
    {
      value: 'right',
      label: homeTeam
        ? `${homeStates.get(homeTeamId) || homeTeam.shortName || homeTeam.name} home`
        : 'Right team home',
    },
  ]
  const matchupDescription =
    awayTeam && homeTeam
      ? `${awayTeam.shortName || awayTeam.name} vs ${homeTeam.shortName || homeTeam.name}`
      : 'Select an away and home team to build your matchup.'

  function updateMatchup(update) {
    update()
  }

  function generatePrediction() {
    if (!prediction || !season || !awayTeam || !homeTeam) {
      return
    }

    setGeneratedPrediction({
      ...prediction,
      awayTeamId,
      homeTeamId,
      awayTeam,
      homeTeam,
      predictedWinner:
        prediction.winnerTeamId === awayTeamId ? awayTeam : homeTeam,
      matchupDescription: `${awayTeam.shortName || awayTeam.name} vs ${homeTeam.shortName || homeTeam.name}`,
      season,
      site,
      siteLabel:
        siteOptions.find((option) => option.value === site)?.label ||
        'Neutral site',
      awayStats,
      homeStats,
    })
  }

  return (
    <div className="predictor-page">
      <header className="predictor-page-header">
        <h1>Custom Predictor</h1>
        <p className="predictor-intro">
          Build a matchup from teams and their completed-season stats.
        </p>
      </header>

      <div className="predictor-grid">
        <section
          className="predictor-region matchup-region"
          aria-labelledby="matchup-title"
        >
          <div className="predictor-section-heading">
            <div>
              <h2 id="matchup-title">1. Build your matchup</h2>
              <p className="region-description">
                Choose two teams, a season, and where the game is played.
              </p>
            </div>
          </div>

          <div className="matchup-selectors">
            <label className="team-selector">
              <span className="field-label">Team A</span>
              <select
                value={awayTeamId}
                onChange={(event) =>
                  updateMatchup(() => setAwayTeamId(event.target.value))
                }
                disabled={loadingTeams || Boolean(teamsError)}
              >
                <option value="" disabled>
                  {loadingTeams ? 'Loading teams...' : 'Select a team'}
                </option>
                {teams.map((team) => (
                  <option
                    key={team.id}
                    value={team.id}
                    disabled={team.id === homeTeamId}
                  >
                    {team.shortName || team.name}
                  </option>
                ))}
              </select>
            </label>

            <span className="matchup-divider" aria-hidden="true">
              VS
            </span>

            <label className="team-selector">
              <span className="field-label">Team B</span>
              <select
                value={homeTeamId}
                onChange={(event) =>
                  updateMatchup(() => setHomeTeamId(event.target.value))
                }
                disabled={loadingTeams || Boolean(teamsError)}
              >
                <option value="" disabled>
                  {loadingTeams ? 'Loading teams...' : 'Select a team'}
                </option>
                {teams.map((team) => (
                  <option
                    key={team.id}
                    value={team.id}
                    disabled={team.id === awayTeamId}
                  >
                    {team.shortName || team.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="matchup-options">
            <label className="season-selector">
              <span className="field-label">Season</span>
              <select
                value={season ?? ''}
                onChange={(event) =>
                  updateMatchup(() =>
                    setSelectedSeason(Number(event.target.value)),
                  )
                }
                disabled={availableSeasons.length === 0}
              >
                {availableSeasons.length === 0 ? (
                  <option value="">No shared seasons</option>
                ) : (
                  availableSeasons.map((availableSeason) => (
                    <option key={availableSeason} value={availableSeason}>
                      {availableSeason}
                    </option>
                  ))
                )}
              </select>
            </label>
            <div
              className="site-selector"
              role="group"
              aria-label="Game location"
            >
              {siteOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={site === option.value}
                  className={site === option.value ? 'selected' : ''}
                  onClick={() => updateMatchup(() => setSite(option.value))}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button
              className="generate-prediction-button"
              type="button"
              onClick={generatePrediction}
              disabled={!awayTeam || !homeTeam || !season || !prediction}
            >
              Generate predictions →
            </button>
          </div>
          {teamsError && (
            <p className="region-description" role="alert">
              {teamsError}
            </p>
          )}
        </section>

        <section
          className="predictor-region results-region"
          aria-labelledby="results-title"
        >
          <div className="predictor-section-heading">
            <div>
              <h2 id="results-title">2. Your Prediction</h2>
              <p className="region-description">
                {generatedPrediction?.matchupDescription || matchupDescription}
              </p>
            </div>
          </div>
          {!generatedPrediction && (!awayTeam || !homeTeam) ? (
            <div className="prediction-empty-state">
              <div className="prediction-empty-icon" aria-hidden="true">
                ↗
              </div>
              <h3>Choose two teams to get started</h3>
              <p>
                The estimate uses each team&apos;s completed games from a shared
                season.
              </p>
            </div>
          ) : !generatedPrediction && !season ? (
            <div className="prediction-empty-state">
              <h3>No shared season stats available</h3>
              <p>
                These teams have no season in common with completed games in the
                loaded dataset.
              </p>
            </div>
          ) : !generatedPrediction && (!awayStats || !homeStats) ? (
            <div className="prediction-empty-state">
              <h3>Not enough completed-game data</h3>
              <p>
                At least one selected team has no completed games in {season}.
              </p>
            </div>
          ) : !generatedPrediction ? (
            <div className="prediction-empty-state">
              <div className="prediction-empty-icon" aria-hidden="true">
                ↗
              </div>
              <h3>Ready when you are</h3>
              <p>
                Choose a game location, then generate a prediction for {season}.
              </p>
            </div>
          ) : (
            <div className="prediction-result">
              <p className="prediction-method-label">
                Elo-style estimate · {generatedPrediction.season} season ·{' '}
                {generatedPrediction.siteLabel}
              </p>
              <h3>
                {generatedPrediction.predictedWinner.shortName ||
                  generatedPrediction.predictedWinner.name}{' '}
                favored
              </h3>
              <div className="prediction-probabilities">
                <div className="probability-labels">
                  <div className="probability-team left">
                    <span>
                      {generatedPrediction.awayTeam.shortName ||
                        generatedPrediction.awayTeam.name}
                    </span>
                    <strong>
                      {formatPercentage(generatedPrediction.leftWinProbability)}
                    </strong>
                  </div>
                  <div className="probability-team right">
                    <span>
                      {generatedPrediction.homeTeam.shortName ||
                        generatedPrediction.homeTeam.name}
                    </span>
                    <strong>
                      {formatPercentage(
                        generatedPrediction.rightWinProbability,
                      )}
                    </strong>
                  </div>
                </div>
                <div
                  className="probability-track"
                  role="img"
                  aria-label={`${generatedPrediction.awayTeam.name}: ${formatPercentage(generatedPrediction.leftWinProbability)}, ${generatedPrediction.homeTeam.name}: ${formatPercentage(generatedPrediction.rightWinProbability)}`}
                >
                  <span
                    className="probability-fill away"
                    style={{
                      width: `${generatedPrediction.leftWinProbability * 100}%`,
                    }}
                  />
                </div>
                <p className="probability-caption">
                  Win probability, not a measure of model accuracy
                </p>
              </div>
              <div className="team-stats-grid">
                <TeamStats
                  team={generatedPrediction.awayTeam}
                  stats={generatedPrediction.awayStats}
                />
                <TeamStats
                  team={generatedPrediction.homeTeam}
                  stats={generatedPrediction.homeStats}
                />
              </div>
              <p className="prediction-disclaimer">
                Based on completed results in the loaded dataset. The selected
                home team receives a home-field adjustment; neutral-site games
                receive none. This is a statistical baseline, not a trained
                prediction model.
              </p>
            </div>
          )}
        </section>

        <section
          className="predictor-region models-region"
          aria-labelledby="models-title"
        >
          <div className="predictor-section-heading">
            <div>
              <h2 id="models-title">How the estimate works</h2>
            </div>
          </div>
          <p className="region-description prediction-method-description">
            Completed games are processed chronologically to update each
            team&apos;s Elo rating. The matchup probability compares those
            ratings and includes a home-field adjustment. Season records and
            points scored/conceded are shown alongside the estimate.
          </p>
        </section>
      </div>
    </div>
  )
}
