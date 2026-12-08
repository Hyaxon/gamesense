package com.ou.capstone.prediction.performance;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.List;

/**
 * Evaluated accuracy of every model with stored predictions for a season's completed games.
 *
 * <p>metric is always WINNER_ACCURACY: correct winner picks divided by games evaluated. The
 * evaluation period runs from the first to the last evaluated game and is omitted when no game was
 * evaluated. thresholds are the settings used to assign each tier.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ModelPerformanceReport(
    int season,
    String metric,
    Instant periodStart,
    Instant periodEnd,
    Thresholds thresholds,
    List<ModelPerformance> models) {
  public static final String WINNER_ACCURACY = "WINNER_ACCURACY";

  public ModelPerformanceReport {
    models = List.copyOf(models);
  }

  /** The label boundaries the tiers were assigned with. */
  public record Thresholds(double high, double medium, int minGames) {}
}
