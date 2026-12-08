/** One model's prediction in the Game Breakdown: name, description, win chance,
 * and its evaluated accuracy badge (#121). `accuracy` comes from the model
 * performance report; a model without one, or without a tier, shows no badge. */
export default function GamePredictionRow({ model, accuracy }) {
  const details = [`${model.name}: ${model.description}`, accuracy?.explanation]
    .filter(Boolean)
    .join('\n')
  return (
    <li className="prediction-row">
      <span className="model-icon" aria-hidden="true">
        {model.icon}
      </span>
      <span className="model-text">
        <span className="model-title-row">
          <span className="model-name">{model.name}</span>
          <span className="info-icon" title={details} aria-hidden="true">
            ⓘ
          </span>
        </span>
        <span className="model-desc">{model.description}</span>
      </span>
      <span className={`prediction-value team-${model.side}`}>
        {model.percentage}% {model.abbreviation}
        <span className="visually-hidden">
          {' '}
          win chance for {model.teamName}
        </span>
      </span>
      <span className="accuracy-tier">
        {accuracy?.badge && (
          <span
            className={`tier-badge ${accuracy.badge.className}`}
            title={accuracy.explanation}
          >
            {accuracy.badge.label}
            <span className="visually-hidden"> model accuracy</span>
          </span>
        )}
      </span>
    </li>
  )
}
