import { useMutation } from '@tanstack/react-query'
import { postCustomPrediction } from '../services/predictionsApi'
import { mapPredictionResponse } from '../utils/customPrediction'

/**
 * Runs one custom prediction. Call `mutate({ request, teamA, teamB })`; the teams are
 * kept with the result so later form edits do not change what is shown.
 */
export function useCustomPrediction() {
  return useMutation({
    mutationFn: async ({ request }) =>
      mapPredictionResponse(await postCustomPrediction(request)),
    retry: false,
  })
}
