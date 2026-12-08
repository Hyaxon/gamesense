/**
 * Fetches TeamResponse objects from the Java API (#116) without mapping them.
 * HTTP, network, and JSON parsing errors propagate to the caller.
 */
export async function getTeams({ signal } = {}) {
  const response = await fetch('/api/teams', { signal })

  if (!response.ok) {
    throw new Error(`Unable to load teams (${response.status})`)
  }

  return response.json()
}
