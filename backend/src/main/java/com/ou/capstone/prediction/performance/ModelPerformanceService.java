package com.ou.capstone.prediction.performance;

import com.ou.capstone.data.CanonicalDataProvider;
import com.ou.capstone.domain.Game;
import com.ou.capstone.domain.GameStatus;
import com.ou.capstone.prediction.results.GamePredictions;
import com.ou.capstone.prediction.results.ModelPrediction;
import com.ou.capstone.prediction.results.PredictionResultStore;
import com.ou.capstone.prediction.results.PredictionState;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

/**
 * Evaluates each model's winner-pick accuracy from the predictions stored for a season's completed
 * games (#121).
 *
 * <p>Those predictions were made before kickoff or by the season replay (#138), which uses only
 * results from earlier weeks, so no model is scored on a game it has seen. A game counts for a
 * model when it is FINAL, has a winner (ties are left out), and has an AVAILABLE prediction from
 * that model. This is the same rule as Game History's model performance cards, so the two always
 * agree. Accuracy is calculated on each request from the in-memory store, so it rises as the replay
 * and later results add games.
 */
@Service
public class ModelPerformanceService {
  private final CanonicalDataProvider dataProvider;
  private final PredictionResultStore results;
  private final ModelPerformanceProperties properties;

  public ModelPerformanceService(
      CanonicalDataProvider dataProvider,
      PredictionResultStore results,
      ModelPerformanceProperties properties) {
    this.dataProvider = dataProvider;
    this.results = results;
    this.properties = properties;
  }

  /** Evaluates every model with a stored prediction for the season, in first-seen order. */
  public ModelPerformanceReport evaluate(int season) {
    Map<String, Tally> tallies = new LinkedHashMap<>();
    Instant periodStart = null;
    Instant periodEnd = null;
    for (Game game : dataProvider.findGames(season)) {
      if (game.status() != GameStatus.FINAL || game.winnerTeamId() == null) {
        continue;
      }
      GamePredictions predictions = results.find(game.id()).orElse(null);
      if (predictions == null || predictions.state() != PredictionState.AVAILABLE) {
        continue;
      }
      for (ModelPrediction model : predictions.models()) {
        tallies
            .computeIfAbsent(model.modelId(), id -> new Tally(model))
            .add(game.winnerTeamId().equals(model.prediction().predictedWinnerTeamId()));
      }
      if (game.scheduledAt() != null) {
        periodStart = earlier(periodStart, game.scheduledAt());
        periodEnd = later(periodEnd, game.scheduledAt());
      }
    }
    List<ModelPerformance> models = new ArrayList<>();
    for (Tally tally : tallies.values()) {
      double accuracy = (double) tally.correct / tally.games;
      models.add(
          new ModelPerformance(
              tally.first.modelId(),
              tally.first.displayName(),
              tally.first.prediction().method(),
              tally.games,
              tally.correct,
              accuracy,
              properties.tierFor(accuracy, tally.games)));
    }
    return new ModelPerformanceReport(
        season,
        ModelPerformanceReport.WINNER_ACCURACY,
        periodStart,
        periodEnd,
        new ModelPerformanceReport.Thresholds(
            properties.highThreshold(), properties.mediumThreshold(), properties.minGames()),
        models);
  }

  private static Instant earlier(Instant current, Instant candidate) {
    return current == null || candidate.isBefore(current) ? candidate : current;
  }

  private static Instant later(Instant current, Instant candidate) {
    return current == null || candidate.isAfter(current) ? candidate : current;
  }

  // Counts one model's games; the first prediction seen supplies its name and method.
  private static final class Tally {
    private final ModelPrediction first;
    private int games;
    private int correct;

    private Tally(ModelPrediction first) {
      this.first = first;
    }

    private void add(boolean pickedWinner) {
      games++;
      if (pickedWinner) {
        correct++;
      }
    }
  }
}
