# ADR: MVP consensus weights and XGBoost in the consensus

## Status

Proposed. Implemented for issue #137; pending team review. These are interim
weights for the MVP demo. Measured weights replace them once XGBoost can be
backtested without leakage (#135) and model accuracy is evaluated (#121).

## Context

The Games and Game History pages lead with a consensus prediction, described in the
mockups as a weighted average of all models. `PredictionAggregator` (#56) supports
`WEIGHTED_AVERAGE`, but nothing supplied it weights, and Java has no backtest
accuracy to derive them from.

XGBoost was registered in Python only when `PREDICTION_XGBOOST_MODEL_PATH` was set,
so the backend left it out of its default models. The only local artifact was
trained on the 24-game synthetic fixture. For the MVP demo, XGBoost must run by
default and count toward the consensus.

`PredictionAggregator.fromAccuracy` derives weights from backtest accuracy, but the
backtest framework leaves XGBoost out because a single trained artifact has seen
the games it would be scored on. #135 fixes that with weekly models. It will not
land before the demo.

### Experiment

A one-off backtest on the real 2025 season (`data/historical/Schedule-2025.json`,
1,687 games) gave each model a leakage-safe score:

- XGBoost was trained only on the 840 games before 2025-10-12.
- Every model then predicted each of the 847 later games using only earlier
  games, through the existing `Backtester`. Monte Carlo used 1,000 trials and a
  fixed seed.
- Candidate consensus weights were scored on the same per-game probabilities,
  using `PredictionAggregator`'s rules.

| Model                        | Accuracy | Brier score | Log loss |
| ---------------------------- | -------- | ----------- | -------- |
| Monte Carlo                  | 0.714    | 0.196       | 0.577    |
| Glicko-2                     | 0.710    | 0.197       | 0.580    |
| Bradley-Terry                | 0.703    | 0.200       | 0.596    |
| Elo                          | 0.692    | 0.200       | 0.586    |
| XGBoost (840 training games) | 0.643    | 0.216       | 0.619    |
| Coin flip                    | 0.457    | 0.251       | 0.695    |

| Consensus weights                               | Accuracy | Brier score | Log loss |
| ----------------------------------------------- | -------- | ----------- | -------- |
| All six models equal (`AVERAGE`)                | 0.703    | 0.195       | 0.576    |
| Four rating/simulation models equal, no XGBoost | 0.707    | 0.190       | 0.560    |
| Same four, XGBoost 0.5                          | 0.706    | 0.190       | 0.562    |
| Same four, XGBoost 1.0                          | 0.699    | 0.191       | 0.565    |
| Same four, XGBoost 2.0                          | 0.698    | 0.194       | 0.569    |
| `fromAccuracy` (accuracy - 0.5)                 | 0.704    | 0.191       | 0.563    |

Findings:

- **The coin flip hurts the consensus.** It pulls every probability toward 50%,
  which raises the Brier score from 0.190 to 0.195.
- **The four rating and simulation models are close.** They agree strongly
  (pairwise correlation 0.81 to 0.96), so weighting them differently changes little.
- **XGBoost is the weakest real model in this split,** but it was trained on half a
  season. It is also the least correlated with Glicko-2 and Bradley-Terry
  (0.74 to 0.77), so it adds the most independent signal.
- **At weight 0.5, XGBoost changes 13 of 847 picks (6 become right, 7 become wrong).**
  At 1.0 it changes 35 picks, and 7 more become wrong than right. Accuracy
  differences under about 1.5 points are within noise for 847 games.

## Decision

- **Weights:** Elo, Glicko-2, Bradley-Terry, and Monte Carlo get 1.0 each.
  XGBoost gets 0.5, about 11% of the consensus. The coin flip has no weight.
- **Strategy:** Games use `WEIGHTED_AVERAGE`. Weights live beside each model in
  `application.properties` (`prediction.orchestration.models[n].weight`). A model
  with no weight still appears in the model list but never counts toward the
  consensus.
- **No consensus without a weighted model.** `WEIGHTED_AVERAGE` now returns no
  aggregate when no model with a positive weight succeeded, instead of falling back
  to an equal `AVERAGE`. A coin-flip-only "consensus" is never shown; the page
  shows "Consensus unavailable".
- **XGBoost runs by default.** Python loads a packaged artifact,
  `prediction/src/gamesense_prediction/resources/xgboost-v1.json`, unless
  `PREDICTION_XGBOOST_MODEL_PATH` names another one. An empty value turns it off.
  The backend selects `xgboost-v1` by default.
- **The packaged artifact is trained on the full 2025 season.** Live predictions
  cover only games not yet played, which are never in its training data.
  `src/scripts/schedule_to_snapshot.py` converts the schedule file, and
  `train_xgboost.py` rebuilds the same file byte for byte.

## Consequences

- The consensus always includes XGBoost when it succeeds, but cannot be dominated by
  it. A weaker-than-expected XGBoost costs little; a better one moves picks only
  when the other models are close to 50/50.
- The weights are a judgment from one season split, not a tuned result. The
  deployed artifact saw twice as many games as the experiment's, so its real
  accuracy is unknown until #135 backtests it. Revisit the 0.5 weight then, and
  consider deriving all weights with `fromAccuracy` once #121 supplies accuracy.
- A trained model file is now committed. `prediction/artifacts/` stays ignored for
  local experiments. Rebuild the packaged file whenever XGBoost's features or
  training settings change.
- XGBoost needs current-season history for both teams. Early in a season it returns
  `NOT_FOUND` for many games; the consensus then uses the other models.
- Custom predictions (#57, PR #144) use `AVERAGE` and are unaffected by the weights.
  The packaged artifact means `xgboost-v1` is always registered, so the default
  model list no longer fails custom requests when no artifact is configured.
- The experiment script is not committed. The method above, the converter, and
  the existing `Backtester` reproduce it; #135 adds XGBoost to the standard
  backtest.
