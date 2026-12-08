package com.ou.capstone.prediction.results;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import org.junit.jupiter.api.Test;

class InMemoryPredictionResultStoreTest {
  private static final ReplayProvenance WEEK_3 =
      new ReplayProvenance(3, Instant.parse("2026-09-01T00:00:00Z"), "as-of-week-3");
  private final InMemoryPredictionResultStore store = new InMemoryPredictionResultStore();

  @Test
  void replayFillsGamesWithoutPredictions() {
    GamePredictions replayed = GamePredictions.unavailable().replayed(WEEK_3);

    assertThat(store.saveReplayed("game", replayed)).isTrue();
    assertThat(store.find("game")).contains(replayed);
  }

  @Test
  void replayNeverReplacesPredictionsMadeBeforeKickoff() {
    for (GamePredictions pregame :
        new GamePredictions[] {GamePredictions.pending(), GamePredictions.unavailable()}) {
      store.save("game", pregame);

      assertThat(store.saveReplayed("game", GamePredictions.unavailable().replayed(WEEK_3)))
          .isFalse();
      assertThat(store.find("game")).contains(pregame);
    }
  }

  @Test
  void replayReplacesItsOwnEarlierPredictions() {
    store.saveReplayed("game", GamePredictions.pending().replayed(WEEK_3));
    GamePredictions finished = GamePredictions.unavailable().replayed(WEEK_3);

    assertThat(store.saveReplayed("game", finished)).isTrue();
    assertThat(store.find("game")).contains(finished);
  }

  @Test
  void onlyReplayedPredictionsCanBeSavedAsReplayed() {
    assertThatThrownBy(() -> store.saveReplayed("game", GamePredictions.unavailable()))
        .isInstanceOf(IllegalArgumentException.class);
    assertThat(store.find("game")).isEmpty();
  }
}
