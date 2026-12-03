import {
  getConsensusNote,
  getModelsComparedLabel,
  getVenueLabel,
  getWinShares,
} from '../utils/consensus'
import './ConsensusPrediction.css'

/** "Your prediction" section: the consensus result for the selected matchup.
 * - teamA / teamB: { id, name, color? }. A missing color falls back to a neutral one.
 * - matchup: { homeTeamId, awayTeamId, season, isNeutralSite }.
 * - aggregate: PredictionResponse.aggregate. modelCount: number of model results.
 * - status: 'empty' | 'loading' | 'error' | 'ready'. */
export default function ConsensusPrediction({
  teamA,
  teamB,
  matchup,
  aggregate,
  modelCount = 0,
  status,
  errorMessage = 'Predictions could not be generated. Please try again.',
}) {
  const ready = status === 'ready' && aggregate && teamA && teamB && matchup

  let body
  if (status === 'loading') {
    body = (
      <p className="consensus-message" role="status">
        Generating predictions...
      </p>
    )
  } else if (status === 'error') {
    body = (
      <p className="consensus-message consensus-error" role="alert">
        {errorMessage}
      </p>
    )
  } else if (!ready) {
    body = (
      <div className="prediction-empty-state">
        <div className="prediction-empty-icon" aria-hidden="true">
          ↗
        </div>
        <h3>Your prediction will appear here</h3>
        <p>Choose a matchup and generate predictions to get started.</p>
      </div>
    )
  } else {
    const { favored, favoredPct, aPct, bPct } = getWinShares(
      aggregate,
      teamA,
      teamB,
    )
    body = (
      <div className="consensus-body">
        <div className="consensus-result">
          <span className="consensus-eyebrow">CONSENSUS PREDICTION</span>
          <div className="consensus-favored">
            <span className="consensus-pct">{favoredPct}%</span>
            <div className="consensus-who">
              <span className="consensus-team">{favored.name}</span>
              <span className="consensus-sub">favored to win</span>
            </div>
          </div>
          <span className="consensus-note">
            {getConsensusNote(aggregate.aggregationStrategy)}
          </span>
        </div>

        <div className="win-bar-block">
          <div className="win-bar-labels">
            <span>
              {teamA.name} {aPct}%
            </span>
            <span>
              {teamB.name} {bPct}%
            </span>
          </div>
          <div
            className="win-bar"
            role="img"
            aria-label={`${teamA.name} ${aPct}%, ${teamB.name} ${bPct}%`}
          >
            <div
              className="win-bar-a"
              style={{ width: `${aPct}%`, backgroundColor: teamA.color }}
            />
            <div
              className="win-bar-b"
              style={{ width: `${bPct}%`, backgroundColor: teamB.color }}
            />
          </div>
          <span className="win-bar-caption">
            Win probability · not a measure of model accuracy
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="consensus-prediction">
      <div className="consensus-heading">
        <div>
          <h2 id="results-title">2. Your prediction</h2>
          {ready && (
            <p className="region-description">
              {teamA.name} vs {teamB.name} · {matchup.season} season ·{' '}
              {getVenueLabel(matchup, teamA, teamB)}
            </p>
          )}
        </div>
        {ready && (
          <span className="models-badge">
            {getModelsComparedLabel(modelCount)}
          </span>
        )}
      </div>
      {body}
    </div>
  )
}
