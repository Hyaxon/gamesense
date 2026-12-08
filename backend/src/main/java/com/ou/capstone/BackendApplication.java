package com.ou.capstone;

import com.ou.capstone.datasource.DataSourceException;
import com.ou.capstone.domain.Game;
import com.ou.capstone.ingestion.currentseason.CurrentSeasonIngestionService;
import com.ou.capstone.ingestion.historical.HistoricalIngestionService;
import com.ou.capstone.prediction.replay.SeasonReplayService;
import com.ou.capstone.prediction.results.StartupPredictionService;
import com.ou.capstone.prediction.snapshot.SnapshotPublicationService;
import java.io.IOException;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.core.io.Resource;

/**
 * Starts the backend web server and loads game data through a Spring startup callback. Uses
 * ApplicationRunner so ingestion runs after Spring has created and wired the services.
 */
@SpringBootApplication
public class BackendApplication implements ApplicationRunner {
  private static final Logger LOGGER = LoggerFactory.getLogger(BackendApplication.class);
  private final SnapshotPublicationService snapshotPublicationService;
  private final StartupPredictionService startupPredictionService;
  private final SeasonReplayService seasonReplayService;
  private final CurrentSeasonIngestionService currentSeasonIngestionService;
  private final HistoricalIngestionService historicalIngestionService;
  private final boolean ingestionEnabled;
  private final Resource historicalData;

  public BackendApplication(
      CurrentSeasonIngestionService currentSeasonIngestionService,
      HistoricalIngestionService historicalIngestionService,
      SnapshotPublicationService snapshotPublicationService,
      StartupPredictionService startupPredictionService,
      SeasonReplayService seasonReplayService,
      @Value("${gamesense.ingestion.enabled:true}") boolean ingestionEnabled,
      @Value("${gamesense.ingestion.historical-location:classpath:historical/Schedule-2025.json}")
          Resource historicalData) {
    this.snapshotPublicationService = snapshotPublicationService;
    this.startupPredictionService = startupPredictionService;
    this.seasonReplayService = seasonReplayService;
    this.currentSeasonIngestionService = currentSeasonIngestionService;
    this.historicalIngestionService = historicalIngestionService;
    this.ingestionEnabled = ingestionEnabled;
    this.historicalData = historicalData;
  }

  /**
   * Loads the live current season, then the 2025 historical file into the shared in-memory store.
   * Reloads on every startup because the in-memory store does not survive a process restart. The
   * historical resource defaults to the packaged dataset, independent of working directory. If the
   * live feed is unavailable, startup continues with historical data; historical load failures
   * still fail startup. Snapshot publication follows successful ingestion but is best-effort, so
   * prediction-service availability does not determine whether game endpoints can start. Startup
   * predictions then run in the background for each live season's scheduled games, and the season
   * replay gives every loaded season's completed games their pregame predictions, also in the
   * background.
   *
   * @throws IOException if the historical file cannot be read
   */
  @Override
  public void run(ApplicationArguments args) throws IOException {
    // Allow context tests to start without network access or local historical files.
    if (!ingestionEnabled) {
      return;
    }
    List<Integer> currentSeasons;
    try {
      currentSeasons =
          currentSeasonIngestionService.loadCurrentSeason().games().stream()
              .map(Game::season)
              .distinct()
              .toList();
    } catch (DataSourceException error) {
      LOGGER.warn("Current-season feed unavailable; continuing with historical data.", error);
      currentSeasons = List.of();
    }

    try (var input = historicalData.getInputStream()) {
      historicalIngestionService.loadStream(input);
    }
    // Use the live feed's seasons rather than the calendar year (a season can cross New Year).
    // Historical-only seasons are loaded for browsing, but are not published by this flow.
    for (int season : currentSeasons) {
      try {
        snapshotPublicationService.publishSeason(season);
      } catch (Exception error) {
        // Keep this boundary outside ingestion: malformed snapshots, rejections, and network
        // failures should disable predictions for missing data, not stop game browsing.
        LOGGER.warn(
            "Snapshot publication failed for season {}; backend will continue serving games.",
            season,
            error);
      }
      // Runs in the background; a failed publication leaves those games unavailable, not missing.
      startupPredictionService.start(season);
    }
    // Publishes its own as-of snapshots, so it does not depend on the publications above.
    seasonReplayService.start();
  }

  // Starts Spring, which invokes the ApplicationRunner callback as part of startup.
  public static void main(String[] args) {
    SpringApplication.run(BackendApplication.class, args);
  }
}
