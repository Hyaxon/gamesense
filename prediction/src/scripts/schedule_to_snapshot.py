"""Convert a source schedule file into a prediction snapshot for offline training.

Example from prediction/:
    python src/scripts/schedule_to_snapshot.py ../data/historical/Schedule-2025.json \
        --season 2025 --output artifacts/real-2025.json

The source file lists each team's schedule, so most games appear twice; each game
is kept once. Only played games become FINAL results. Kickoff times are noon UTC
on the listed date, matching the Java ingestion. Team and game IDs are stable
UUIDs derived from names and dates, so repeated runs produce the same snapshot.
XGBoost features use scores and locations only, never team IDs, so a model
trained on this snapshot predicts games from any data source.
"""

import argparse
import json
import sys
import uuid
from datetime import UTC, datetime
from pathlib import Path

NAMESPACE = uuid.UUID("6f1c1d1e-2b0a-4c6e-9a51-3d8f0e7b2c44")


def stable_id(text: str) -> str:
    """A repeatable identifier in the UUID v4 form the snapshot schema requires."""
    return str(uuid.UUID(bytes=uuid.uuid5(NAMESPACE, text).bytes, version=4))


def convert(source: dict, season: int, snapshot_id: str) -> dict:
    teams, games = {}, {}

    def team(name: str, conference: str | None = None) -> str:
        entry = teams.setdefault(
            name,
            {"id": stable_id("team:" + name), "name": name, "conference": "Unknown"},
        )
        if conference:
            entry["conference"] = conference
        return entry["id"]

    for listed in source["teams"]:
        team(listed["name"], listed.get("league"))
    for listed in source["teams"]:
        for entry in listed["schedule"]:
            # Byes and unplayed games carry no result to learn from.
            if (
                entry["location"] == "BYE"
                or not entry["opponent"]
                or not entry["outcome"]
            ):
                continue
            month, day, year = (int(part) for part in entry["timestamp"].split("/"))
            scheduled_at = datetime(year, month, day, 12, tzinfo=UTC)
            name, opponent = listed["name"], entry["opponent"]
            key = (scheduled_at, frozenset((name, opponent)))
            if key in games:
                continue
            scored, allowed = int(entry["pointsScored"]), int(entry["pointsAllowed"])
            # "@" means the listed team was away; "vs." and neutral "N" list it first.
            if entry["location"] == "@":
                home, away, home_score, away_score = opponent, name, allowed, scored
            else:
                home, away, home_score, away_score = name, opponent, scored, allowed
            home_id, away_id = team(home), team(away)
            winner = (
                home_id
                if home_score > away_score
                else away_id
                if away_score > home_score
                else None
            )
            games[key] = {
                "id": stable_id(f"game:{scheduled_at.date()}:{home}:{away}"),
                "season": season,
                "homeTeamId": home_id,
                "awayTeamId": away_id,
                "scheduledAt": scheduled_at.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "status": "FINAL",
                "isNeutralSite": entry["location"] == "N",
                "homeScore": home_score,
                "awayScore": away_score,
                "winnerTeamId": winner,
            }
    return {
        "dataSnapshotId": snapshot_id,
        "season": season,
        "provenance": {
            "source": "Converted source schedule file",
            "createdAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "teams": sorted(teams.values(), key=lambda item: item["name"]),
        "games": sorted(
            games.values(), key=lambda item: (item["scheduledAt"], item["id"])
        ),
    }


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description="Convert a schedule file to a snapshot."
    )
    parser.add_argument("schedule", type=Path)
    parser.add_argument("--season", type=int, required=True)
    parser.add_argument("--snapshot-id", help="defaults to schedule-<season>")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(argv)
    snapshot = convert(
        json.loads(args.schedule.read_text()),
        args.season,
        args.snapshot_id or f"schedule-{args.season}",
    )
    args.output.write_text(json.dumps(snapshot, indent=2))
    print(f"Saved {len(snapshot['games'])} games to {args.output}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
