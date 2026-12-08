package com.ou.capstone.prediction.results;

import static com.ou.capstone.prediction.results.PredictionResultFixtures.deterministic;
import static com.ou.capstone.prediction.results.PredictionResultFixtures.failure;
import static com.ou.capstone.prediction.results.PredictionResultFixtures.matchup;
import static com.ou.capstone.prediction.results.PredictionResultFixtures.result;
import static com.ou.capstone.prediction.results.PredictionResultFixtures.simulation;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import com.ou.capstone.prediction.contract.AggregatedPredictionOutcome;
import com.ou.capstone.prediction.contract.AggregationStrategy;
import com.ou.capstone.prediction.contract.Matchup;
import com.ou.capstone.prediction.contract.PredictionMethod;
import com.ou.capstone.prediction.orchestration.PredictionAggregator;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class GamePredictionsTest {
  private final Matchup matchup = matchup("home", "away");

  @Test
  void partialFailuresKeepSuccessfulModelsInOrder() {
    GamePredictions predictions =
        GamePredictions.from(
            result(
                "game",
                matchup,
                deterministic(matchup, "elo-v1", "Elo", PredictionMethod.ELO),
                failure("glicko2"),
                simulation(
                    matchup, "monte-carlo-v1", "Monte Carlo", PredictionMethod.MONTE_CARLO)));

    assertThat(predictions.state()).isEqualTo(PredictionState.AVAILABLE);
    assertThat(predictions.models())
        .extracting(ModelPrediction::modelId)
        .containsExactly("elo-v1", "monte-carlo-v1");
    ModelPrediction elo = predictions.models().get(0);
    assertThat(elo.displayName()).isEqualTo("Elo");
    assertThat(elo.prediction().method()).isEqualTo(PredictionMethod.ELO);
    assertThat(elo.prediction().predictedWinnerTeamId()).isEqualTo("home");
    assertThat(elo.simulation()).isNull();
    assertThat(predictions.models().get(1).simulation().trials()).isEqualTo(1000);
  }

  @Test
  void aggregateWeightsSuccessfulModelsAndSkipsFailures() {
    PredictionAggregator aggregator =
        new PredictionAggregator(Map.of("elo-v1", 1.0, "glicko2", 5.0, "xgboost-v1", 1.0));

    GamePredictions predictions =
        GamePredictions.from(
            result(
                "game",
                matchup,
                deterministic(matchup, "elo-v1", "Elo", PredictionMethod.ELO, "home", 0.7),
                failure("glicko2"),
                deterministic(
                    matchup,
                    "xgboost-v1",
                    "XGBoost",
                    PredictionMethod.MACHINE_LEARNING,
                    "away",
                    0.9)),
            aggregator);

    // The failed, heavily weighted Glicko-2 is ignored: home = (0.7 + 0.1) / 2 = 0.4.
    AggregatedPredictionOutcome aggregate = predictions.aggregate();
    assertThat(aggregate.aggregationStrategy()).isEqualTo(AggregationStrategy.WEIGHTED_AVERAGE);
    assertThat(aggregate.predictedWinnerTeamId()).isEqualTo("away");
    assertThat(aggregate.confidence()).isCloseTo(0.6, within(1e-9));
    assertThat(aggregate.contributingResultIds())
        .containsExactly("elo-v1-prediction", "xgboost-v1-prediction");
  }

  @Test
  void unweightedModelsDoNotChangeTheConsensus() {
    PredictionAggregator aggregator = new PredictionAggregator(Map.of("elo-v1", 1.0));

    GamePredictions predictions =
        GamePredictions.from(
            result(
                "game",
                matchup,
                deterministic(matchup, "elo-v1", "Elo", PredictionMethod.ELO, "home", 0.7),
                deterministic(
                    matchup, "coin-flip-v1", "Coin Flip", PredictionMethod.RANDOM, "away", 0.9)),
            aggregator);

    assertThat(predictions.models()).hasSize(2);
    assertThat(predictions.aggregate().predictedWinnerTeamId()).isEqualTo("home");
    assertThat(predictions.aggregate().confidence()).isCloseTo(0.7, within(1e-9));
    assertThat(predictions.aggregate().contributingResultIds())
        .containsExactly("elo-v1-prediction");
  }

  @Test
  void allFailedModelsHaveNoAggregate() {
    GamePredictions predictions =
        GamePredictions.from(
            result("game", matchup, failure("elo-v1")),
            new PredictionAggregator(Map.of("elo-v1", 1.0)));

    assertThat(predictions).isEqualTo(GamePredictions.unavailable());
    assertThat(predictions.aggregate()).isNull();
  }

  @Test
  void withoutAggregatorThereIsNoAggregate() {
    assertThat(
            GamePredictions.from(
                    result(
                        "game",
                        matchup,
                        deterministic(matchup, "elo-v1", "Elo", PredictionMethod.ELO)))
                .aggregate())
        .isNull();
  }

  @Test
  void onlyAvailablePredictionsContainAnAggregate() {
    AggregatedPredictionOutcome aggregate =
        new AggregatedPredictionOutcome(
            "aggregate",
            AggregationStrategy.WEIGHTED_AVERAGE,
            List.of("elo-v1-prediction"),
            "home",
            0.6,
            Instant.EPOCH);

    assertThatThrownBy(() -> new GamePredictions(PredictionState.UNAVAILABLE, List.of(), aggregate))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new GamePredictions(PredictionState.PENDING, List.of(), aggregate))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void allFailedModelsAreUnavailable() {
    GamePredictions predictions =
        GamePredictions.from(result("game", matchup, failure("elo-v1"), failure("glicko2")));

    assertThat(predictions).isEqualTo(GamePredictions.unavailable());
    assertThat(predictions.models()).isEmpty();
  }

  @Test
  void onlyAvailablePredictionsContainModels() {
    ModelPrediction elo =
        GamePredictions.from(
                result(
                    "game", matchup, deterministic(matchup, "elo-v1", "Elo", PredictionMethod.ELO)))
            .models()
            .get(0);

    assertThatThrownBy(() -> new GamePredictions(PredictionState.AVAILABLE, List.of()))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new GamePredictions(PredictionState.PENDING, List.of(elo)))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void replayedPredictionsKeepTheirResultsAndRecordTheirProvenance() {
    GamePredictions pregame =
        GamePredictions.from(
            result("game", matchup, deterministic(matchup, "elo-v1", "Elo", PredictionMethod.ELO)),
            new PredictionAggregator(Map.of("elo-v1", 1.0)));
    ReplayProvenance provenance =
        new ReplayProvenance(3, Instant.parse("2026-09-01T00:00:00Z"), "as-of-week-3");

    GamePredictions replayed = pregame.replayed(provenance);

    assertThat(pregame.fromReplay()).isFalse();
    assertThat(pregame.replay()).isNull();
    assertThat(replayed.fromReplay()).isTrue();
    assertThat(replayed.replay()).isEqualTo(provenance);
    assertThat(replayed.state()).isEqualTo(pregame.state());
    assertThat(replayed.models()).isEqualTo(pregame.models());
    assertThat(replayed.aggregate()).isEqualTo(pregame.aggregate());
    assertThat(GamePredictions.pending().replayed(provenance).state())
        .isEqualTo(PredictionState.PENDING);
  }

  @Test
  void replayProvenanceRequiresAWeekAndItsStart() {
    Instant asOf = Instant.parse("2026-09-01T00:00:00Z");
    assertThatThrownBy(() -> new ReplayProvenance(0, asOf, null))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new ReplayProvenance(1, null, null))
        .isInstanceOf(NullPointerException.class);
    assertThatThrownBy(() -> new ReplayProvenance(1, asOf, " "))
        .isInstanceOf(IllegalArgumentException.class);
    assertThat(new ReplayProvenance(1, asOf, null).dataSnapshotId()).isNull();
  }
}
