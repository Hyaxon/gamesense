/**
 * Fetches each model's evaluated accuracy for one season from the Java API
 * (#121). HTTP, network, and JSON parsing errors propagate to the caller.
 */
export async function getModelPerformance({ season, signal }) {
  const params = new URLSearchParams({ season: String(season) })
  const response = await fetch(`/api/models/performance?${params}`, { signal })

  if (!response.ok) {
    throw new Error(`Unable to load model accuracy (${response.status})`)
  }

  return response.json()
}
