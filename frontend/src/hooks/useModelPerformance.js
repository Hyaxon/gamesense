import { useQuery } from '@tanstack/react-query'
import { getModelPerformance } from '../services/modelsApi'
import { mapModelAccuracy } from '../utils/modelAccuracy'

/** Evaluated accuracy for one season, for the accuracy badges. By default it is keyed by
 * model ID; pass another `select` (e.g. mapTiersByMethod) to reshape the same cached report. */
export function useModelPerformance(season, select = mapModelAccuracy) {
  return useQuery({
    queryKey: ['models', 'performance', { season }],
    queryFn: ({ signal }) => getModelPerformance({ season, signal }),
    select,
    // Accuracy grows slowly as games finish and the season replay runs.
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: true,
  })
}
