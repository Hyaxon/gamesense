import { useState } from 'react'
import { useSearchParams } from 'react-router'
import ConsensusPrediction from '../components/ConsensusPrediction'
import PredictionMethods from '../components/PredictionMethods'
import TeamSelect from '../components/TeamSelect'
import VenueToggle from '../components/VenueToggle'
import {
  MOCK_AGGREGATE,
  MOCK_AGGREGATE_B_FAVORED,
  MOCK_MATCHUP,
  MOCK_PREDICTIONS,
  MOCK_TEAM_A,
  MOCK_TEAM_B,
  MOCK_TIERS,
} from '../mock/predictionMethodsMock'
import { MOCK_TEAMS } from '../mock/teamsMock'
import { getCurrentSeason } from '../utils/currentSeason'
import {
  VENUE_HOME,
  buildMatchupRequest,
  getSeasonOptions,
  getVenueOptions,
} from '../utils/matchupRequest'
import { findTeamById, isSameTeam } from '../utils/teamSelection'
import './PredictorPage.css'

const STATES = ['ready', 'loading', 'error', 'empty']

export default function PredictorPage() {
  const [awayTeamId, setAwayTeamId] = useState('')
  const [homeTeamId, setHomeTeamId] = useState('')
  const [season, setSeason] = useState(getCurrentSeason)
  const [venue, setVenue] = useState(VENUE_HOME)

  const homeTeam = findTeamById(MOCK_TEAMS, homeTeamId)

  // The dropdowns already disable the other side's team; these guards keep state valid regardless.
  const selectAway = (id) => {
    if (!isSameTeam(id, homeTeamId)) setAwayTeamId(id)
  }
  const selectHome = (id) => {
    if (!isSameTeam(id, awayTeamId)) setHomeTeamId(id)
  }

  // Matches the `matchup` part of the shared CustomPredictionRequest. Null until the form is valid.
  const matchupRequest = buildMatchupRequest({
    awayTeamId,
    homeTeamId,
    season,
    venue,
  })

  const handleGenerate = () => {
    if (!matchupRequest) return
    // TODO(#69): send matchupRequest to the Custom Predictions API and show the results.
  }

  // Until Generate (#30) and the API (#69) are connected, the results
  // show an empty state. Add ?mock to see mock data, &state=loading|error|empty to see the
  // other states, and &favored=b to make Team B the favorite.
  const [params] = useSearchParams()
  const useMock = params.has('mock')
  const requestedState = params.get('state')
  const status =
    useMock && STATES.includes(requestedState)
      ? requestedState
      : useMock
        ? 'ready'
        : 'empty'
  const teamA = useMock ? MOCK_TEAM_A : undefined
  const teamB = useMock ? MOCK_TEAM_B : undefined
  const aggregate =
    params.get('favored') === 'b' ? MOCK_AGGREGATE_B_FAVORED : MOCK_AGGREGATE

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
              label="Away team"
              side="away"
              teams={MOCK_TEAMS}
              value={awayTeamId}
              onChange={selectAway}
              disabledTeamId={homeTeamId}
            />

            <span className="matchup-divider" aria-hidden="true">
              VS
            </span>

            <TeamSelect
              label="Home team"
              side="home"
              teams={MOCK_TEAMS}
              value={homeTeamId}
              onChange={selectHome}
              disabledTeamId={awayTeamId}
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
              options={getVenueOptions(homeTeam)}
              value={venue}
              onChange={setVenue}
            />

            <button
              type="button"
              className="generate-button"
              disabled={!matchupRequest}
              onClick={handleGenerate}
            >
              Generate predictions <span aria-hidden="true">→</span>
            </button>
          </div>
        </section>

        <section
          className="predictor-region results-region"
          aria-labelledby="results-title"
        >
          <ConsensusPrediction
            teamA={teamA}
            teamB={teamB}
            matchup={MOCK_MATCHUP}
            aggregate={aggregate}
            modelCount={MOCK_PREDICTIONS.length}
            status={status}
          />
        </section>

        <section
          className="predictor-region models-region"
          aria-labelledby="methods-title"
        >
          <PredictionMethods
            teamA={teamA}
            status={status}
            predictions={MOCK_PREDICTIONS}
            aggregate={aggregate}
            tiers={MOCK_TIERS}
          />
        </section>
      </div>
    </div>
  )
}
