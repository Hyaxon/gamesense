# ADR: Evaluated model accuracy for the accuracy badges

## Status

Proposed. Implemented for issue #121; pending team review. The thresholds are an MVP
choice and can be changed in configuration.

## Context

The Game Breakdown's "Model accuracy" column has been empty since #68 removed the old
badges, which were based on each prediction's confidence. The API schema docs required
the metric, evaluation dataset, period, sample count, and thresholds to be defined before
any High, Medium, or Low label is shown.

The ticket planned to load per-model results from the Python backtester (#54) and
ranking (#55). Since then, the season replay (#138) has given every completed game a
stored prediction made only from earlier weeks' results. The backend now holds, in
memory, every prediction and every result needed to measure accuracy. Game History's
model performance cards already count them.

Replayed accuracy on 2026 (1,395 completed games, measured 2026-12-06):

| Model | Accuracy |
| --- | --- |
| Elo | 0.669 |
| Monte Carlo | 0.661 |
| XGBoost | 0.655 |
| Bradley-Terry | 0.635 |
| Glicko-2 | 0.630 |
| Coin flip | 0.515 |

The 2025 replay gives 0.68 to 0.70 for the four rating and simulation models.

## Decision

**Calculate accuracy in the backend from stored predictions, not from backtest files.**
`ModelPerformanceService` counts, for one season, each model's correct winner picks
over the games that are `FINAL`, have a winner, and have an `AVAILABLE` prediction from
that model. `GET /api/models/performance?season=` returns the result, following
`model-performance-report.schema.json`.

- **Metric:** winner-pick accuracy (`WINNER_ACCURACY`), correct ÷ games evaluated.
  Ties are left out because no winner can be picked.
- **Evaluation dataset:** the season's stored predictions for completed games, made
  before kickoff or by the season replay. No model is scored on a game it had already
  seen. XGBoost is scored only for seasons after its training data (2026).
- **Period and sample count:** returned with every report (`periodStart`, `periodEnd`,
  `gamesEvaluated`, `correct`).
- **Season:** the frontend asks for the current season, the one the Games page shows.

**Thresholds:** HIGH at 65% or more, MEDIUM at 58% to 65%, LOW below 58%. No label below
50 evaluated games. On the data above this gives Elo, Monte Carlo, and XGBoost High,
Bradley-Terry and Glicko-2 Medium, and the coin flip Low.

| Option considered | Result on the data | Why not chosen |
| --- | --- | --- |
| **65% / 58% (chosen)** | 3 High, 2 Medium, coin flip Low | |
| 70% / 60% | Every real model Medium | Badges would say nothing in the demo |
| Rank models against each other (thirds) | Always spread out | "High" would not mean a fixed accuracy, and a weak season would still show High badges |

A fixed scale keeps each label's meaning stable: High means "picks the winner at least
65% of the time", whatever the other models do. 58% sits between the coin flip (about
50%) and the weakest real model. Settings: `prediction.performance.high-threshold`,
`medium-threshold`, and `min-games`.

**The badge explains itself.** The row's information tooltip and the badge's own tooltip
give the accuracy, the number of games, the season, that only earlier results were used,
and the thresholds.

## Consequences

- Badges and Game History's model performance cards use the same games and the same
  rule, so they cannot disagree.
- No new Python endpoint, file format, or job. The ticket's dependency on #54 and #55 is
  replaced by #138. The Python backtester stays the offline tool for comparing models.
- Accuracy is recalculated on each request from the in-memory store. It changes as games
  finish and as the replay runs, so badges can be missing or change while the replay is
  still filling in a season. The frontend caches the report for five minutes.
- Early in a season every model has fewer than 50 games, so no badges are shown until
  about week 3. That is intended: a few games say little about a model.
- Close models can sit on either side of a threshold (Bradley-Terry at 0.635 against
  0.65). With about 1,400 games the margin of error is about ±1.3 points, so a Medium and
  a High model may not differ by much. The tooltip shows the exact figure.
- The Predictor page (`PredictorPage.jsx`) still shows mock tiers (`MOCK_TIERS`). It can
  use the same hook (`useModelPerformance`) once its rows are connected to real models
  (#69).
- The consensus has no badge. Game History already reports its accuracy, and the ticket
  covers model rows only.
