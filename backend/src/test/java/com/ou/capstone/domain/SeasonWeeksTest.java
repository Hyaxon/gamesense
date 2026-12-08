package com.ou.capstone.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class SeasonWeeksTest {
  // Ingestion stores each game at noon UTC of its game day.
  private static Game game(String day) {
    return new Game(
        day,
        null,
        2025,
        null,
        "home",
        "away",
        null,
        false,
        Instant.parse(day + "T12:00:00Z"),
        GameStatus.FINAL,
        1,
        0,
        "home");
  }

  private final SeasonWeeks weeks =
      SeasonWeeks.of(List.of(game("2025-09-06"), game("2025-08-23"), game("2025-08-30")))
          .orElseThrow();

  @Test
  void weekOneIsTheTuesdayToMondayWeekOfTheFirstGame() {
    // Saturday 2025-08-23 falls in the week starting Tuesday 2025-08-19.
    assertThat(weeks.start(1)).isEqualTo(Instant.parse("2025-08-19T00:00:00Z"));
    assertThat(weeks.weekOf(game("2025-08-23"))).contains(1);
  }

  @Test
  void mondayGamesStayWithTheSaturdayBeforeThem() {
    assertThat(weeks.weekOf(game("2025-08-30"))).contains(2);
    assertThat(weeks.weekOf(game("2025-09-01"))).contains(2); // Labor Day
    assertThat(weeks.weekOf(game("2025-09-02"))).contains(3); // Tuesday starts the next week
  }

  @Test
  void weekBoundariesAreTuesdayMidnightUtc() {
    assertThat(weeks.weekOf(Instant.parse("2025-09-01T23:59:59Z"))).isEqualTo(2);
    assertThat(weeks.weekOf(Instant.parse("2025-09-02T00:00:00Z"))).isEqualTo(3);
    assertThat(weeks.start(3)).isEqualTo(Instant.parse("2025-09-02T00:00:00Z"));
  }

  @Test
  void weeksWithoutGamesStillCount() {
    // Bowl season: weeks keep counting from week 1 across the calendar year.
    assertThat(weeks.weekOf(game("2026-01-19"))).contains(22);
  }

  @Test
  void firstGameOnTuesdayStartsWeekOne() {
    SeasonWeeks tuesday = SeasonWeeks.startingWith(LocalDate.parse("2025-08-19"));
    assertThat(tuesday.start(1)).isEqualTo(Instant.parse("2025-08-19T00:00:00Z"));
  }

  @Test
  void gamesWithoutTimesHaveNoWeek() {
    Game unscheduled =
        new Game(
            "x",
            null,
            2025,
            null,
            "home",
            "away",
            null,
            false,
            null,
            GameStatus.SCHEDULED,
            null,
            null,
            null);
    assertThat(weeks.weekOf(unscheduled)).isEmpty();
    assertThat(SeasonWeeks.of(List.of(unscheduled))).isEmpty();
    assertThat(SeasonWeeks.of(List.of())).isEmpty();
  }
}
