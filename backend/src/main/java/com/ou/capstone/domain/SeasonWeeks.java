package com.ou.capstone.domain;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.Collection;
import java.util.Objects;
import java.util.Optional;

/**
 * The project's definition of a season week, shared by the season replay (#138) and the weekly
 * ratings and models that build on it (#120, #135).
 *
 * <p>A week runs from Tuesday 00:00 UTC through the end of Monday, so Thursday, Friday, and
 * Saturday games share a week, and Monday games (Labor Day, bowls) stay with the Saturday before
 * them. Week 1 is the week that contains the season's first scheduled game; later weeks count from
 * there, including weeks without games. Days are taken in UTC, which matches the feed's dates:
 * ingestion stores each game at noon UTC of its game day.
 *
 * <p>The feed has no week numbers, so weeks are always derived from game dates rather than read
 * from {@link Game#week()}.
 */
public final class SeasonWeeks {
  /** The first day of every week. */
  public static final DayOfWeek FIRST_DAY = DayOfWeek.TUESDAY;

  private final LocalDate firstWeekStart;

  private SeasonWeeks(LocalDate firstWeekStart) {
    this.firstWeekStart = firstWeekStart;
  }

  /**
   * Weeks for one season's games. Games without a scheduled time are ignored.
   *
   * @return empty when no game has a scheduled time
   */
  public static Optional<SeasonWeeks> of(Collection<Game> games) {
    return games.stream()
        .map(Game::scheduledAt)
        .filter(Objects::nonNull)
        .min(Instant::compareTo)
        .map(first -> startingWith(dayOf(first)));
  }

  /** Weeks whose week 1 contains the given day. */
  public static SeasonWeeks startingWith(LocalDate firstGameDay) {
    return new SeasonWeeks(firstGameDay.with(TemporalAdjusters.previousOrSame(FIRST_DAY)));
  }

  /**
   * The week a game belongs to.
   *
   * @return empty when the game has no scheduled time
   */
  public Optional<Integer> weekOf(Game game) {
    return Optional.ofNullable(game.scheduledAt()).map(this::weekOf);
  }

  /**
   * The week an instant falls in. Instants before week 1 are in week 0 or earlier; callers that
   * only pass the season's own games never see them.
   */
  public int weekOf(Instant instant) {
    return Math.toIntExact(
            Math.floorDiv(ChronoUnit.DAYS.between(firstWeekStart, dayOf(instant)), 7))
        + 1;
  }

  /** The moment a week begins: its Tuesday at 00:00 UTC. */
  public Instant start(int week) {
    return firstWeekStart.plusWeeks(week - 1L).atStartOfDay(ZoneOffset.UTC).toInstant();
  }

  private static LocalDate dayOf(Instant instant) {
    return instant.atOffset(ZoneOffset.UTC).toLocalDate();
  }
}
