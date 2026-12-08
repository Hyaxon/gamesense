import { useQuery } from '@tanstack/react-query'
import { getTeams } from '../services/teamsApi'
import { sortTeamsByName } from '../utils/teamSelection'

/** Polls every few seconds while the server has no teams yet; stops once it has some. */
export const waitForTeams = (query) =>
  Array.isArray(query.state.data) && query.state.data.length === 0
    ? 5000
    : false

/** Selectable teams for the Custom Predictor, sorted by display name. */
export function useTeams() {
  return useQuery({
    queryKey: ['teams'],
    queryFn: ({ signal }) => getTeams({ signal }),
    select: sortTeamsByName,
    // Teams change only when ingestion reloads, which needs a backend restart.
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: 1,
    // The backend serves an empty list while startup ingestion is still loading data,
    // so keep checking until teams arrive.
    refetchInterval: waitForTeams,
  })
}
