package com.ou.capstone.prediction.replay;

import com.ou.capstone.data.CanonicalDataProvider;
import com.ou.capstone.data.PredictionSnapshot;
import com.ou.capstone.domain.Game;
import com.ou.capstone.domain.GameStatus;
import com.ou.capstone.domain.SeasonWeeks;
import com.ou.capstone.prediction.client.PredictionTransportException;
import com.ou.capstone.prediction.client.PythonPredictionClient;
import com.ou.capstone.prediction.orchestration.ModelSelection;
import com.ou.capstone.prediction.orchestration.PredictionAggregator;
import com.ou.capstone.prediction.orchestration.PredictionOrchestrator;
import com.ou.capstone.prediction.results.GamePredictions;
import com.ou.capstone.prediction.results.PredictionResultStore;
import com.ou.capstone.prediction.results.PredictionState;
import com.ou.capstone.prediction.results.ReplayProvenance;
import com.ou.capstone.prediction.snapshot.PredictionSnapshotBuilder;
import com.ou.capstone.prediction.snapshot.SnapshotPublishRequest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Replays each loaded season week by week to give completed games the prediction they would have
 * had before kickoff (#138).
 *
 * <p>For week N of a season, the replay publishes an as-of snapshot to Python that holds only the
 * results of games played before week N began, then predicts every completed week N game against it
 * with the configured models. Predictions are stored with {@link ReplayProvenance}, which marks
 * them as replayed and records the week and snapshot. A replay never replaces a prediction made
 * before kickoff, and games that already have stored predictions are skipped, so a week with
 * nothing left to predict publishes nothing.
 *
 * <p>Each game needs {@link SeasonReplayProperties#minTeamGames()} earlier results per team;
 * otherwise it is stored as UNAVAILABLE rather than guessed. Trained models are left out of seasons
 * their training data includes (see {@link SeasonReplayProperties#trainedThrough()}).
 *
 * <p>Seasons run newest first, so the current season's Game History fills in first. Games to replay
 * are marked PENDING before the job starts. The work runs on one background thread, so startup and
 * game retrieval never wait on it. Nothing runs when the replay, snapshot publication, or
 * orchestration is disabled.
 */
@Component
public class SeasonReplayService implements DisposableBean {
  private static final Logger LOGGER = LoggerFactory.getLogger(SeasonReplayService.class);
  private final ObjectProvider<PredictionOrchestrator> orchestrator;
  private final ObjectProvider<PredictionAggregator> aggregator;
  private final CanonicalDataProvider dataProvider;
  private final PredictionResultStore results;
  private final PredictionSnapshotBuilder snapshotBuilder;
  private final PythonPredictionClient client;
  private final SeasonReplayProperties properties;
  private final boolean publishEnabled;
  private final ExecutorService executor;

  /** One week of one season, with the completed games the replay will predict. */
  record ReplayWeek(int season, int week, Instant asOf, List<String> gameIds) {}

  @Autowired
  public SeasonReplayService(
      ObjectProvider<PredictionOrchestrator> orchestrator,
      ObjectProvider<PredictionAggregator> aggregator,
      CanonicalDataProvider dataProvider,
      PredictionResultStore results,
      PredictionSnapshotBuilder snapshotBuilder,
      PythonPredictionClient client,
      SeasonReplayProperties properties,
      @Value("${prediction.snapshot.publish.enabled:true}") boolean publishEnabled) {
    this(
        orchestrator,
        aggregator,
        dataProvider,
        results,
        snapshotBuilder,
        client,
        properties,
        publishEnabled,
        Executors.newSingleThreadExecutor(
            task -> {
              Thread thread = new Thread(task, "season-replay");
              // Do not keep the JVM alive for an unfinished replay on shutdown.
              thread.setDaemon(true);
              return thread;
            }));
  }

  SeasonReplayService(
      ObjectProvider<PredictionOrchestrator> orchestrator,
      ObjectProvider<PredictionAggregator> aggregator,
      CanonicalDataProvider dataProvider,
      PredictionResultStore results,
      PredictionSnapshotBuilder snapshotBuilder,
      PythonPredictionClient client,
      SeasonReplayProperties properties,
      boolean publishEnabled,
      ExecutorService executor) {
    this.orchestrator = orchestrator;
    this.aggregator = aggregator;
    this.dataProvider = dataProvider;
    this.results = results;
    this.snapshotBuilder = snapshotBuilder;
    this.client = client;
    this.properties = properties;
    this.publishEnabled = publishEnabled;
    this.executor = executor;
  }

  /**
   * Marks every completed game without stored predictions as pending and starts replaying the
   * loaded seasons in the background.
   *
   * @return the background job, or empty when the replay cannot run
   */
  public Optional<Future<?>> start() {
    PredictionOrchestrator predictor = orchestrator.getIfAvailable();
    if (!properties.enabled() || !publishEnabled || predictor == null) {
      LOGGER.info(
          "Season replay is disabled; completed games carry no replayed predictions. It needs"
              + " prediction.replay.enabled, snapshot publication, and orchestration.");
      return Optional.empty();
    }
    List<ReplayWeek> weeks =
        dataProvider.findAllGames().stream()
            .map(Game::season)
            .distinct()
            .sorted(Comparator.reverseOrder())
            .flatMap(season -> plan(season).stream())
            .toList();
    PredictionAggregator consensus = aggregator.getIfAvailable();
    return Optional.of(executor.submit(() -> replay(predictor, consensus, weeks)));
  }

  // Groups the season's completed games by week and marks those without predictions as pending.
  // Games that already have predictions, made before kickoff or by an earlier replay, are skipped.
  private List<ReplayWeek> plan(int season) {
    List<Game> games = dataProvider.findGames(season);
    SeasonWeeks weeks = SeasonWeeks.of(games).orElse(null);
    if (weeks == null) {
      return List.of();
    }
    Map<Integer, List<String>> gameIdsByWeek = new TreeMap<>();
    for (Game game : games) {
      if (game.status() != GameStatus.FINAL
          || game.scheduledAt() == null
          || results.find(game.id()).isPresent()) {
        continue;
      }
      int week = weeks.weekOf(game.scheduledAt());
      ReplayProvenance pending = new ReplayProvenance(week, weeks.start(week), null);
      if (results.saveReplayed(game.id(), GamePredictions.pending().replayed(pending))) {
        gameIdsByWeek.computeIfAbsent(week, ignored -> new ArrayList<>()).add(game.id());
      }
    }
    return gameIdsByWeek.entrySet().stream()
        .map(
            entry ->
                new ReplayWeek(
                    season, entry.getKey(), weeks.start(entry.getKey()), entry.getValue()))
        .toList();
  }

  private void replay(
      PredictionOrchestrator predictor, PredictionAggregator consensus, List<ReplayWeek> weeks) {
    long started = System.nanoTime();
    int games = 0;
    int available = 0;
    for (ReplayWeek week : weeks) {
      Optional<Integer> weekAvailable = replayWeek(predictor, consensus, week);
      if (weekAvailable.isEmpty()) {
        // Shutdown: leave the remaining games pending rather than reporting them as failed.
        Thread.currentThread().interrupt();
        LOGGER.info("Season replay stopped by shutdown.");
        return;
      }
      games += week.gameIds().size();
      available += weekAvailable.get();
    }
    LOGGER.info(
        "Season replay complete: {} of {} completed games available, in {} weeks, after {} s.",
        available,
        games,
        weeks.size(),
        (System.nanoTime() - started) / 1_000_000_000L);
  }

  /**
   * Publishes the week's as-of snapshot and predicts its games.
   *
   * @return games stored as AVAILABLE, or empty when interrupted
   */
  private Optional<Integer> replayWeek(
      PredictionOrchestrator predictor, PredictionAggregator consensus, ReplayWeek week) {
    long started = System.nanoTime();
    SnapshotPublishRequest asOf;
    String snapshotId;
    try {
      asOf =
          snapshotBuilder.buildAsOf(
              week.season(), week.asOf(), "season " + week.season() + " week " + week.week());
      snapshotId = client.publishSnapshot(asOf);
    } catch (PredictionTransportException error) {
      if (error.reason() == PredictionTransportException.Reason.INTERRUPTED) {
        return Optional.empty();
      }
      return Optional.of(unavailableWeek(week, error));
    } catch (Exception error) {
      // A rejected or unbuildable snapshot affects this week, not the rest of the replay.
      return Optional.of(unavailableWeek(week, error));
    }
    ReplayProvenance provenance = new ReplayProvenance(week.week(), week.asOf(), snapshotId);
    PredictionSnapshot snapshot = new PredictionSnapshot(snapshotId, week.season());
    Map<String, Integer> history = completedGamesByTeam(asOf);
    List<ModelSelection> selections =
        predictor.selections().stream()
            .filter(selection -> properties.canReplay(selection.modelId(), week.season()))
            .toList();

    int available = 0;
    for (String gameId : week.gameIds()) {
      GamePredictions predictions;
      try {
        predictions =
            canPredict(gameId, history, selections)
                ? GamePredictions.from(
                    predictor.predictGame(gameId, snapshot, selections), consensus)
                : GamePredictions.unavailable();
      } catch (PredictionTransportException error) {
        if (error.reason() == PredictionTransportException.Reason.INTERRUPTED) {
          return Optional.empty();
        }
        predictions = GamePredictions.unavailable();
      } catch (RuntimeException error) {
        // Invalid game data affects one game, not the rest of the week.
        LOGGER.debug("Replayed predictions unavailable for game {}", gameId, error);
        predictions = GamePredictions.unavailable();
      }
      results.saveReplayed(gameId, predictions.replayed(provenance));
      if (predictions.state() == PredictionState.AVAILABLE) {
        available++;
      }
    }
    LOGGER.info(
        "Replayed season {} week {}: {} of {} games available in {} ms.",
        week.season(),
        week.week(),
        available,
        week.gameIds().size(),
        (System.nanoTime() - started) / 1_000_000L);
    return Optional.of(available);
  }

  // Both teams need enough earlier results, and at least one model must be safe to replay.
  private boolean canPredict(
      String gameId, Map<String, Integer> history, List<ModelSelection> selections) {
    if (selections.isEmpty()) {
      return false;
    }
    Game game = dataProvider.findGame(gameId).orElse(null);
    return game != null
        && history.getOrDefault(game.homeTeamId(), 0) >= properties.minTeamGames()
        && history.getOrDefault(game.awayTeamId(), 0) >= properties.minTeamGames();
  }

  // Counts the results Python will see in the as-of snapshot, using the same rule: FINAL only.
  private static Map<String, Integer> completedGamesByTeam(SnapshotPublishRequest asOf) {
    Map<String, Integer> history = new HashMap<>();
    for (Game game : asOf.games()) {
      if (game.status() == GameStatus.FINAL) {
        history.merge(game.homeTeamId(), 1, Integer::sum);
        history.merge(game.awayTeamId(), 1, Integer::sum);
      }
    }
    return history;
  }

  private int unavailableWeek(ReplayWeek week, Exception error) {
    LOGGER.warn(
        "Could not publish the as-of snapshot for season {} week {}; its {} games are unavailable.",
        week.season(),
        week.week(),
        week.gameIds().size(),
        error);
    ReplayProvenance provenance = new ReplayProvenance(week.week(), week.asOf(), null);
    week.gameIds()
        .forEach(
            gameId ->
                results.saveReplayed(gameId, GamePredictions.unavailable().replayed(provenance)));
    return 0;
  }

  @Override
  public void destroy() {
    executor.shutdownNow();
  }
}
