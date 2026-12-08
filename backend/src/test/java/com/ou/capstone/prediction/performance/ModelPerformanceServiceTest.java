package com.ou.capstone.prediction.performance;

import static com.ou.capstone.prediction.results.PredictionResultFixtures.deterministic;
import static com.ou.capstone.prediction.results.PredictionResultFixtures.matchup;
import static com.ou.capstone.prediction.results.PredictionResultFixtures.result;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.ou.capstone.data.InMemoryCanonicalDataStore;
import com.ou.capstone.domain.Game;
import com.ou.capstone.domain.GameStatus;
import com.ou.capstone.prediction.contract.Matchup;
import com.ou.capstone.prediction.contract.PredictionMethod;
import com.ou.capstone.prediction.results.GamePredictions;
import com.ou.capstone.prediction.results.InMemoryPredictionResultStore;
import com.ou.capstone.prediction.results.ReplayProvenance;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;

class ModelPerformanceServiceTest {
  private static final Matchup MATCHUP = matchup("home", "away");
  private final InMemoryCanonicalDataStore data =
      new InMemoryCanonicalDataStore(
          Clock.fixed(Instant.parse("2026-12-01T00:00:00Z"), ZoneOffset.UTC));
  private final InMemoryPredictionResultStore results = new InMemoryPredictionResultStore();

  private ModelPerformanceService service(int minGames) {
    return new ModelPerformanceService(
        data, results, new ModelPerformanceProperties(0.65, 0.58, minGames));
  }

  private static Game game(String id, String day, GameStatus status, String winner) {
    boolean played = status == GameStatus.FINAL;
    return new Game(
        id,
        null,
        2026,
        null,
        "home",
        "away",
        null,
        false,
        Instant.parse(day + "T12:00:00Z"),
        status,
        played ? 14 : null,
        played ? ("home".equals(winner) ? 7 : winner == null ? 14 : 21) : null,
        winner);
  }

  // Elo picks eloPick and Glicko-2 picks the home team in every game.
  private void predict(String gameId, String eloPick) {
    results.save(
        gameId,
        GamePredictions.from(
            result(
                gameId,
                MATCHUP,
                deterministic(MATCHUP, "elo-v1", "Elo", PredictionMethod.ELO, eloPick, 0.6),
                deterministic(
                    MATCHUP, "glicko2", "Glicko-2", PredictionMethod.GLICKO2, "home", 0.6))));
  }

  @Test
  void countsCorrectWinnerPicksForCompletedGames() {
    data.load(
        List.of(),
        List.of(
            game("g1", "2026-09-05", GameStatus.FINAL, "home"),
            game("g2", "2026-09-12", GameStatus.FINAL, "away"),
            game("g3", "2026-09-19", GameStatus.FINAL, "home")));
    predict("g1", "home");
    predict("g2", "away");
    predict("g3", "away");

    ModelPerformanceReport report = service(1).evaluate(2026);

    assertThat(report.season()).isEqualTo(2026);
    assertThat(report.metric()).isEqualTo("WINNER_ACCURACY");
    assertThat(report.periodStart()).isEqualTo(Instant.parse("2026-09-05T12:00:00Z"));
    assertThat(report.periodEnd()).isEqualTo(Instant.parse("2026-09-19T12:00:00Z"));
    assertThat(report.thresholds()).isEqualTo(new ModelPerformanceReport.Thresholds(0.65, 0.58, 1));
    assertThat(report.models())
        .containsExactly(
            new ModelPerformance(
                "elo-v1", "Elo", PredictionMethod.ELO, 3, 2, 2.0 / 3, AccuracyTier.HIGH),
            new ModelPerformance(
                "glicko2", "Glicko-2", PredictionMethod.GLICKO2, 3, 2, 2.0 / 3, AccuracyTier.HIGH));
  }

  @Test
  void replayedPredictionsCountLikePregameOnes() {
    data.load(List.of(), List.of(game("g1", "2026-09-05", GameStatus.FINAL, "away")));
    predict("g1", "away");
    results.save(
        "g1",
        results
            .find("g1")
            .orElseThrow()
            .replayed(new ReplayProvenance(2, Instant.parse("2026-09-01T00:00:00Z"), "as-of")));

    assertThat(service(1).evaluate(2026).models())
        .extracting(ModelPerformance::modelId, ModelPerformance::correct)
        .containsExactly(tuple("elo-v1", 1), tuple("glicko2", 0));
  }

  @Test
  void leavesOutTiesUnfinishedGamesAndGamesWithoutPredictions() {
    data.load(
        List.of(),
        List.of(
            game("tie", "2026-09-05", GameStatus.FINAL, null),
            game("scheduled", "2026-12-12", GameStatus.SCHEDULED, null),
            game("unpredicted", "2026-09-12", GameStatus.FINAL, "home"),
            game("unavailable", "2026-09-19", GameStatus.FINAL, "home"),
            game("counted", "2026-09-26", GameStatus.FINAL, "home")));
    predict("tie", "home");
    predict("scheduled", "home");
    results.save("unavailable", GamePredictions.unavailable());
    predict("counted", "home");

    ModelPerformanceReport report = service(1).evaluate(2026);

    assertThat(report.models()).allSatisfy(model -> assertThat(model.gamesEvaluated()).isOne());
    assertThat(report.periodStart()).isEqualTo(report.periodEnd());
  }

  @Test
  void modelsWithTooFewGamesHaveNoTier() {
    data.load(List.of(), List.of(game("g1", "2026-09-05", GameStatus.FINAL, "home")));
    predict("g1", "home");

    assertThat(service(2).evaluate(2026).models())
        .allSatisfy(
            model -> {
              assertThat(model.tier()).isNull();
              assertThat(model.accuracy()).isEqualTo(1.0);
            });
  }

  @Test
  void seasonWithoutEvaluatedGamesHasNoModelsOrPeriod() {
    ModelPerformanceReport report = service(1).evaluate(2024);

    assertThat(report.models()).isEmpty();
    assertThat(report.periodStart()).isNull();
    assertThat(report.periodEnd()).isNull();
  }

  @Test
  void tiersFollowTheThresholds() {
    ModelPerformanceProperties properties = new ModelPerformanceProperties(0.65, 0.58, 50);

    assertThat(properties.tierFor(0.65, 50)).isEqualTo(AccuracyTier.HIGH);
    assertThat(properties.tierFor(0.6499, 50)).isEqualTo(AccuracyTier.MEDIUM);
    assertThat(properties.tierFor(0.58, 50)).isEqualTo(AccuracyTier.MEDIUM);
    assertThat(properties.tierFor(0.5799, 50)).isEqualTo(AccuracyTier.LOW);
    assertThat(properties.tierFor(0.9, 49)).isNull();
  }

  @Test
  void rejectsInconsistentThresholds() {
    assertThatThrownBy(() -> new ModelPerformanceProperties(0.5, 0.6, 50))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new ModelPerformanceProperties(1.1, 0.6, 50))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new ModelPerformanceProperties(0.65, -0.1, 50))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new ModelPerformanceProperties(0.65, 0.58, 0))
        .isInstanceOf(IllegalArgumentException.class);
  }
}
