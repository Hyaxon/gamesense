# ADR: Return partial and aggregated results for custom predictions

## Status

Proposed. Implemented for issue #57; pending team review.

## Context

`POST /predictions/custom` runs every requested model for one matchup. The core API
contracts ADR (`2026-10-01-core-api-contracts.md`) chose complete success or one error
for the MVP. The Custom Predictor page requests all models on every submission, so one
failing model, such as a timeout, discarded every other model's result. The page also
has an aggregated result region with nothing to display.

`PredictionAggregator` (issue #56) already combines successful predictions and skips
failed executions. No model accuracy data reaches the Java backend yet.

## Decision

- A request succeeds when at least one execution succeeds. Successful results fill
  `predictions` and `simulations` as before.
- Failed executions are listed in a new `failures` array on `PredictionResponse`.
  Each entry has `method`, `code`, and `message`. The method identifies the failure
  because the frontend requests by method, not by model ID.
- Each failure carries the same code and message the request would have returned
  as an error. One mapping serves both cases.
- When every execution fails, the request returns the error for the first failure.
  This keeps single-model error responses unchanged.
- `predictions` may be empty when every prediction failed and a simulation
  succeeded. The schema drops its `minItems: 1`.
- `aggregate` is built from the successful predictions only, using the `AVERAGE`
  strategy. Simulations and failed models never contribute. It is omitted when no
  prediction succeeded.

## Consequences

- One slow or broken model no longer hides the others. Clients must check
  `failures` instead of treating `200` as complete success.
- The aggregate weights every successful model equally. Switching to
  `WEIGHTED_AVERAGE` needs backtest accuracy supplied to `PredictionAggregator`,
  which is follow-up work. The mockup's "weighted average" label is inaccurate until
  then.
- The frontend integration (#69) must render `failures` and handle an empty
  `predictions` list.
- A method that runs as both a prediction and a simulation in one request, or that
  maps to several models, cannot be told apart in `failures`. Add a field if the
  frontend needs that distinction.
- Games API responses are unchanged. This decision covers custom predictions only.
