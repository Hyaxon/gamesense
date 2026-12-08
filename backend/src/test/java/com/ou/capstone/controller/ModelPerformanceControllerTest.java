package com.ou.capstone.controller;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.SerializationFeature;
import com.ou.capstone.prediction.contract.PredictionMethod;
import com.ou.capstone.prediction.performance.AccuracyTier;
import com.ou.capstone.prediction.performance.ModelPerformance;
import com.ou.capstone.prediction.performance.ModelPerformanceReport;
import com.ou.capstone.prediction.performance.ModelPerformanceService;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.converter.json.Jackson2ObjectMapperBuilder;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ModelPerformanceControllerTest {
  private final ModelPerformanceService service = mock(ModelPerformanceService.class);
  // Match Spring Boot's JSON settings, which write timestamps as ISO-8601 strings.
  private final MockMvc mvc =
      MockMvcBuilders.standaloneSetup(new ModelPerformanceController(service))
          .setMessageConverters(
              new MappingJackson2HttpMessageConverter(
                  Jackson2ObjectMapperBuilder.json()
                      .featuresToDisable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
                      .build()))
          .build();

  @Test
  void returnsTheSeasonReport() throws Exception {
    when(service.evaluate(2026))
        .thenReturn(
            new ModelPerformanceReport(
                2026,
                ModelPerformanceReport.WINNER_ACCURACY,
                Instant.parse("2026-08-29T12:00:00Z"),
                Instant.parse("2026-11-28T12:00:00Z"),
                new ModelPerformanceReport.Thresholds(0.65, 0.58, 50),
                List.of(
                    new ModelPerformance(
                        "elo-v1", "Elo", PredictionMethod.ELO, 1395, 933, 0.669, AccuracyTier.HIGH),
                    new ModelPerformance(
                        "new-model", "New", PredictionMethod.HOME_GROWN, 3, 2, 0.667, null))));

    mvc.perform(get("/api/models/performance").param("season", "2026"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.season").value(2026))
        .andExpect(jsonPath("$.metric").value("WINNER_ACCURACY"))
        .andExpect(jsonPath("$.periodStart").value("2026-08-29T12:00:00Z"))
        .andExpect(jsonPath("$.periodEnd").value("2026-11-28T12:00:00Z"))
        .andExpect(jsonPath("$.thresholds.high").value(0.65))
        .andExpect(jsonPath("$.thresholds.medium").value(0.58))
        .andExpect(jsonPath("$.thresholds.minGames").value(50))
        .andExpect(jsonPath("$.models[0].modelId").value("elo-v1"))
        .andExpect(jsonPath("$.models[0].displayName").value("Elo"))
        .andExpect(jsonPath("$.models[0].method").value("ELO"))
        .andExpect(jsonPath("$.models[0].gamesEvaluated").value(1395))
        .andExpect(jsonPath("$.models[0].correct").value(933))
        .andExpect(jsonPath("$.models[0].accuracy").value(0.669))
        .andExpect(jsonPath("$.models[0].tier").value("HIGH"))
        .andExpect(jsonPath("$.models[1].tier").doesNotExist());
  }

  @Test
  void requiresAPositiveSeason() throws Exception {
    mvc.perform(get("/api/models/performance")).andExpect(status().isBadRequest());
    mvc.perform(get("/api/models/performance").param("season", "0"))
        .andExpect(status().isBadRequest());
    mvc.perform(get("/api/models/performance").param("season", "abc"))
        .andExpect(status().isBadRequest());
    verify(service, never()).evaluate(0);
  }
}
