package com.ou.capstone.prediction.replay;

import static com.ou.capstone.prediction.results.PredictionResultFixtures.deterministic;
import static com.ou.capstone.prediction.results.PredictionResultFixtures.result;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ou.capstone.data.InMemoryCanonicalDataStore;
import com.ou.capstone.data.PredictionSnapshot;
import com.ou.capstone.domain.Game;
import com.ou.capstone.domain.GameStatus;
import com.ou.capstone.domain.Team;
import com.ou.capstone.prediction.client.PredictionTransportException;
import com.ou.capstone.prediction.client.PythonPredictionClient;
import com.ou.capstone.prediction.contract.ExecutionKind;
import com.ou.capstone.prediction.contract.Matchup;
import com.ou.capstone.prediction.contract.PredictionMethod;
import com.ou.capstone.prediction.orchestration.ModelSelection;
import com.ou.capstone.prediction.orchestration.PredictionAggregator;
import com.ou.capstone.prediction.orchestration.PredictionOrchestrationResult;
import com.ou.capstone.prediction.orchestration.PredictionOrchestrator;
import com.ou.capstone.prediction.results.GamePredictions;
import com.ou.capstone.prediction.results.InMemoryPredictionResultStore;
import com.ou.capstone.prediction.results.PredictionState;
import com.ou.capstone.prediction.results.ReplayProvenance;
import com.ou.capstone.prediction.snapshot.PredictionSnapshotBuilder;
import com.ou.capstone.prediction.snapshot.SnapshotPublishRequest;
import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

class SeasonReplayServiceTest {
  private static final ModelSelection ELO =
      new ModelSelection("elo-v1", ExecutionKind.DETERMINISTIC, null, null, null);
  private static final ModelSelection XGBOOST =
      new ModelSelection("xgboost-v1", ExecutionKind.DETERMINISTIC, null, null, null);
  // Weeks start on Tuesdays: week 1 of 2026 starts 2026-08-25, week 2 on 09-01, week 3 on 09-08.
  private static final Instant WEEK_2 = Instant.parse("2026-09-01T00:00:00Z");
  private static final Instant WEEK_3 = Instant.parse("2026-09-08T00:00:00Z");

  // After week 3, before the week 4 game.
  private final InMemoryCanonicalDataStore data =
      new InMemoryCanonicalDataStore(
          Clock.fixed(Instant.parse("2026-09-14T00:00:00Z"), ZoneOffset.UTC));
  private final InMemoryPredictionResultStore results = new InMemoryPredictionResultStore();
  private final PredictionOrchestrator orchestrator = mock(PredictionOrchestrator.class);
  private final PythonPredictionClient client = mock(PythonPredictionClient.class);
  private final ExecutorService executor = Executors.newSingleThreadExecutor();
  private final PredictionAggregator aggregator =
      new PredictionAggregator(Map.of("elo-v1", 1.0, "xgboost-v1", 0.5));
  private final List<SnapshotPublishRequest> published = new ArrayList<>();
  private final List<String> predicted = new ArrayList<>();

  private static Team team(String id) {
    return new Team(id, null, "Team " + id, null, null, null);
  }

  private static Game game(
      String id, int season, String day, String home, String away, GameStatus status) {
    boolean played = status == GameStatus.FINAL;
    return new Game(
        id,
        null,
        season,
        null,
        home,
        away,
        null,
        false,
        Instant.parse(day + "T12:00:00Z"),
        status,
        played ? 21 : null,
        played ? 14 : null,
        played ? home : null);
  }

  @BeforeEach
  void loadSeason() throws IOException {
    data.load(
        List.of(team("a"), team("b"), team("c"), team("d")),
        List.of(
            game("week1-ab", 2026, "2026-08-29", "a", "b", GameStatus.FINAL),
            game("week1-cd", 2026, "2026-08-29", "c", "d", GameStatus.FINAL),
            game("week2-ac", 2026, "2026-09-05", "a", "c", GameStatus.FINAL),
            game("week2-bd", 2026, "2026-09-07", "b", "d", GameStatus.FINAL), // Monday
            game("week3-ad", 2026, "2026-09-12", "a", "d", GameStatus.FINAL),
            game("week4-bc", 2026, "2026-09-19", "b", "c", GameStatus.SCHEDULED)));
    when(orchestrator.selections()).thenReturn(List.of(ELO, XGBOOST));
    when(client.publishSnapshot(any()))
        .thenAnswer(
            call -> {
              published.add(call.getArgument(0));
              return "as-of-" + published.size();
            });
    when(orchestrator.predictGame(any(), any(), any()))
        .thenAnswer(call -> predict(call.getArgument(0)));
  }

  private PredictionOrchestrationResult predict(String gameId) {
    predicted.add(gameId);
    Matchup matchup = new Matchup("home", "away", 2026, false);
    return result(gameId, matchup, deterministic(matchup, "elo-v1", "Elo", PredictionMethod.ELO));
  }

  @AfterEach
  void stopExecutor() {
    executor.shutdownNow();
  }

  @SuppressWarnings("unchecked")
  private static <T> ObjectProvider<T> provider(T available) {
    ObjectProvider<T> provider = mock(ObjectProvider.class);
    when(provider.getIfAvailable()).thenReturn(available);
    return provider;
  }

  private SeasonReplayService service(SeasonReplayProperties properties) {
    return service(properties, true, orchestrator);
  }

  private SeasonReplayService service(
      SeasonReplayProperties properties, boolean publishEnabled, PredictionOrchestrator available) {
    return new SeasonReplayService(
        provider(available),
        provider(aggregator),
        data,
        results,
        new PredictionSnapshotBuilder(data),
        client,
        properties,
        publishEnabled,
        executor);
  }

  private static SeasonReplayProperties enabled() {
    return new SeasonReplayProperties(true, 1, Map.of("xgboost-v1", 2025));
  }

  private static void awaitCompletion(Optional<Future<?>> job) throws Exception {
    assertThat(job).isPresent();
    job.get().get();
  }

  private GamePredictions stored(String gameId) {
    return results.find(gameId).orElseThrow();
  }

  @Test
  void eachWeekIsPredictedFromAnAsOfSnapshotOfEarlierWeeks() throws Exception {
    awaitCompletion(service(enabled()).start());

    // One snapshot per week with completed games, in week order.
    assertThat(published).hasSize(3);
    assertThat(published)
        .extracting(request -> request.provenance().get("asOf"))
        .containsExactly("2026-08-25T00:00:00Z", WEEK_2.toString(), WEEK_3.toString());
    // Each snapshot holds every game, but only results from before its week.
    assertThat(published).allSatisfy(request -> assertThat(request.games()).hasSize(6));
    assertThat(finalGameIds(published.get(0))).isEmpty();
    assertThat(finalGameIds(published.get(1))).containsExactly("week1-ab", "week1-cd");
    assertThat(finalGameIds(published.get(2)))
        .containsExactly("week1-ab", "week1-cd", "week2-ac", "week2-bd");
    for (SnapshotPublishRequest request : published) {
      Instant asOf = Instant.parse(request.provenance().get("asOf"));
      assertThat(request.games())
          .filteredOn(game -> game.status() == GameStatus.FINAL)
          .allSatisfy(game -> assertThat(game.scheduledAt()).isBefore(asOf));
    }
    // Week 2 games use week 2's snapshot; the week 3 game uses week 3's.
    verify(orchestrator)
        .predictGame(eq("week2-ac"), eq(new PredictionSnapshot("as-of-2", 2026)), any());
    verify(orchestrator)
        .predictGame(eq("week2-bd"), eq(new PredictionSnapshot("as-of-2", 2026)), any());
    verify(orchestrator)
        .predictGame(eq("week3-ad"), eq(new PredictionSnapshot("as-of-3", 2026)), any());
    assertThat(predicted).containsExactly("week2-ac", "week2-bd", "week3-ad");
  }

  private static List<String> finalGameIds(SnapshotPublishRequest request) {
    return request.games().stream()
        .filter(game -> game.status() == GameStatus.FINAL)
        .map(Game::id)
        .toList();
  }

  @Test
  void replayedPredictionsAreStoredWithTheirWeekSnapshotAndConsensus() throws Exception {
    awaitCompletion(service(enabled()).start());

    GamePredictions week3 = stored("week3-ad");
    assertThat(week3.state()).isEqualTo(PredictionState.AVAILABLE);
    assertThat(week3.aggregate()).isNotNull();
    assertThat(week3.replay()).isEqualTo(new ReplayProvenance(3, WEEK_3, "as-of-3"));
    assertThat(stored("week2-bd").replay()).isEqualTo(new ReplayProvenance(2, WEEK_2, "as-of-2"));
    // Scheduled games are left to the startup predictions.
    assertThat(results.find("week4-bc")).isEmpty();
  }

  @Test
  void gamesWithoutEnoughHistoryAreUnavailableInsteadOfGuessed() throws Exception {
    awaitCompletion(service(new SeasonReplayProperties(true, 2, Map.of())).start());

    // No team has played before week 1.
    assertThat(stored("week1-ab").state()).isEqualTo(PredictionState.UNAVAILABLE);
    assertThat(stored("week1-ab").fromReplay()).isTrue();
    // Before week 2 each team has one game, fewer than the two required.
    assertThat(stored("week2-ac").state()).isEqualTo(PredictionState.UNAVAILABLE);
    // Before week 3, a and d have two games each.
    assertThat(stored("week3-ad").state()).isEqualTo(PredictionState.AVAILABLE);
    assertThat(predicted).containsExactly("week3-ad");
  }

  @Test
  void trainedModelsAreLeftOutOfTheSeasonsTheyWereTrainedOn() throws Exception {
    awaitCompletion(
        service(new SeasonReplayProperties(true, 1, Map.of("xgboost-v1", 2026))).start());
    verify(orchestrator).predictGame(eq("week3-ad"), any(), eq(List.of(ELO)));
  }

  @Test
  void trainedModelsAreReplayedForLaterSeasons() throws Exception {
    awaitCompletion(service(enabled()).start());
    verify(orchestrator).predictGame(eq("week3-ad"), any(), eq(List.of(ELO, XGBOOST)));
  }

  @Test
  void predictionsMadeBeforeKickoffAreNeverReplaced() throws Exception {
    GamePredictions pregame = GamePredictions.unavailable();
    results.save("week2-ac", pregame);

    awaitCompletion(service(enabled()).start());

    assertThat(results.find("week2-ac")).contains(pregame);
    assertThat(predicted).doesNotContain("week2-ac");
  }

  @Test
  void weeksThatAreAlreadyStoredAreSkipped() throws Exception {
    ReplayProvenance week1 = new ReplayProvenance(1, Instant.parse("2026-08-25T00:00:00Z"), "old");
    GamePredictions earlier = GamePredictions.unavailable().replayed(week1);
    results.saveReplayed("week1-ab", earlier);
    results.saveReplayed("week1-cd", earlier);

    awaitCompletion(service(enabled()).start());

    assertThat(published)
        .extracting(request -> request.provenance().get("asOf"))
        .containsExactly(WEEK_2.toString(), WEEK_3.toString());
    assertThat(results.find("week1-ab")).contains(earlier);
  }

  @Test
  void gamesArePendingUntilTheirWeekIsReplayed() throws Exception {
    when(orchestrator.predictGame(eq("week2-ac"), any(), any()))
        .thenAnswer(
            call -> {
              GamePredictions later = stored("week3-ad");
              assertThat(later.state()).isEqualTo(PredictionState.PENDING);
              assertThat(later.replay()).isEqualTo(new ReplayProvenance(3, WEEK_3, null));
              return predict("week2-ac");
            });

    awaitCompletion(service(enabled()).start());

    assertThat(stored("week3-ad").state()).isEqualTo(PredictionState.AVAILABLE);
  }

  @Test
  void aFailedPublicationMakesOnlyThatWeekUnavailable() throws Exception {
    when(client.publishSnapshot(any()))
        .thenAnswer(
            call -> {
              SnapshotPublishRequest request = call.getArgument(0);
              published.add(request);
              if (WEEK_2.toString().equals(request.provenance().get("asOf"))) {
                throw new IOException("Python rejected the snapshot");
              }
              return "as-of-" + published.size();
            });

    awaitCompletion(service(enabled()).start());

    assertThat(stored("week2-ac").state()).isEqualTo(PredictionState.UNAVAILABLE);
    assertThat(stored("week2-ac").replay()).isEqualTo(new ReplayProvenance(2, WEEK_2, null));
    assertThat(stored("week3-ad").state()).isEqualTo(PredictionState.AVAILABLE);
    assertThat(predicted).containsExactly("week3-ad");
  }

  @Test
  void interruptionLeavesRemainingGamesPending() throws Exception {
    when(orchestrator.predictGame(eq("week2-ac"), any(), any()))
        .thenThrow(
            new PredictionTransportException(
                PredictionTransportException.Reason.INTERRUPTED, "Interrupted.", null));

    awaitCompletion(service(enabled()).start());

    assertThat(stored("week2-ac").state()).isEqualTo(PredictionState.PENDING);
    assertThat(stored("week3-ad").state()).isEqualTo(PredictionState.PENDING);
    assertThat(published).hasSize(2);
  }

  @Test
  void seasonsAreReplayedNewestFirst() throws Exception {
    data.load(List.of(), List.of(game("old", 2025, "2025-09-06", "a", "b", GameStatus.FINAL)));

    awaitCompletion(service(enabled()).start());

    assertThat(published)
        .extracting(SnapshotPublishRequest::season)
        .containsExactly(2026, 2026, 2026, 2025);
    assertThat(stored("old").fromReplay()).isTrue();
  }

  @Test
  void nothingRunsWhenTheReplayCannot() throws IOException {
    assertThat(service(new SeasonReplayProperties(false, 1, Map.of())).start()).isEmpty();
    assertThat(service(enabled(), false, orchestrator).start()).isEmpty();
    assertThat(service(enabled(), true, null).start()).isEmpty();

    assertThat(results.find("week2-ac")).isEmpty();
    verify(client, never()).publishSnapshot(any());
  }
}
