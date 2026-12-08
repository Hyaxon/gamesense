package com.ou.capstone.prediction.results;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.Objects;

/**
 * Marks predictions produced by the season replay (#138) after the game was played, and records the
 * data they used. Predictions made before kickoff carry no replay provenance.
 *
 * <p>asOfWeek is the game's week; asOf is when that week began. The models saw only games completed
 * before asOf. dataSnapshotId identifies the as-of snapshot published to Python for that week, and
 * is absent while the replay is still pending or when the snapshot could not be published.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ReplayProvenance(int asOfWeek, Instant asOf, String dataSnapshotId) {
  public ReplayProvenance {
    if (asOfWeek < 1) {
      throw new IllegalArgumentException("The as-of week must be positive.");
    }
    Objects.requireNonNull(asOf, "asOf");
    if (dataSnapshotId != null && dataSnapshotId.isBlank()) {
      throw new IllegalArgumentException("A snapshot identifier cannot be blank.");
    }
  }
}
