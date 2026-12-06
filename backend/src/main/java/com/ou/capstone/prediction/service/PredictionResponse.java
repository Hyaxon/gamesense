package com.ou.capstone.prediction.service;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.ou.capstone.prediction.contract.AggregatedPredictionOutcome;
import com.ou.capstone.prediction.contract.ErrorCode;
import com.ou.capstone.prediction.contract.Matchup;
import com.ou.capstone.prediction.contract.PredictionMethod;
import com.ou.capstone.prediction.contract.SimulationOutcome;
import com.ou.capstone.prediction.contract.SinglePredictionResult;
import java.util.List;

/**
 * Frontend response matching prediction-response.schema.json. Custom matchups never include a
 * gameId, so this record has no gameId field. The aggregate combines only the successful
 * predictions.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PredictionResponse(
    Matchup matchup,
    List<SinglePredictionResult> predictions,
    List<SimulationOutcome> simulations,
    AggregatedPredictionOutcome aggregate,
    List<FailedExecution> failures) {

  /**
   * A failed execution. Its code and message match the error returned when every execution fails.
   */
  public record FailedExecution(PredictionMethod method, ErrorCode code, String message) {}
}
