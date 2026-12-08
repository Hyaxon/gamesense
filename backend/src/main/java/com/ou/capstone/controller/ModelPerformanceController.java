package com.ou.capstone.controller;

import com.ou.capstone.prediction.performance.ModelPerformanceReport;
import com.ou.capstone.prediction.performance.ModelPerformanceService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes each model's evaluated accuracy for a season, for the Game Breakdown's accuracy badges
 * (#121). Reads stored predictions only; it never runs a model.
 */
@RestController
@RequestMapping("/api/models")
public class ModelPerformanceController {
  private final ModelPerformanceService performance;

  public ModelPerformanceController(ModelPerformanceService performance) {
    this.performance = performance;
  }

  // example usage: GET /api/models/performance?season=2026
  // A season without evaluated games returns an empty models list.
  @GetMapping("/performance")
  public ResponseEntity<ModelPerformanceReport> getPerformance(@RequestParam("season") int season) {
    if (season < 1) {
      return ResponseEntity.badRequest().build();
    }
    return ResponseEntity.ok(performance.evaluate(season));
  }
}
