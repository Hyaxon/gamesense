import { getAccuracyTier } from './predictionMethods'

const percent = (value) => `${Math.round(value * 100)}%`

// Tooltip text explaining what the badge means and how it was measured.
function describe(model, report) {
  const { high, medium, minGames } = report.thresholds
  const measured = `Picked the winner in ${percent(model.accuracy)} of ${model.gamesEvaluated} completed ${report.season} games, using only results from before each game.`
  if (!model.tier) {
    return `${measured} No accuracy label until it has ${minGames} games.`
  }
  return `${measured} High: ${percent(high)} or more. Medium: ${percent(medium)} to ${percent(high)}. Low: below ${percent(medium)}.`
}

/**
 * Maps a model performance report to accuracy details by model ID. `badge` is
 * the label and style for the model's tier, or undefined when it has none.
 * Models missing from the report have no entry, so they show no badge.
 */
export function mapModelAccuracy(report) {
  return Object.fromEntries(
    (report?.models ?? []).map((model) => [
      model.modelId,
      {
        badge: model.tier ? getAccuracyTier(model.tier) : undefined,
        explanation: describe(model, report),
      },
    ]),
  )
}

/**
 * Maps a model performance report to accuracy tiers by prediction method, the shape
 * PredictionMethods takes. Custom prediction results name a method, not a model ID;
 * each method has one registered model. Models without a tier are left out.
 */
export function mapTiersByMethod(report) {
  return Object.fromEntries(
    (report?.models ?? [])
      .filter((model) => model.method && model.tier)
      .map((model) => [model.method, model.tier]),
  )
}
