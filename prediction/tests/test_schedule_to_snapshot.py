"""The schedule converter builds valid, repeatable training snapshots."""

import importlib.util
import json
from pathlib import Path

from gamesense_prediction.snapshots import context_from_wire


def load_script():
    path = Path(__file__).parents[1] / "src/scripts/schedule_to_snapshot.py"
    spec = importlib.util.spec_from_file_location("schedule_to_snapshot", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def entry(timestamp, location, opponent="", outcome="", scored="", allowed=""):
    return {
        "index": "0",
        "timestamp": timestamp,
        "dayOfWeek": "Sat",
        "location": location,
        "opponent": opponent,
        "outcome": outcome,
        "pointsScored": scored,
        "pointsAllowed": allowed,
    }


SOURCE = {
    "teams": [
        {
            "name": "Alpha",
            "league": "Big Ten Conference",
            "schedule": [
                entry("09/06/2025", "vs.", "Beta", "W", "28", "14"),
                entry("09/13/2025", "BYE"),
                entry("09/20/2025", "N", "Gamma", "L", "10", "17"),
            ],
        },
        {
            "name": "Beta",
            "league": "Big Ten Conference",
            "schedule": [entry("09/06/2025", "@", "Alpha", "L", "14", "28")],
        },
    ]
}


def test_converts_each_played_game_once_with_home_and_neutral_sites():
    snapshot = load_script().convert(SOURCE, 2025, "schedule-2025")

    context = context_from_wire(snapshot)
    names = {team.id: team.name for team in context.teams.values()}
    games = [
        (names[g.home_team_id], names[g.away_team_id], g.home_score, g.away_score)
        for g in context.completed_games
    ]
    assert games == [("Alpha", "Beta", 28, 14), ("Alpha", "Gamma", 10, 17)]
    assert [g.is_neutral_site for g in context.completed_games] == [False, True]
    # An opponent with no listed schedule still becomes a team.
    assert "Gamma" in names.values()


def test_identifiers_repeat_across_runs(tmp_path):
    script = load_script()
    schedule = tmp_path / "schedule.json"
    schedule.write_text(json.dumps(SOURCE))
    outputs = [tmp_path / "first.json", tmp_path / "second.json"]
    for output in outputs:
        args = [str(schedule), "--season", "2025", "--output", str(output)]
        assert script.main(args) == 0

    first, second = (json.loads(path.read_text()) for path in outputs)
    assert first["teams"] == second["teams"]
    assert first["games"] == second["games"]
