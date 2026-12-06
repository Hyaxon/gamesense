package com.ou.capstone.prediction.results;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.ou.capstone.prediction.contract.AggregatedPredictionOutcome;
import com.ou.capstone.prediction.contract.AggregationStrategy;
import com.ou.capstone.prediction.orchestration.ModelExecutionOutcome;
import com.ou.capstone.prediction.orchestration.PredictionAggregator;
import com.ou.capstone.prediction.orchestration.PredictionOrchestrationResult;
import java.util.List;
import java.util.Objects;

/**
 * Stored predictions for one game, embedded in its GameResponse.
 *
 * <p>Only successful model results are kept, so a failed model does not hide the others. A game is
 * AVAILABLE when at least one model succeeded and UNAVAILABLE when none did. The aggregate is the
 * consensus of the successful models. It is present only for AVAILABLE games and stays with the
 * game after it becomes FINAL, so Game History can score the pregame pick.
 *
 * <p>replay is present only for predictions the season replay made after the game was played, using
 * only games from earlier weeks. Predictions made before kickoff have no replay.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record GamePredictions(
    PredictionState state,
    List<ModelPrediction> models,
    AggregatedPredictionOutcome aggregate,
    ReplayProvenance replay) {
  /** Games use the configured model weights; see the consensus weights ADR. */
  static final AggregationStrategy CONSENSUS_STRATEGY = AggregationStrategy.WEIGHTED_AVERAGE;

  public GamePredictions {
    Objects.requireNonNull(state, "state");
    models = List.copyOf(models);
    if ((state == PredictionState.AVAILABLE) == models.isEmpty()) {
      throw new IllegalArgumentException("Only available predictions contain model results.");
    }
    if (aggregate != null && state != PredictionState.AVAILABLE) {
      throw new IllegalArgumentException("Only available predictions contain an aggregate.");
    }
  }

  public GamePredictions(
      PredictionState state, List<ModelPrediction> models, AggregatedPredictionOutcome aggregate) {
    this(state, models, aggregate, null);
  }

  public GamePredictions(PredictionState state, List<ModelPrediction> models) {
    this(state, models, null, null);
  }

  public static GamePredictions pending() {
    return new GamePredictions(PredictionState.PENDING, List.of());
  }

  public static GamePredictions unavailable() {
    return new GamePredictions(PredictionState.UNAVAILABLE, List.of());
  }

  /** Keeps the successful results in execution order and drops failures, without an aggregate. */
  public static GamePredictions from(PredictionOrchestrationResult result) {
    return from(result, null);
  }

  /**
   * Keeps the successful results in execution order and adds their weighted consensus. The
   * aggregate is omitted when the aggregator is null or no model succeeded.
   */
  public static GamePredictions from(
      PredictionOrchestrationResult result, PredictionAggregator aggregator) {
    List<ModelPrediction> models =
        result.outcomes().stream()
            .filter(ModelExecutionOutcome.Success.class::isInstance)
            .map(ModelExecutionOutcome.Success.class::cast)
            .map(
                success ->
                    new ModelPrediction(
                        success.modelId(),
                        success.result().model().displayName(),
                        success.result().prediction(),
                        success.result().simulation()))
            .toList();
    if (models.isEmpty()) {
      return unavailable();
    }
    AggregatedPredictionOutcome aggregate =
        aggregator == null ? null : aggregator.aggregate(result, CONSENSUS_STRATEGY).orElse(null);
    return new GamePredictions(PredictionState.AVAILABLE, models, aggregate);
  }

  /** The same predictions, marked as produced by the season replay. */
  public GamePredictions replayed(ReplayProvenance provenance) {
    return new GamePredictions(
        state, models, aggregate, Objects.requireNonNull(provenance, "provenance"));
  }

  /** True for predictions the season replay made; false for those made before kickoff. */
  public boolean fromReplay() {
    return replay != null;
  }
}
