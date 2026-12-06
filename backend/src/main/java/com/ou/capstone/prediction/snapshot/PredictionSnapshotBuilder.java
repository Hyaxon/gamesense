package com.ou.capstone.prediction.snapshot;

import com.ou.capstone.data.CanonicalDataProvider;
import com.ou.capstone.domain.Game;
import com.ou.capstone.domain.GameStatus;
import com.ou.capstone.domain.Team;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.springframework.stereotype.Component;

/**
 * Assembles the canonical data Python needs to execute predictions for one season. A malformed
 * record fails the whole build: dropping games here could silently change the history a model uses.
 * Python still performs full contract validation on receipt.
 */
@Component
public class PredictionSnapshotBuilder {
  private final CanonicalDataProvider dataProvider;

  public PredictionSnapshotBuilder(CanonicalDataProvider dataProvider) {
    this.dataProvider = dataProvider;
  }

  public SnapshotPublishRequest build(int season) {
    return build(season, dataProvider.findGames(season), Map.of());
  }

  /**
   * Builds the season as it stood at a cutoff, for the season replay. Every game and team is kept,
   * so any game of the season can be predicted, but games scheduled at or after the cutoff are sent
   * as SCHEDULED with no result. Python's history therefore holds only games completed before the
   * cutoff, exactly as a snapshot published then would have.
   *
   * @param label short description recorded in the snapshot's provenance, such as the replay week
   */
  public SnapshotPublishRequest buildAsOf(int season, Instant cutoff, String label) {
    Objects.requireNonNull(cutoff, "cutoff");
    List<Game> games =
        dataProvider.findGames(season).stream()
            .map(
                game ->
                    game.scheduledAt() != null && game.scheduledAt().isBefore(cutoff)
                        ? game
                        : withoutResult(game))
            .toList();
    return build(
        season, games, Map.of("asOf", cutoff.toString(), "replay", Objects.toString(label, "")));
  }

  // The game as it was listed before it was played. A game without a time cannot be placed before
  // the cutoff, so it never contributes a result either.
  private static Game withoutResult(Game game) {
    return new Game(
        game.id(),
        game.externalId(),
        game.season(),
        game.week(),
        game.homeTeamId(),
        game.awayTeamId(),
        game.venue(),
        game.isNeutralSite(),
        game.scheduledAt(),
        GameStatus.SCHEDULED,
        null,
        null,
        null);
  }

  private SnapshotPublishRequest build(
      int season, List<Game> games, Map<String, String> extraProvenance) {
    if (season < 1) {
      throw new IllegalArgumentException("Snapshot season must be positive.");
    }
    if (games.isEmpty()) {
      throw new IllegalArgumentException("No games available for season " + season);
    }
    // Include only teams referenced by these games, once each. Loading unrelated seasons
    // into the same store must not expand this snapshot's team membership.
    Map<String, Team> teams = new LinkedHashMap<>();
    for (Game game : games) {
      validateGame(game, season);
      for (String teamId : List.of(game.homeTeamId(), game.awayTeamId())) {
        teams.computeIfAbsent(
            teamId,
            id ->
                dataProvider
                    .findTeam(id)
                    .orElseThrow(() -> invalidGame(game, "Team is unavailable: " + id)));
      }
    }
    Map<String, String> provenance = new LinkedHashMap<>();
    provenance.put("source", "backend-canonical-data-store");
    provenance.putAll(extraProvenance);
    return new SnapshotPublishRequest(season, provenance, List.copyOf(teams.values()), games);
  }

  // IN_PROGRESS, POSTPONED, and CANCELLED retain their supplied fields. Python accepts
  // them but excludes them from completed-game history.
  private static void validateGame(Game game, int season) {
    if (game.season() != season || game.status() == null || game.scheduledAt() == null) {
      throw invalidGame(
          game, "Season, status, and scheduled time must be available and consistent.");
    }
    if (game.homeTeamId() == null
        || game.awayTeamId() == null
        || game.homeTeamId().equals(game.awayTeamId())) {
      throw invalidGame(game, "Game teams must exist and differ.");
    }
    if ((game.homeScore() != null && game.homeScore() < 0)
        || (game.awayScore() != null && game.awayScore() < 0)) {
      throw invalidGame(game, "Scores cannot be negative.");
    }
    // Final scores become model history, so missing scores or an inconsistent winner
    // must be rejected instead of inferred or repaired during publication.
    if (game.status() == GameStatus.FINAL) {
      if (game.homeScore() == null || game.awayScore() == null || game.isNeutralSite() == null) {
        throw invalidGame(game, "Final games require scores and an explicit location policy.");
      }
      String winner =
          game.homeScore() > game.awayScore()
              ? game.homeTeamId()
              : game.awayScore() > game.homeScore() ? game.awayTeamId() : null;
      if (!Objects.equals(winner, game.winnerTeamId())) {
        throw invalidGame(game, "Winner must agree with final scores.");
      }
    } else if (game.status() == GameStatus.SCHEDULED
        && (game.homeScore() != null || game.awayScore() != null || game.winnerTeamId() != null)) {
      throw invalidGame(game, "Scheduled games cannot contain scores or a winner.");
    }
  }

  private static IllegalArgumentException invalidGame(Game game, String reason) {
    return new IllegalArgumentException("Cannot publish game " + game.id() + ": " + reason);
  }
}
