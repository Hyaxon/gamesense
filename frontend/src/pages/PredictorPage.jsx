import { useSearchParams } from 'react-router'
import ConsensusPrediction from '../components/ConsensusPrediction'
import PredictionMethods from '../components/PredictionMethods'
import {
  MOCK_AGGREGATE,
  MOCK_AGGREGATE_B_FAVORED,
  MOCK_MATCHUP,
  MOCK_PREDICTIONS,
  MOCK_TEAM_A,
  MOCK_TEAM_B,
  MOCK_TIERS,
} from '../mock/predictionMethodsMock'
import './PredictorPage.css'

const STATES = ['ready', 'loading', 'error', 'empty']

export default function PredictorPage() {
  // Until team selection (#29), Generate (#30) and the API (#69) are connected, the results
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
            <label className="team-selector">
              <span className="field-label">Away team</span>
              <select defaultValue="">
                <option value="" disabled>
                  Select a team
                </option>
                {/* INSERT CODE HERE LATER */}
              </select>
            </label>

            <span className="matchup-divider" aria-hidden="true">
              VS
            </span>

            <label className="team-selector">
              <span className="field-label">Home team</span>
              <select defaultValue="">
                <option value="" disabled>
                  Select a team
                </option>
                {/* INSERT CODE HERE LATER */}
              </select>
            </label>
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
