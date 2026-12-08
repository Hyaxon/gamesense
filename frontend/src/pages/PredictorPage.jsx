import { useState } from 'react'
import PredictionMethods from '../components/PredictionMethods'
import TeamSelect from '../components/TeamSelect'
import VenueToggle from '../components/VenueToggle'
import {
  MOCK_AGGREGATE,
  MOCK_PREDICTIONS,
  MOCK_TEAM_A,
  MOCK_TIERS,
} from '../mock/predictionMethodsMock'
import { MOCK_TEAMS } from '../mock/teamsMock'
import { getCurrentSeason } from '../utils/currentSeason'
import {
  VENUE_HOME,
  buildMatchupRequest,
  getSeasonOptions,
  getVenueLabel,
  getVenueOptions,
} from '../utils/matchupRequest'
import {
  findTeamById,
  getTeamDisplayName,
  isSameTeam,
} from '../utils/teamSelection'
import './PredictorPage.css'

export default function PredictorPage() {
  const [awayTeamId, setAwayTeamId] = useState('')
  const [homeTeamId, setHomeTeamId] = useState('')
  const [season, setSeason] = useState(getCurrentSeason)
  const [venue, setVenue] = useState(VENUE_HOME)
  // Snapshot taken when Generate is clicked, so editing the form does not change the results header.
  const [generated, setGenerated] = useState(null)

  const awayTeam = findTeamById(MOCK_TEAMS, awayTeamId)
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
    // TODO(#69): send matchupRequest to the Custom Predictions API here.
    setGenerated({
      request: matchupRequest,
      summary: `${getTeamDisplayName(awayTeam)} vs ${getTeamDisplayName(homeTeam)} · ${season} season · ${getVenueLabel(venue, homeTeam)}`,
    })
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
          <div className="predictor-section-heading">
            <div>
              <h2 id="results-title">2. Your Prediction</h2>
              <p className="region-description">
                {generated
                  ? generated.summary
                  : '[A] vs [B] · [Year] season · [Venue]'}
              </p>
            </div>
          </div>
          <div className="prediction-empty-state">
            <div className="prediction-empty-icon" aria-hidden="true">
              ↗
            </div>
            <h3>Your prediction will appear here</h3>
            <p>Choose a matchup and configure your models to get started.</p>
            {/* INSERT CODE HERE LATER */}
          </div>
        </section>

        <section
          className="predictor-region models-region"
          aria-labelledby="methods-title"
        >
          {/* Mock data until the page is connected to the Predictions API (#69) */}
          <PredictionMethods
            teamA={MOCK_TEAM_A}
            status="ready"
            predictions={MOCK_PREDICTIONS}
            aggregate={MOCK_AGGREGATE}
            tiers={MOCK_TIERS}
          />
        </section>
      </div>
    </div>
  )
}
