package com.ou.capstone.controller;

import com.ou.capstone.data.CanonicalDataProvider;
import com.ou.capstone.data.GameFilter;
import com.ou.capstone.domain.Game;
import com.ou.capstone.domain.GameStatus;
import com.ou.capstone.prediction.results.PredictionResultStore;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * GET /api/games: reads canonical games and stored predictions.
 * Storage-independent; never fetches feeds or runs models.
 */
@RestController
@RequestMapping("/api/games")
public class GamesController {
  private final CanonicalDataProvider data;
  private final PredictionResultStore predictions;

  public GamesController(
      CanonicalDataProvider data, PredictionResultStore predictions) {
    this.data = data;
    this.predictions = predictions;
  }

  // Combine optional filters in one route.
  // GET /api/games?teamId=OU&date=2025-09-06&status=FINAL&season=2025
  @GetMapping
  public List<GameResponse> getGames(
      @RequestParam(name = "teamId", required = false) String teamId,
      @RequestParam(name = "date", required = false)
      @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
      @RequestParam(name = "status", required = false) GameStatus status,
      @RequestParam(name = "season", required = false) Integer season) {
    return data.findGames(new GameFilter(teamId, date, status, season))
        .stream().map(this::toResponse).toList();
  }

  // Canonical IDs avoid source-specific lookups; missing games return 404.
  // GET /api/games/{gameId}
  @GetMapping("/{gameId}")
  public ResponseEntity<GameResponse> getGame(@PathVariable String gameId) {
    return ResponseEntity.of(data.findGame(gameId).map(this::toResponse));
  }

  // Attach teams and stored predictions to each game.
  private GameResponse toResponse(Game game) {
    return new GameResponse(
        game,
        data.findTeam(game.homeTeamId()).orElse(null),
        data.findTeam(game.awayTeamId()).orElse(null),
        predictions.find(game.id()).orElse(null));
  }
}
