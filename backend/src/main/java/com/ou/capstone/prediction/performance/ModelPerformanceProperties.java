package com.ou.capstone.prediction.performance;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Accuracy label thresholds, read from "prediction.performance.*". A model is HIGH at or above
 * highThreshold, MEDIUM at or above mediumThreshold, and LOW below it. A model evaluated on fewer
 * than minGames games gets no label, because a handful of games says little about it. See
 * docs/decisions/2026-12-06-evaluated-model-accuracy.md.
 */
@ConfigurationProperties(prefix = "prediction.performance")
public record ModelPerformanceProperties(
    @DefaultValue("0.65") double highThreshold,
    @DefaultValue("0.58") double mediumThreshold,
    @DefaultValue("50") int minGames) {
  public ModelPerformanceProperties {
    if (!(0 <= mediumThreshold && mediumThreshold <= highThreshold && highThreshold <= 1)) {
      throw new IllegalArgumentException(
          "Accuracy thresholds must satisfy 0 <= medium-threshold <= high-threshold <= 1.");
    }
    if (minGames < 1) {
      throw new IllegalArgumentException("prediction.performance.min-games must be positive.");
    }
  }

  /** The label for an accuracy measured on the given number of games, or null for too few. */
  AccuracyTier tierFor(double accuracy, int games) {
    if (games < minGames) {
      return null;
    }
    if (accuracy >= highThreshold) {
      return AccuracyTier.HIGH;
    }
    return accuracy >= mediumThreshold ? AccuracyTier.MEDIUM : AccuracyTier.LOW;
  }
}
