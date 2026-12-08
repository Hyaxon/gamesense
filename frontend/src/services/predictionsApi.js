const UNREACHABLE_MESSAGE =
  'Could not reach the prediction service. Check that the backend is running and try again.'

/** Turns a failed response's ErrorResponse body (if any) into a message for the page. */
export function getPredictionErrorMessage(status, body) {
  const detail = body?.details?.find((item) => item?.message)?.message
  if (body?.code === 'NOT_FOUND') {
    return 'Prediction data is not available for this matchup and season. Try the current season or different teams.'
  }
  if (body?.code === 'VALIDATION_ERROR') {
    return `This matchup is not valid: ${detail || body.message}`
  }
  if (body?.message) {
    return body.message
  }
  return `Predictions could not be generated (${status}). Please try again.`
}

/**
 * Sends a CustomPredictionRequest to the Predictions API (#66) and returns the
 * PredictionResponse. Failures throw an Error whose message can be shown to users.
 */
export async function postCustomPrediction(request, { signal } = {}) {
  let response
  try {
    response = await fetch('/api/predictions/custom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new Error(UNREACHABLE_MESSAGE, { cause: error })
  }

  if (!response.ok) {
    // Error bodies follow the shared ErrorResponse contract when the API produced them.
    const body = await response.json().catch(() => null)
    throw new Error(getPredictionErrorMessage(response.status, body))
  }

  return response.json()
}
