# Season Replay

The season replay gives completed games the prediction they would have had before
kickoff, so Game History can score pregame picks and model accuracy. It replays each
loaded season one week at a time. Every game is predicted with only the results from
earlier weeks. The reasons for this design are in the
[decision record](../decisions/2026-12-04-season-replay.md).

The code is in `backend/src/main/java/com/ou/capstone/prediction/replay/`, with the
week definition in `domain/SeasonWeeks.java`.

## Flow

```text
startup ingestion
  └─ SeasonReplayService.start()               (after startup predictions are queued)
       ├─ for each season, newest first:
       │    group FINAL games without predictions by week
       │    store them as PENDING, with replay.asOfWeek
       └─ background thread "season-replay", for each week N:
            PredictionSnapshotBuilder.buildAsOf(season, start of week N)
              games before week N keep their results
              later games are sent as SCHEDULED with no scores
            PythonPredictionClient.publishSnapshot(...)   → as-of snapshot ID
            for each game in week N:
              both teams have ≥ min-team-games results?  no → UNAVAILABLE
              PredictionOrchestrator.predictGame(game, as-of snapshot, replayable models)
              GamePredictions.from(result, consensus).replayed(provenance)
              PredictionResultStore.saveReplayed(...)    never replaces a pregame prediction
```

The Games API returns replayed predictions in the same `predictions` field as live
ones. The only difference is the `replay` object:

```json
"predictions": {
  "state": "AVAILABLE",
  "models": [ ... ],
  "aggregate": { ... },
  "replay": {
    "asOfWeek": 6,
    "asOf": "2026-09-29T00:00:00Z",
    "dataSnapshotId": "season-2026-7f1c..."
  }
}
```

## Weeks

| Rule | Value |
| --- | --- |
| Week boundaries | Tuesday 00:00 UTC to the end of Monday |
| Week 1 | The week containing the season's first game |
| Later weeks | Counted from week 1, including weeks without games |
| Game day | The UTC date of `scheduledAt` (ingestion stores noon UTC of the game day) |

In 2025, week 1 starts Tuesday 2025-08-19, Labor Day (Monday 2025-09-01) is in
week 2, and the last bowl game (2026-01-19) is in week 22.

## No future data

- A week N game sees only `FINAL` games scheduled before week N began. Games earlier
  in the same week are hidden too.
- Later games stay in the as-of snapshot as `SCHEDULED` with no scores, so every team
  of the season is available but contributes no later results.
- A model listed in `prediction.replay.trained-through` is left out of every season
  up to and including its last training season.
- The replay does not carry history between seasons.

Tests check each of these rules: `SeasonReplayServiceTest` checks each week's
snapshot contents and which snapshot each game used, and
`PredictionSnapshotBuilderTest` checks that changing a later game's result leaves an
earlier week's snapshot unchanged.

## Storage rules

| Situation | Result |
| --- | --- |
| Completed game with no predictions | Marked `PENDING`, then replayed |
| Game already predicted before kickoff | Skipped; never replaced |
| Game already replayed | Skipped; its week is not published again |
| Team with fewer than `min-team-games` earlier results | `UNAVAILABLE`, no model runs |
| As-of snapshot rejected or Python unreachable | That week's games `UNAVAILABLE` without `dataSnapshotId`; later weeks continue |
| Backend shutdown | Remaining games stay `PENDING` |

## Configuration

| Property | Environment variable | Default | Meaning |
| --- | --- | --- | --- |
| `prediction.replay.enabled` | `PREDICTION_REPLAY_ENABLED` | `true` | Run the replay after startup ingestion |
| `prediction.replay.min-team-games` | `PREDICTION_REPLAY_MIN_TEAM_GAMES` | `1` | Earlier results each team needs |
| `prediction.replay.trained-through.<model-id>` | | `xgboost-v1=2025` | Last season in a trained model's training data |

The replay also needs `prediction.orchestration.enabled` and
`prediction.snapshot.publish.enabled`. Without either, it logs that it is disabled
and completed games have no `predictions` field.

## Runtime

Measured on 2026-12-04 on a laptop (Apple Silicon), with the Python service and the
backend on the same machine and the default six models (Monte Carlo at 10,000 trials):

| Season | Weeks | Completed games | Available | Unavailable | Time |
| --- | --- | --- | --- | --- | --- |
| 2026 (live feed) | 14 | 1,539 | 1,376 | 163 | about 4 minutes |
| 2025 (historical file) | 22 | 1,625 | 1,475 | 150 | about 5 minutes |
| **Total** | 36 | 3,164 | 2,851 | 313 | 530 s |

Weeks get slower as history grows, from under a second in week 1 to 38 seconds for a
full late-season week, because every model call rebuilds ratings from the snapshot.
Almost all unavailable games are in weeks 1 and 2, before both teams have played. The
backend starts in about a second and serves games throughout. On a 2-vCPU host expect
it to take longer, but the current season always finishes first.

Winner-pick accuracy of the replayed predictions from that run (ties left out):

| Model | 2026 | 2025 |
| --- | --- | --- |
| Consensus | 0.656 | 0.704 |
| Elo | 0.666 | 0.681 |
| Glicko-2 | 0.627 | 0.691 |
| Bradley-Terry | 0.634 | 0.690 |
| Monte Carlo | 0.656 | 0.695 |
| XGBoost | 0.655 | left out (trained on 2025) |
| Coin flip | 0.518 | 0.507 |

The 2025 figures are close to the leakage-safe backtest in the
[consensus weights ADR](../decisions/2026-12-03-mvp-consensus-weights.md), which is
a useful sign that the replay is not leaking results.

## Rerunning a replay

Replayed predictions are kept in memory, so restarting the backend reruns the replay.
Python keeps every as-of snapshot until it restarts, so restart Python as well when
you rerun it many times. To test the replay on its own, start the backend with
`PREDICTION_STARTUP_ENABLED=false`. To start without it, set
`PREDICTION_REPLAY_ENABLED=false`.

Progress is logged once a week, for example:

```text
Replayed season 2026 week 5: 120 of 120 games available in 10996 ms.
Season replay complete: 2851 of 3164 completed games available, in 36 weeks, after 530 s.
```
