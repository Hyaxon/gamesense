package com.ou.capstone.prediction.performance;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.ou.capstone.prediction.contract.PredictionMethod;

/**
 * One model's evaluated winner-pick accuracy for a season.
 *
 * <p>gamesEvaluated counts completed, untied games with a stored prediction from this model;
 * correct counts those where it picked the winner. tier is omitted when the model has fewer games
 * than the minimum for a label.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ModelPerformance(
    String modelId,
    String displayName,
    PredictionMethod method,
    int gamesEvaluated,
    int correct,
    double accuracy,
    AccuracyTier tier) {}
