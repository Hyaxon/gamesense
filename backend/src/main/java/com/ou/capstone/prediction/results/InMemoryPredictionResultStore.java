package com.ou.capstone.prediction.results;

import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** Keeps predictions in memory; the background prediction job writes while requests read. */
@Component
public class InMemoryPredictionResultStore implements PredictionResultStore {
  private final Map<String, GamePredictions> predictions = new ConcurrentHashMap<>();

  @Override
  public Optional<GamePredictions> find(String gameId) {
    return Optional.ofNullable(predictions.get(gameId));
  }

  @Override
  public void save(String gameId, GamePredictions predictions) {
    this.predictions.put(
        Objects.requireNonNull(gameId, "gameId"),
        Objects.requireNonNull(predictions, "predictions"));
  }

  @Override
  public boolean saveReplayed(String gameId, GamePredictions predictions) {
    Objects.requireNonNull(gameId, "gameId");
    if (!Objects.requireNonNull(predictions, "predictions").fromReplay()) {
      throw new IllegalArgumentException("Only replayed predictions can be saved as replayed.");
    }
    // Check and write atomically, so a pregame prediction stored concurrently is never replaced.
    GamePredictions stored =
        this.predictions.compute(
            gameId,
            (id, existing) -> existing == null || existing.fromReplay() ? predictions : existing);
    return stored == predictions;
  }
}
