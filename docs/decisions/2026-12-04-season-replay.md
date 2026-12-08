# ADR: Season replay for completed games' pregame predictions

## Status

Proposed. Implemented for issue #138; pending team review.

## Context

Game History compares each completed game's pregame consensus pick with its result.
The backend predicts only games that are `SCHEDULED` at startup (#68), so every
completed game showed "No pregame prediction" and the page had nothing to score.

Predicting a completed game against its season's published snapshot would leak the
answer: Python's models rebuild their ratings from every `FINAL` game in a snapshot,
including the game being predicted. A replay has to show each prediction only the
results that were known before it.

Two places could run the replay:

1. **The Python backtester (#54).** It already builds a pre-game context for each game
   and runs the models through `PredictionRunner`. But it is a library and a
   command-line script, not an HTTP endpoint. It returns `PredictionRecord`s
   (winner, home-win probability, outcome), not the `ModelExecutionResult`s the Games
   API embeds, and it has no consensus. Using it would need a new endpoint, a new
   wire contract, and a second copy of the weighting rules.
2. **The Java orchestrator with weekly snapshots.** Java already publishes snapshots
   (`POST /snapshots`) and runs the configured models (`POST /model-executions`). A
   snapshot that hides later results is an ordinary snapshot, so Python needs no
   changes. Results come back in the shape the Games API stores, and the existing
   `PredictionAggregator` computes the consensus with the configured weights.

The weekly ratings (#120) and weekly XGBoost models (#135) this ticket meant to reuse
are still in the backlog, so there is no shared week definition or cached weekly
state yet.

## Decision

**Run the replay in the Java backend.** `SeasonReplayService` replays each loaded
season after startup ingestion, on its own background thread:

1. Group the season's `FINAL` games by week.
2. For each week N with games still to predict, build an **as-of snapshot**: every
   game and team of the season, with games scheduled at or after the start of week N
   sent as `SCHEDULED` with no scores. Publish it to Python like any other snapshot.
   Its provenance records `asOf` and the week. It is not recorded as the season's
   selected snapshot, so live predictions are unaffected.
3. Predict each week N game against that snapshot with the configured models
   (`PredictionOrchestrator.predictGame(gameId, snapshot, selections)`), and store the
   result with the same weighted consensus as live predictions.

**Week definition (`SeasonWeeks`).** Weeks run from Tuesday 00:00 UTC through Monday.
Week 1 is the week of the season's first game. Thursday, Friday, and Saturday games
share a week, and Monday games (Labor Day, some bowls) stay with the Saturday before
them. In the 2025 data, 2,916 of 3,312 team-games are on Saturdays, and Tuesday and
Wednesday games are midweek conference games that start a new week. The feed has no
week numbers, so weeks are always derived from dates. #120 and #135 should use the
same class.

**A game in week N sees only games completed before week N began.** Games earlier in
the same week, such as a Thursday game before a Saturday game, are hidden. This is a
little stricter than real life, and it lets one snapshot serve the whole week.

**Replayed predictions are marked.** `GamePredictions` gains an optional `replay`
object (`asOfWeek`, `asOf`, `dataSnapshotId`). Predictions made before kickoff have
none, so the existing wire format is unchanged for them. Game History labels
replayed picks "Replayed" and explains them in a footnote.

**A replay never replaces a prediction made before kickoff.**
`PredictionResultStore.saveReplayed` writes only when the game has no predictions or
only replayed ones, and the check and write are atomic. Games that already have
predictions are skipped when the replay plans its work, and a week with nothing left
to predict publishes nothing.

**Too little history means unavailable, not a guess.** A game is predicted only when
both teams have at least `prediction.replay.min-team-games` (default 1) completed
games before its week. Otherwise it is stored as `UNAVAILABLE` and no model runs.
Without this rule, Glicko-2 and the coin flip would produce week 1 "predictions" from
default ratings alone.

**Trained models are left out of the seasons they were trained on.**
`prediction.replay.trained-through.<model-id>` names the last season in a trained
model's training data. The packaged XGBoost artifact is trained on all of 2025, so
it is left out of the 2025 replay. It stays in for 2026, which it has never seen.
Weekly models (#135) will make it safe for its training seasons too.

**Seasons run newest first,** so the current season's Game History fills in first.
Games are marked `PENDING` (with their `replay` week) before the job starts, and the
page polls until they finish. `prediction.replay.enabled`
(`PREDICTION_REPLAY_ENABLED`) turns the replay off. It also needs orchestration and
snapshot publication.

## Consequences

- Game History shows a consensus pick, outcome, and model accuracy for every
  completed game with enough history. This is what #121 builds on.
- Python needs no changes, and replayed and live predictions share one result shape,
  one model list, and one consensus.
- **Runtime.** The replay sends one prediction request per game and model, and each
  model rebuilds its ratings from the snapshot on every call. Weeks get slower as
  history grows. On the real data both seasons took 530 seconds on a laptop, and the
  current season finished in about 4 minutes; see the
  [measured runtime](../architecture/season-replay.md#runtime). It
  runs alongside startup predictions, so the Games page's first predictions arrive a
  little more slowly while it runs. Cached weekly ratings (#120) would remove most of
  this cost.
- **Python memory.** Every as-of snapshot stays in Python's in-memory snapshot store
  until Python restarts: 36 for the two current seasons. Each is one season of games
  (about 1,700), so this is a few megabytes.
- **Restarts.** Replayed predictions are in memory and are recalculated on every
  backend restart (#59 would persist them). Rerunning the replay means restarting the
  backend. Python keeps the earlier snapshots under their old IDs; restarting Python
  too frees them.
- **Retrained XGBoost.** Whoever retrains the packaged artifact on later games must
  update `prediction.replay.trained-through.xgboost-v1`, or the replay will score it
  on games it has seen.
- **No carry-over between seasons.** Early weeks have little history, so week 2 games
  are often unavailable and early-season figures are noisier. Carrying ratings over
  from the previous season is out of scope.
- **Not tuned to each model.** The minimum-history rule applies to every model. A
  model that needs more history, such as XGBoost, still returns `NOT_FOUND` for some
  games and is left out of those games' consensus.
