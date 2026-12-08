import { useState } from 'react'
import ConsensusPrediction from '../components/ConsensusPrediction'
import GenerateButton from '../components/GenerateButton'
import PredictionMethods from '../components/PredictionMethods'
import TeamSelect from '../components/TeamSelect'
import VenueToggle from '../components/VenueToggle'
import { useCustomPrediction } from '../hooks/useCustomPrediction'
import { useModelPerformance } from '../hooks/useModelPerformance'
import { useTeams } from '../hooks/useTeams'
import { getCurrentSeason } from '../utils/currentSeason'
import {
  buildCustomPredictionRequest,
  toResultTeam,
} from '../utils/customPrediction'
import {
  VENUE_NEUTRAL,
  buildMatchupRequest,
  getSeasonOptions,
  getVenueOptions,
} from '../utils/matchupRequest'
import { mapTiersByMethod } from '../utils/modelAccuracy'
import { getModelName } from '../utils/predictionMethods'
import { findTeamById, isSameTeam } from '../utils/teamSelection'
import './PredictorPage.css'

const NO_TEAMS = []

/** Maps the prediction request's state to the status the result sections take. */
function getResultStatus(prediction) {
  if (prediction.isPending) return 'loading'
  if (prediction.isError) return 'error'
  if (prediction.isSuccess) return 'ready'
  return 'empty'
}

export default function PredictorPage() {
  // Team A and Team B are the two sides of the matchup; the venue decides which one is home.
  const [teamAId, setTeamAId] = useState('')
  const [teamBId, setTeamBId] = useState('')
  const [season, setSeason] = useState(getCurrentSeason)
  const [venue, setVenue] = useState(VENUE_NEUTRAL)

  const teamsQuery = useTeams()
  const teams = teamsQuery.data ?? NO_TEAMS
  const prediction = useCustomPrediction()
  // Badges are optional: if accuracy cannot be loaded, rows show no badge.
  const { data: tiers } = useModelPerformance(
    getCurrentSeason(),
    mapTiersByMethod,
  )

  const teamA = findTeamById(teams, teamAId)
  const teamB = findTeamById(teams, teamBId)

  // The dropdowns already disable the other side's team; these guards keep state valid regardless.
  const selectTeamA = (id) => {
    if (!isSameTeam(id, teamBId)) setTeamAId(id)
  }
  const selectTeamB = (id) => {
    if (!isSameTeam(id, teamAId)) setTeamBId(id)
  }

  // Matches the `matchup` part of the shared CustomPredictionRequest. Null until the form is valid.
  const matchupRequest = buildMatchupRequest({
    teamAId,
    teamBId,
    season,
    venue,
  })

  // One request per click. The teams are kept with the request, so the results keep
  // showing the matchup that was generated even if the form changes afterwards.
  const handleGenerate = () => {
    if (!matchupRequest || prediction.isPending) return
    prediction.mutate({
      request: buildCustomPredictionRequest(matchupRequest),
      teamA: toResultTeam(teamA, 'a'),
      teamB: toResultTeam(teamB, 'b'),
    })
  }

  const status = getResultStatus(prediction)
  const result = prediction.data
  const resultTeamA = prediction.variables?.teamA
  const resultTeamB = prediction.variables?.teamB
  const errorMessage = prediction.error?.message
  const failedModels = (result?.failures ?? []).map((failure) =>
    getModelName(failure.method),
  )

  let matchupHint = ''
  if (teamsQuery.isSuccess && teams.length === 0) {
    matchupHint = 'Waiting for the server to finish loading teams…'
  } else if (teamsQuery.isSuccess && !matchupRequest) {
    matchupHint = 'Select two different teams to generate predictions.'
  }

  return (
    <div className="predictor-page">
      <header className="predictor-page-header">
        <h1>Custom Predictor</h1>
        <p className="predictor-intro">
          Build any matchup. Compare the models. Find your edge.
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
                Choose two teams and the conditions for your prediction.
              </p>
            </div>
          </div>

          <div className="matchup-selectors">
            <TeamSelect
              label="Team A"
              side="away"
              teams={teams}
              value={teamAId}
              placeholder={teamsQuery.isPending ? 'Loading teams…' : undefined}
              onChange={selectTeamA}
              disabledTeamId={teamBId}
            />

            <span className="matchup-divider" aria-hidden="true">
              VS
            </span>

            <TeamSelect
              label="Team B"
              side="home"
              teams={teams}
              value={teamBId}
              placeholder={teamsQuery.isPending ? 'Loading teams…' : undefined}
              onChange={selectTeamB}
              disabledTeamId={teamAId}
            />
          </div>

          <div className="matchup-conditions">
            <label className="season-select">
              <span className="field-label">Season year</span>
              <select
                value={season}
                onChange={(event) => setSeason(Number(event.target.value))}
              >
                {getSeasonOptions(getCurrentSeason()).map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>

            <VenueToggle
              label="Venue / home field"
              options={getVenueOptions(teamA, teamB)}
              value={venue}
              onChange={setVenue}
            />

            <GenerateButton
              disabled={!matchupRequest}
              pending={prediction.isPending}
              onClick={handleGenerate}
            />
          </div>

          {teamsQuery.isError ? (
            <p className="matchup-message matchup-error" role="alert">
              Teams could not be loaded. Check that the backend is running.{' '}
              <button
                type="button"
                className="matchup-retry"
                onClick={() => teamsQuery.refetch()}
              >
                Try again
              </button>
            </p>
          ) : (
            matchupHint && <p className="matchup-message">{matchupHint}</p>
          )}
        </section>

        <section
          className="predictor-region results-region"
          aria-labelledby="results-title"
        >
          <ConsensusPrediction
            teamA={resultTeamA}
            teamB={resultTeamB}
            matchup={result?.matchup}
            aggregate={result?.aggregate}
            modelCount={result?.predictions.length}
            status={status}
            errorMessage={errorMessage}
          />
        </section>

        <section
          className="predictor-region models-region"
          aria-labelledby="methods-title"
        >
          <PredictionMethods
            teamA={resultTeamA}
            status={status}
            predictions={result?.predictions}
            aggregate={result?.aggregate}
            tiers={tiers}
            errorMessage={errorMessage}
          />
          {status === 'ready' && failedModels.length > 0 && (
            <p className="matchup-message" role="status">
              Some models could not run and are not included:{' '}
              {failedModels.join(', ')}.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
