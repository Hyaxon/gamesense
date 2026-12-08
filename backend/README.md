# GameSense Backend API

Java/Spring Boot service that sits between the frontend and the prediction service, handling application requests and coordinating application logic.

---

## Project Structure

```text
backend/
├── examples/                 # Standalone prediction orchestration demo
├── pom.xml
├── mvnw / mvnw.cmd
└── src/
    ├── main/
    │   ├── java/com/ou/capstone/
    │   │   ├── BackendApplication.java
    │   │   ├── controller/        # HealthController, GamesController, and TeamController
    │   │   ├── domain/            # Canonical Team, Game, Conference, Venue, GameStatus
    │   │   ├── data/              # Provider interfaces, GameFilter, TeamFilter, snapshots, and in-memory storage
    │   │   ├── datasource/        # HTTP client for the current-season feed
    │   │   ├── ingestion/         # Source records, shared mapping, historical and current-season loaders
    │   │   └── prediction/
    │   │       ├── contract/      # Shared execution records and enums
    │   │       ├── client/        # Python HTTP transport, decoder, configuration
    │   │       ├── orchestration/ # Input validation, model coordination, outcomes
    │   │       └── prototype/     # Earlier standalone prediction validator
    │   └── resources/
    │       └── application.properties
    └── test/
        ├── java/com/ou/capstone/  # Mirrors the production packages
        └── resources/             # Feed fixtures used by the ingestion tests
```

Historical datasets live outside the backend at `../data/historical/`; they are separate
from the small test fixtures in `src/test/resources/`. Shared API schemas live in
`../shared/schemas/`.

### `src/main/java/com/ou/capstone/`

Main source code directory. Packages group related responsibilities. Within
`prediction/`, start with `orchestration/PredictionOrchestrator.java` for the
application flow, `client/PythonPredictionClient.java` for HTTP communication,
and `contract/ModelExecutionRequest.java` for the outgoing payload. Shared response
records and enums stay together in `contract/`; client exceptions stay with their
transport code in `client/`. Tests mirror these packages.

### `src/test/java/com/ou/capstone/`

JUnit tests that mirror the `main/` package structure. New tests should be written for every feature added to `src/main`.

---

## Requirements

- JDK 17 (matching CI; set `JAVA_HOME` to your JDK 17 installation)
- Maven (or use the included wrapper, no local install required)

Check your Java version:

```bash
./mvnw -version
```

---

On macOS, select JDK 17 in the current terminal before running Maven:

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 17)
export PATH="$JAVA_HOME/bin:$PATH"
```

The JDK running Maven also runs Spotless. A newer incompatible JDK can cause formatter
errors involving `com.sun.tools.javac`, even if compilation targets Java 17.

## Building

Run the following commands from the `backend/` directory.

```bash
./mvnw clean verify
```

`verify` compiles the project, runs the test suite, and runs Checkstyle and Spotless against both production and test sources. Shared lint rules live in `config/checkstyle/checkstyle.xml`; the pinned formatter is configured in `pom.xml`.

---

## Running the Backend

Run from `backend/`:

```bash
./mvnw spring-boot:run
```

By default, the service will run at:

```text
http://localhost:8080
```

---

Startup ingestion is enabled by default. `BackendApplication` implements `ApplicationRunner`
and attempts to load the live current-season feed, then loads the packaged historical dataset.
Maven copies `data/historical/Schedule-2025.json` into the application classpath at build time,
so historical loading does not depend on the launch directory. If the live feed is unavailable
or returns unusable data, the backend logs a warning and continues with historical data; failures
loading the historical dataset still fail startup. Wait for startup to complete before testing
loaded results. After live ingestion succeeds, Java publishes live-season snapshots to Python and
stores the returned IDs. Start Python first; it can start without a snapshot file. Publication
failures are logged without failing backend startup. Set
`PREDICTION_SNAPSHOT_PUBLISH_ENABLED=false` to skip publishing while retaining ingestion.
Java then predicts every scheduled game in each live season in the background (see
[Startup predictions](#startup-predictions)).
The store is rebuilt on every restart and has no scheduled refresh.

To use an external dataset, set `GAMESENSE_INGESTION_HISTORICAL_LOCATION` to an absolute
file URI. For example, from the repository root after packaging:

```bash
GAMESENSE_INGESTION_HISTORICAL_LOCATION=file:/absolute/path/Schedule.json \
  java -jar backend/target/backend-0.1.0.jar
```

Without the override, the JAR uses `classpath:historical/Schedule-2025.json`.
Relative file overrides remain relative to the working directory; use an absolute URI
for deployments. Missing or invalid configured datasets fail startup.

To start without either data source:

```bash
GAMESENSE_INGESTION_ENABLED=false ./mvnw spring-boot:run
```

In that mode, `/api/games` returns `[]` until another caller loads data. Python is not required
for the health or games endpoints. Stop the backend with `Ctrl+C`.

## Health Check

The service exposes a basic health endpoint used to verify that the application is running.

```text
GET /health
```

Open:

```text
http://localhost:8080/health
```

Expected response:

```json
{
  "status": "ok"
}
```

---

## Current-Season Data Source

The backend can pull current-season college football data from the mentor-provided feed. `CurrentSeasonClient.fetchCurrentSeason()` calls the feed and returns a `SourceFeed` (teams, each with a day-by-day schedule).

- The `Source*` records (in `ingestion/source/`) mirror the external format exactly (every value is a raw string). They are shared by the current-season and historical paths and stay separate from the domain models; the shared mapper in `ingestion/` converts them into `Team`/`Game`. See [Data Ingestion and Retrieval](#data-ingestion-and-retrieval).
- The feed puts a small HTML stub in front of the JSON, so the client skips ahead to the first `{` before parsing.
- Any failure (unreachable, timeout, non-2xx status, invalid JSON, or a response with no teams) is thrown as a `DataSourceException`, so callers can handle it. The startup runner lets this exception propagate, failing startup.
- Loaded canonical games are exposed through `/api/games` and teams through `/api/teams`. There is no HTTP endpoint to trigger ingestion or return the raw feed.

### Configuration

Set in `src/main/resources/application.properties`:

| Property                               | Default         | Description                                                                            |
| -------------------------------------- | --------------- | -------------------------------------------------------------------------------------- |
| `gamesense.ingestion.enabled`          | `true`          | Load live and historical data at startup; override with `GAMESENSE_INGESTION_ENABLED`. |
| `gamesense.datasource.url`             | mentor feed URL | Full URL of the data source.                                                           |
| `gamesense.datasource.connect-timeout` | `5s`            | How long to wait to connect.                                                           |
| `gamesense.datasource.read-timeout`    | `30s`           | How long to wait for the response. The feed is large, so keep this generous.           |

Override without changing code using environment variables, e.g. `GAMESENSE_DATASOURCE_URL=http://localhost:9000/feed ./mvnw spring-boot:run`.

Tests use `MockRestServiceServer` and a fixture in `src/test/resources/datasource/`, so they never call the live source.

---

## Data Ingestion and Retrieval

Two sources feed one in-memory store: historical schedule files and the current-season feed. Both go through the same `SourceFeedMapper`, which produces the canonical domain objects. Everything downstream reads them through `CanonicalDataProvider`, which extends the existing `PredictionDataProvider`, so consumers never see `Source*` records.

```java
// These calls are made by the startup runner when ingestion is enabled.
currentSeasonIngestionService.loadCurrentSeason();
// Startup reads the configured historical resource via loadStream.
// Backend callers can also explicitly load an external file:
historicalIngestionService.loadFile(Path.of("/absolute/path/Schedule.json"));

// Retrieval, regardless of which source supplied the data.
List<Game> games = canonicalDataProvider.findGames(2026);
List<Game> finals = canonicalDataProvider.findGames(
    new GameFilter(null, LocalDate.of(2025, 9, 6), GameStatus.FINAL, 2025));
Optional<Game> game = canonicalDataProvider.findGame(gameId);
Optional<Team> home = canonicalDataProvider.findTeam(games.get(0).homeTeamId());
```

- Team and game IDs are deterministic, so the same team or game keeps one identity across sources and reloads, and overlapping records collapse into one.
- Loading adds to the store and never discards other seasons. A final result is not replaced by an unfinished game. The store is in memory only.
- The feed provides dates without kickoff times. Mapping stores noon UTC in `scheduledAt`; `week` is absent from the feed.
- `GamesController` parses HTTP parameters, `GameFilter` carries optional criteria, and the store applies them by scanning loaded games.
- Full design, rules, and limits: [Data Ingestion and Retrieval](../docs/architecture/data-ingestion.md).

---

## Running Tests

```bash
./mvnw test
```

---

Full-application tests set `gamesense.ingestion.enabled=false` so configuration and health
checks do not fetch live data or require historical files. Ingestion tests load fixtures
explicitly. `GamesControllerTest` uses standalone MockMvc and a local test provider to check
parameter binding, JSON responses, `404`, and invalid-input `400` responses.

For the games API and store tests only:

```bash
./mvnw -Dtest=GamesControllerTest,TeamsControllerTest,InMemoryCanonicalDataStoreTest test
```

## Linting / Formatting

This project shares a Checkstyle configuration with the rest of the Java code in this repo, located at `config/checkstyle/checkstyle.xml`. It enforces the naming conventions from the team's Code Formatting Standards doc (PascalCase types, camelCase methods/variables, SCREAMING_SNAKE_CASE constants, lowercase packages).

```bash
./mvnw checkstyle:check
```

Check or apply Google Java Format using Spotless:

```bash
./mvnw spotless:check
./mvnw spotless:apply
```

Both Checkstyle and Spotless checks also run automatically as part of `./mvnw verify`. On Windows, use `mvnw.cmd`.

---

## Development Validation

Before submitting changes, run:

```bash
./mvnw clean verify
```

This should pass (tests + Checkstyle + Spotless) before opening or updating a pull request.

---

## Dependencies

Dependencies are defined in `pom.xml` and managed by the Spring Boot parent POM.

- **Spring Boot Starter Web** — exposes the backend as an HTTP API.
- **Spring Boot Starter Test** — JUnit, AssertJ, and Spring test utilities.

---

## API

### `GET /health`

Used to verify that the backend service is available.

**Response**

```json
{
  "status": "ok"
}
```

---

### `GET /api/games`

Returns `200` with a JSON array of enriched game responses. No matches returns `[]`.
All parameters are optional; multiple parameters combine with AND.

| Parameter | Meaning                                                           |
| --------- | ----------------------------------------------------------------- |
| `teamId`  | Canonical team ID; matches home or away.                          |
| `date`    | UTC calendar date in `YYYY-MM-DD` format; time of day is ignored. |
| `status`  | `SCHEDULED`, `IN_PROGRESS`, `FINAL`, `POSTPONED`, or `CANCELLED`. |
| `season`  | Integer season year, such as `2025`.                              |

Malformed dates, unknown status values, and non-integer seasons return `400`.
An unknown team ID returns an empty array. There is no pagination or explicit sorting.
Games without a scheduled timestamp do not match a supplied date.

### `GET /api/games/{gameId}`

Returns `200` with one game object, or `404` when the canonical ID is not stored.
Use `id`, not `externalId`, from a listing response. Responses follow the
[shared game response schema](../shared/schemas/game-response.schema.json); null fields are omitted.
Both endpoints retain the canonical game fields at the top level and add `homeTeam` and
`awayTeam`, each following the complete [Team schema](../shared/schemas/team.schema.json).
These include `id`, `name`, and `conference`, plus available optional fields such as
`shortName` and `logoUrl`. If a team lookup is unavailable, that team object is omitted;
`homeTeamId` and `awayTeamId` remain present. Embedded teams reflect the currently loaded
team data, not historical names or conference membership at game time.
Games queued by the [startup prediction job](#startup-predictions) also include
`predictions`, with a `state` of `PENDING`, `AVAILABLE`, or `UNAVAILABLE` and one entry
in `models` for each model that succeeded. Other games omit `predictions`.
The internal Game model and its schema remain unchanged. Consumers validating HTTP
responses must use GameResponse instead of Game. See the
[example response](../shared/examples/game-response.json).

### `GET /api/models/performance`

Returns `200` with each model's evaluated winner-pick accuracy for the required `season`,
for the Game Breakdown's accuracy badges. It counts the stored predictions (pregame or
replayed) for the season's completed, untied games, and labels each model `HIGH`,
`MEDIUM`, or `LOW` using `prediction.performance.high-threshold` (0.65),
`medium-threshold` (0.58), and `min-games` (50). A missing or invalid season returns
`400`. See the [schema](../shared/schemas/model-performance-report.schema.json) and the
[decision record](../docs/decisions/2026-12-06-evaluated-model-accuracy.md).

```bash
curl -s 'http://localhost:8080/api/models/performance?season=2026' | python3 -m json.tool
```

### Try the games endpoints

Run these in another terminal after starting the backend. Replace `GAME_ID` and `TEAM_ID`
with IDs returned by the listing endpoint. Quote query URLs so the shell preserves `?` and `&`.

```bash
curl -i 'http://localhost:8080/api/games'
curl -i 'http://localhost:8080/api/games?date=2025-09-06&status=FINAL&season=2025'
curl -i 'http://localhost:8080/api/games?teamId=TEAM_ID&season=2025'
curl -i 'http://localhost:8080/api/games/GAME_ID'
curl -i 'http://localhost:8080/api/games/nonexistent'
```

For readable JSON, omit headers and pipe the body to a formatter:

```bash
curl -s 'http://localhost:8080/api/games?season=2025' | python3 -m json.tool
```

### `GET /api/teams`

Returns `200` with a JSON array of teams. No matches returns `[]`.
All parameters are optional; multiple parameters combine with AND.

| Parameter    | Meaning                                                                   |
| ------------ | ------------------------------------------------------------------------- |
| `season`     | Positive integer; matches teams that play at least one loaded game in it. |
| `conference` | Conference name, such as `Big Ten`; matched case-insensitively.           |

Non-integer seasons return `400`. An unknown conference or a season with no loaded games
returns an empty array. There is no pagination or explicit sorting.

### `GET /api/teams/{teamId}`

Returns `200` with one team object, or `404` when the canonical ID is not stored.
Use `id`, not `externalId`, from a listing response. Responses follow the
[shared team response schema](../shared/schemas/team-response.schema.json); null fields are
omitted. Records and rankings are not included yet. See the
[example response](../shared/examples/team-response.json).

### Try the teams endpoints

Run these after starting the backend. Replace `TEAM_ID` with an ID from the listing endpoint.

```bash
curl -i 'http://localhost:8080/api/teams'
curl -i 'http://localhost:8080/api/teams?season=2025'
curl -i 'http://localhost:8080/api/teams?conference=Big%20Ten'
curl -i 'http://localhost:8080/api/teams/TEAM_ID'
curl -i 'http://localhost:8080/api/teams/nonexistent'
```

### Shared prediction model selections

Scheduled-game predictions and `POST /api/predictions/custom` use the same
`prediction.orchestration.models` list in `application.properties`. Define each
index once, with the model ID, execution kind, and method from the Python registry.
The method is required for custom request selection: Glicko-2 uses model ID
`glicko2` and method `GLICKO2`. Simulation entries also specify default trials.

Do not add a second list for custom predictions or reuse an existing index; those
properties would overwrite the scheduled-game defaults.

Each entry may also set `weight`, the model's share of the Games consensus. Scheduled
games store a `WEIGHTED_AVERAGE` aggregate of their successful weighted models in
`predictions.aggregate`. A model without a weight, such as the coin flip, is listed
but never counted, and a game where no weighted model succeeded has no aggregate.
Weights must be nonnegative and finite, and a model listed twice must use one weight.
The defaults and their reasoning are in
[the consensus weights ADR](../docs/decisions/2026-12-03-mvp-consensus-weights.md).

## Architecture

Spring creates one reusable `PythonPredictionClient`. Backend services inject it
and call `execute(ModelExecutionRequest)` to send a single execution to Python's
`POST /model-executions` endpoint. The client returns a validated
`PredictionServiceResponse` or throws a transport/invalid-response exception.
The startup runner also calls `publishSnapshot(SnapshotPublishRequest)` against
`POST /snapshots` and records Python's returned ID. Starting the backend publishes
data by default but does not send a prediction execution request.

| Environment variable                 | Default                 |
| ------------------------------------ | ----------------------- |
| `PREDICTION_SERVICE_BASE_URL`        | `http://127.0.0.1:8000` |
| `PREDICTION_SERVICE_CONNECT_TIMEOUT` | `2s`                    |
| `PREDICTION_SERVICE_REQUEST_TIMEOUT` | `30s`                   |
| `PREDICTION_SNAPSHOT_PUBLISH_ENABLED` | `true` |
| `PREDICTION_STARTUP_ENABLED` | `true` |
| `PREDICTION_REPLAY_ENABLED` | `true` |
| `PREDICTION_REPLAY_MIN_TEAM_GAMES` | `1` |
| `PREDICTION_SNAPSHOT_FALLBACK_SEASON` | `0` (disabled) |
| `PREDICTION_SNAPSHOT_FALLBACK_ID` | Empty (disabled) |

Set overrides in the backend process environment. Spring binds them through
`prediction.service.*` in `application.properties`. The URL must be an HTTP(S)
root address; timeouts must be positive. Snapshot settings bind through
`prediction.snapshot.publish.enabled`, `prediction.snapshot.fallback-season`, and
`prediction.snapshot.fallback-id`. For file-based use, configure both fallback values
to match Python's optional startup file and load matching canonical teams and games
into Java. An acknowledged publication takes precedence over that season's fallback.
Without either, snapshot lookup returns empty. See the connectivity guide below for
single-worker and restart limitations.

The existing `prediction.prototype` types `Prediction` and `PredictionValidator` are prototype
types, not the Java/Python wire contract. Model selection, game-data retrieval,
aggregation, and a frontend prediction controller are not part of this client.

See the [connectivity guide](../docs/architecture/prediction-service-connectivity.md)
for constructor injection, response/error handling, automated coverage, and a
reproducible local Java-to-Python smoke check. Client tests run a local test server
and do not require Python.

---

## Startup predictions

After ingestion and snapshot publication, `StartupPredictionService` runs the configured
models once for every `SCHEDULED` game in each live season. It runs on one background
thread, so the backend starts and serves games while predictions are calculated.
Results are stored in memory by game ID (`InMemoryPredictionResultStore`) and returned
in the games endpoints' `predictions` field:

| State | Meaning |
| --- | --- |
| `PENDING` | Queued; the job has not reached this game yet. |
| `AVAILABLE` | At least one model succeeded. Failed models are left out of `models`. |
| `UNAVAILABLE` | No model succeeded, for example because Python is down or publication failed. |

Completed games are covered by the season replay below. Set
`PREDICTION_STARTUP_ENABLED=false` (or disable orchestration) to skip the job. Results
are lost on restart and are not recalculated when game data changes (#65). See the
[decision record](../docs/decisions/2026-11-15-embedded-game-predictions.md).

## Season replay

`SeasonReplayService` gives every completed game in every loaded season the
prediction it would have had before kickoff. It replays each season week by week,
newest season first. For each week it publishes an as-of snapshot holding only
earlier weeks' results, then predicts that week's games against it. Replayed
predictions carry a `replay` object (`asOfWeek`, `asOf`, `dataSnapshotId`) and never
replace a prediction made before kickoff. Games whose teams have no earlier results
are `UNAVAILABLE`. XGBoost is left out of 2025, the season its packaged artifact was
trained on (`prediction.replay.trained-through.xgboost-v1`).

The replay runs on its own background thread. On the real data it took about 9 minutes
for both seasons on a laptop, with the current season done in about 4. Set `PREDICTION_REPLAY_ENABLED=false` to skip it. See the
[architecture guide](../docs/architecture/season-replay.md) and the
[decision record](../docs/decisions/2026-12-04-season-replay.md).

---

## Prediction orchestration

`PredictionOrchestrator` retrieves canonical inputs through `PredictionDataProvider`,
validates them, and runs the configured models sequentially through the existing
client. Backend callers use `predictGame(gameId)` or `predictMatchup(matchup)`.
Both return a backend-only `PredictionOrchestrationResult` containing complete
successes and categorized failures in execution order. Repeated model IDs retain
separate execution IDs. Independent failures do not discard successes; an all-failed
request returns its failures. Interruption aborts orchestration and preserves the
thread interrupt flag. Requests are not automatically retried.

Orchestration is enabled by default. The in-memory canonical store implements
`PredictionDataProvider`, and `application.properties` selects every model the Python
service registers by default:

| Index | Model ID | Execution kind | Trials | Consensus weight |
| --- | --- | --- | --- | --- |
| 0 | `elo-v1` | `DETERMINISTIC` | - | 1.0 |
| 1 | `glicko2` | `DETERMINISTIC` | - | 1.0 |
| 2 | `bradley-terry-v1` | `DETERMINISTIC` | - | 1.0 |
| 3 | `monte-carlo-v1` | `SIMULATION` | 10000 | 1.0 |
| 4 | `coin-flip-v1` | `SIMULATION` | 1000 | none |
| 5 | `xgboost-v1` | `DETERMINISTIC` | - | 0.5 |

Set `PREDICTION_ORCHESTRATION_ENABLED=false` to disable orchestration. Model IDs must
be registered in Python; Java configuration does not install adapters or discover
their capabilities. A Python test checks that every default selection is registered.

XGBoost uses the artifact packaged with the Python service (see
[Registered models](../prediction/README.md#registered-models)). If Python runs with
XGBoost turned off, its executions fail with `NOT_FOUND` and games use the other
models.

Optional `configuration-json` supplies a JSON object of model-specific settings.
For a model that supports such a setting, an example is
`prediction.orchestration.models[0].configuration-json={"homeAdvantage":0}`.
JSON preserves numbers, booleans, nested arrays/objects, and configuration nulls;
omit the property entirely when no configuration is needed. Coin flip accepts
only absent or empty configuration. Common `seed` and `trials` remain separate
properties. Python validates each model's configuration schema and capabilities.

Enabling orchestration without a provider, with no selections, or with invalid
common controls fails startup. Orchestration configuration performs no model calls;
the separate startup ingestion runner loads game data by default.
The orchestrator requires canonical team/game identities and an existing snapshot
reference; the provider is responsible for team membership in that snapshot.
The selected snapshot must also be available to Python. Unknown game location
is rejected rather than inferred, and game status is not derived or changed.

Source integration, mapping, historical ingestion, and game-status handling live in
the ingestion packages. Orchestration tests supply canonical fixtures and a fake client.
Aggregation is in `PredictionAggregator`; there is no persistent storage yet.

### Orchestration example

The example predates the shared canonical store. It registers a second
`PredictionDataProvider`, which can cause ambiguous injection alongside the in-memory
store. Its provider wiring needs updating before treating it as a working smoke test.
The commands below document its intended execution; disabling ingestion avoids external
loading but does not resolve the duplicate-provider wiring.

[RunOrchestration.java](examples/RunOrchestration.java) supplies explicit canonical
fixture records and retrieves the real Spring-managed orchestrator. It runs two
seeded coin-flip executions with an intentionally missing model between them,
demonstrating partial failure and repeated model IDs. It exercises both a custom
matchup and the scheduled game in the synthetic snapshot. This is a standalone
example, not a production data provider or ingestion implementation.

In one terminal, from `prediction/`, start Python:

```sh
PREDICTION_SNAPSHOT_PATH=tests/fixtures/season-2025.json .venv/bin/python -m uvicorn gamesense_prediction.main:app --host 127.0.0.1 --port 8000
```

In another terminal, from `backend/`, with JDK 17 selected:

```sh
./mvnw --batch-mode compile dependency:build-classpath -Dmdep.outputFile=target/smoke-classpath.txt
GAMESENSE_INGESTION_ENABLED=false PREDICTION_SERVICE_BASE_URL=http://127.0.0.1:8000 java --class-path "target/classes:$(cat target/smoke-classpath.txt)" examples/RunOrchestration.java
```

The Java source-file launcher compiles and runs the standalone example. It starts
Spring without an HTTP server and registers a demo-only canonical provider.
The example supplies its own enable flag and model selections; the service URL
still comes from normal backend configuration. Nothing is persisted.

For each matchup, expect two successes with home probability `0.3`, away
probability `0.7`, and away winner confidence `0.7`, plus a `MODEL_ERROR` with
`NOT_FOUND` for `demo-missing-model`. Every execution has a distinct ID. The example
checks these outcomes and exits unsuccessfully if they do not match; a passing run
ends with `PASS`. Python should log six execution requests: `200`, `404`, `200`
for each matchup. Stop the Python process with Ctrl+C afterward.

## Custom prediction endpoint

`POST /api/predictions/custom` predicts a custom matchup (no game is created, no `gameId`
returned). Request and response follow `custom-prediction-request.schema.json` and
`prediction-response.schema.json`. Available only when
`prediction.orchestration.enabled=true`.

- **`methods` omitted:** runs every configured model that declares a `method`; enum
  methods with no configured model are skipped.
- **`methods` present:** runs the configured models for each method; an unconfigured
  method returns `400 UNSUPPORTED_METHOD`.
- **`simulations`:** runs that method's configured model as a `SIMULATION` with the
  requested `trials` (1-100000) and optional `seed`.

**Partial results.** When some executions fail, the response is still `200`. It holds
the successful `predictions` and `simulations`, plus a `failures` list. Each entry names
the `method`, and the `code` and `message` that execution would have returned as an
error. `failures` is omitted when everything succeeded. `predictions` is empty only
when every prediction failed but a simulation succeeded.

**Aggregate.** `aggregate` combines the successful predictions with the `AVERAGE`
strategy of `PredictionAggregator`. Failed models and simulations never contribute.
It is omitted when no prediction succeeded. See
`docs/decisions/2026-11-30-partial-prediction-results.md`.

The request errors only when every execution fails, using the table below for the
first failure.

Each model must be registered in Python and declare its `method`. For example,
the existing coin-flip entry in the shared list is:

```properties
prediction.orchestration.models[4].model-id=coin-flip-v1
prediction.orchestration.models[4].execution-kind=SIMULATION
prediction.orchestration.models[4].trials=1000
prediction.orchestration.models[4].method=RANDOM
```

Errors use the shared `ErrorResponse` body. Execution rows apply only when every
execution failed:

| Condition | Status | Code |
| --- | --- | --- |
| Malformed body, bad matchup, trials, seed, or methods | 400 | `VALIDATION_ERROR` |
| Method not configured | 400 | `UNSUPPORTED_METHOD` |
| Snapshot or team unavailable | 404 | `NOT_FOUND` |
| Python rejects the execution | 404 / 422 | Python's code |
| Python timeout | 504 | `PREDICTION_FAILED` |
| Python unreachable, invalid response, model failure | 502 | `PREDICTION_FAILED` |
| Interrupted or no models configured | 503 | `INTERNAL_ERROR` |

Example: `curl -X POST localhost:8080/api/predictions/custom -H 'Content-Type: application/json' -d @shared/examples/custom-prediction-request.json`
