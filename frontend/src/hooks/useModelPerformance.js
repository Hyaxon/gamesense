import { useQuery } from '@tanstack/react-query'
import { getModelPerformance } from '../services/modelsApi'
import { mapModelAccuracy } from '../utils/modelAccuracy'

/** Evaluated accuracy by model ID for one season, for the accuracy badges. */
export function useModelPerformance(season) {
  return useQuery({
    queryKey: ['models', 'performance', { season }],
    queryFn: ({ signal }) => getModelPerformance({ season, signal }),
    select: mapModelAccuracy,
    // Accuracy grows slowly as games finish and the season replay runs.
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: true,
  })
}
