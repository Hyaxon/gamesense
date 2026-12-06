package com.ou.capstone.datasource;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ou.capstone.data.InMemoryCanonicalDataStore;
import com.ou.capstone.domain.Game;
import com.ou.capstone.domain.GameStatus;
import com.ou.capstone.ingestion.SourceFeedMapper;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

// Checks the bundled demo season loads from the classpath and, at the demo reference time, holds
// upcoming, in-progress, and completed games.
class DemoDataTest {

  private static final String DEMO_URL = "classpath:demo/Schedule-demo.json";
  private static final Instant REFERENCE_TIME = Instant.parse("2026-10-17T20:00:00Z");

  @Test
  void fixtureHasEveryGameStatusAtTheReferenceTime() {
    CurrentSeasonClient client =
        new CurrentSeasonClient(
            RestClient.create(),
            new ObjectMapper(),
            new CurrentSeasonProperties(DEMO_URL, Duration.ofSeconds(5), Duration.ofSeconds(5)));
    var result = new SourceFeedMapper().map(client.fetchCurrentSeason());
    InMemoryCanonicalDataStore store =
        new InMemoryCanonicalDataStore(Clock.fixed(REFERENCE_TIME, ZoneOffset.UTC));
    store.load(result.teams(), result.games());

    List<Game> games = store.findGames(2026);
    Set<GameStatus> statuses = games.stream().map(Game::status).collect(Collectors.toSet());

    assertThat(result.skipped()).isEmpty();
    assertThat(statuses)
        .containsExactlyInAnyOrder(GameStatus.FINAL, GameStatus.IN_PROGRESS, GameStatus.SCHEDULED);
  }
}
