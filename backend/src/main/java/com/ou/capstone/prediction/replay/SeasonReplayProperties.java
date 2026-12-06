package com.ou.capstone.prediction.replay;

import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Settings for the season replay, read from "prediction.replay.*".
 *
 * @param enabled whether the replay runs after startup ingestion
 * @param minTeamGames completed games each team needs before its week for the replay to predict a
 *     game; with fewer, the game is stored as unavailable instead of guessed from default ratings
 * @param trainedThrough for trained models, the last season their training data includes. The
 *     replay leaves such a model out of that season and every earlier one, because it has already
 *     seen those results. Models not listed have no training data and are always replayed.
 */
@ConfigurationProperties(prefix = "prediction.replay")
public record SeasonReplayProperties(
    @DefaultValue("true") boolean enabled,
    @DefaultValue("1") int minTeamGames,
    Map<String, Integer> trainedThrough) {
  public SeasonReplayProperties {
    if (minTeamGames < 0) {
      throw new IllegalArgumentException("prediction.replay.min-team-games cannot be negative.");
    }
    trainedThrough = trainedThrough == null ? Map.of() : Map.copyOf(trainedThrough);
  }

  /** Whether a model can be replayed for a season without seeing results it was trained on. */
  boolean canReplay(String modelId, int season) {
    Integer lastTrainingSeason = trainedThrough.get(modelId);
    return lastTrainingSeason == null || season > lastTrainingSeason;
  }
}
