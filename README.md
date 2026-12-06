# GameSense: Sports Prediction Platform

GameSense is a college football prediction platform built with React, Java, and
Python. It turns historical schedules and game results into shared team/game
records, runs prediction models against that data, and returns winner predictions,
confidence values, and model-specific diagnostics.

The data ingestion and Java-to-Python prediction pipeline are implemented. The
frontend currently provides the application layout and navigation; connecting
those screens to live data and prediction results is still in progress.

## Current capabilities

- **Historical ingestion:** reads schedule JSON, maps teams, conferences, and
  games into canonical records, interprets locations and results, deduplicates
  games, and reports skipped records. Ingestion currently returns in-memory data;
  local tooling can export it as JSON snapshots.
- **Prediction orchestration:** supports existing games and custom matchups,
  validates their inputs, and executes configured models sequentially. Results
  retain individual successes and categorized failures, including service errors,
  timeouts, and invalid responses.
- **Python execution framework:** provides immutable snapshot contexts, explicit
  model registration, capability checks, request/result validation, and a common
  adapter interface for prediction algorithms.
- **Shared contracts:** JSON schemas and example payloads define teams, games,
  matchups, model executions, predictions, simulations, and errors. Some contracts
  describe planned API shapes rather than endpoints that are already available.
- **Frontend foundation:** responsive navigation, routing, and a Games page with
  Upcoming Games and Game Breakdown regions. These regions are placeholders;
  other routes currently have blank content areas.

## Architecture

| Component          | Technology                            | Responsibility                                                                      |
| ------------------ | ------------------------------------- | ----------------------------------------------------------------------------------- |
| Frontend           | JavaScript, React, React Router, Vite | Application presentation and navigation                                             |
| Backend            | Java 17, Spring Boot, Maven           | Canonical data, ingestion, validation, orchestration, and Python HTTP communication |
| Prediction service | Python 3.12+, FastAPI, Uvicorn        | Model registration, snapshot access, execution, and standardized results            |
| Shared contracts   | JSON Schema                           | Common data formats and cross-service validation rules                              |

```mermaid
flowchart LR
    Source[Schedule JSON] --> Ingestion[Java ingestion]
    Ingestion --> Data[Canonical data and snapshots]
    UI[React frontend] -. API integration pending .-> Backend[Java backend]
    Data --> Backend
    Backend -->|HTTP / JSON| Python[Python runner]
    Data --> Python
    Python --> Models[Model adapters and algorithms]
    Models -->|Prediction results| Python
    Python -->|HTTP / JSON| Backend
```

The backend resolves game and team identities through `PredictionDataProvider`
and sends execution requests through `PythonPredictionClient`. Python retrieves
the referenced snapshot and calls the registered model's adapter. Each adapter
implements `get_descriptor()` and `execute(request, context)`, keeping model
calculations separate from transport and orchestration.

Results carry model identity, execution and snapshot IDs, timing, and either a
prediction or an error. Collecting multiple model outcomes does not yet combine
them into an ensemble prediction. The project currently uses local/in-memory data
and JSON snapshots; there is no database-backed application storage.

## Prediction models

Six model packages are implemented:

| Model                                                                               | Model ID           | Behavior                                                                        |
| ----------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------- |
| [Elo](prediction/src/gamesense_prediction/models/elo/README.md)                     | `elo-v1`           | Replays completed games to calculate ratings and a matchup probability          |
| [Glicko-2](prediction/src/gamesense_prediction/models/glicko/)                      | `glicko2`          | Uses ratings and rating deviations to estimate matchup outcomes                 |
| [Bradley-Terry](prediction/src/gamesense_prediction/models/bradley_terry/README.md) | `bradley-terry-v1` | Fits relative team strengths from completed game outcomes                       |
| [Monte Carlo](prediction/src/gamesense_prediction/models/monte_carlo/README.md)     | `monte-carlo-v1`   | Simulates scores from team scoring history and returns win probabilities        |
| [Coin flip](prediction/src/gamesense_prediction/models/coin_flip/README.md)         | `coin-flip-v1`     | Provides a seeded fair-coin simulation baseline                                 |
| [XGBoost](prediction/src/gamesense_prediction/models/xgboost/README.md)             | `xgboost-v1`       | Trains a classifier on historical features and performs deterministic inference |

Models share the same execution contract but have different history, training,
and execution-mode requirements. Availability over HTTP depends on startup
registration: the standard Python entry point currently registers coin flip;
local examples demonstrate the other models, including an all-model service.
XGBoost runs by default from an artifact trained on the 2025 season and counts
for half a share of the Games consensus; see the
[consensus weights ADR](docs/decisions/2026-12-03-mvp-consensus-weights.md).
Implemented models and passing execution
tests do not establish predictive accuracy; chronological evaluation and
probability calibration remain further work.

## Repository layout

```text
frontend/       React application, styles, and frontend tests
backend/        Spring Boot application, ingestion, HTTP client, and orchestration
prediction/     FastAPI service, model packages, training scripts, and tests
shared/         JSON schemas, example payloads, and schema validation tooling
config/         Shared code-quality configuration
.github/        CI workflows
docs/           Architecture, coding standards, and decision records
```

## Local development

Requirements are JDK 17, Python 3.12 or newer, and Node.js 22.12 or newer with npm.
The backend includes a Maven wrapper. Each application has its own dependency
installation and startup instructions:

- [Frontend setup](frontend/README.md): run the standalone UI, usually on port 5173.
- [Backend setup](backend/README.md): build and run Spring Boot, normally on port 8080.
- [Prediction service setup](prediction/README.md): install Python dependencies and
  run FastAPI, normally on port 8000. `PREDICTION_SNAPSHOT_PATH` is optional;
  without it, Python starts empty and accepts published snapshots.

The backend exposes `GET /health`. Python exposes `GET /health`, `POST /snapshots`,
and `POST /model-executions`. Start Python before the backend: Java ingests the live
feed and historical data at startup, then publishes live-season snapshots and stores
Python's returned IDs. Publication failures are logged without stopping the backend;
ingestion failures still stop startup. Set `PREDICTION_SNAPSHOT_PUBLISH_ENABLED=false`
to disable publication, or `GAMESENSE_INGESTION_ENABLED=false` to skip the entire
startup ingestion/publication flow.

Backend orchestration is enabled by default with Elo, Glicko-2, Bradley-Terry,
Monte Carlo, and coin-flip selections; set `PREDICTION_ORCHESTRATION_ENABLED=false`
to disable it. Startup does not automatically request a prediction. For file-based use,
configure Java with `PREDICTION_SNAPSHOT_FALLBACK_SEASON` and
`PREDICTION_SNAPSHOT_FALLBACK_ID`, plus canonical data matching Python's file.

See the [connectivity guide](docs/architecture/prediction-service-connectivity.md)
for configuration, restart limitations, and a Java-to-Python publish-and-execute
smoke check using synthetic data.

## Run with Docker

Requirements are Docker with Compose. From the repository root:

```bash
docker compose up --build
```

Open <http://localhost:3000>. The frontend container serves the built UI and
forwards `/api` requests to the backend, so no Vite dev server is needed. The
backend reaches Python at `http://prediction:8000`. The first build downloads
dependencies and can take several minutes. `docker compose down` stops the stack.

The backend fetches the live game feed at startup. If the feed is unavailable, it
logs a warning and starts with the packaged 2025 data instead. Python keeps published
data in memory, so if the `prediction` container restarts, restart `backend` too
(`docker compose restart backend`) so it publishes again.
Each container has a health check; `docker compose ps` shows their status. Only
the frontend port is published.

| Variable | Default | Purpose |
| --- | --- | --- |
| `FRONTEND_PORT` | `3000` | Host port for the web UI |
| `PREDICTION_SERVICE_BASE_URL` | `http://prediction:8000` | Where the backend finds Python |
| `BACKEND_URL` | `http://backend:8080` | Where the frontend proxies `/api` |
| `PREDICTION_SNAPSHOT_PATH` | empty | Optional snapshot file inside the Python image |
| `SPRING_PROFILES_ACTIVE` | empty | Set to `demo` for [demo mode](#demo-mode) |

Set variables in your shell or a `.env` file next to `compose.yaml`. Other backend
settings (see the backend README) can be added under `backend.environment`.

## Demo mode

Demo mode runs the whole app on a bundled fake 2026 season instead of the live
feed, so it works offline and looks the same every time. The fixture is in
`backend/src/main/resources/demo/Schedule-demo.json`, and the clock is fixed at
Oct 17, 2026, so there are final games, in-progress games, and upcoming games with
predictions. Simulation models use fixed seeds, so predictions repeat on every
start. A banner at the top of the app shows it is running on demo data.

With Docker:

```bash
SPRING_PROFILES_ACTIVE=demo docker compose up --build
```

On PowerShell, set the variable first with `$env:SPRING_PROFILES_ACTIVE = "demo"`.
Without Docker, start Python as usual, then start the backend with
`SPRING_PROFILES_ACTIVE=demo`. The reference time and fixture path live in
`backend/src/main/resources/application-demo.properties`.

Completed demo games have no pregame predictions yet, since startup predictions
only cover scheduled games. Python must be running for upcoming-game predictions.

## Testing and code quality

GitHub Actions runs Java, Python, frontend, shared-schema, and Markdown checks.
The workflow includes JUnit, pytest, Vitest, Checkstyle, Spotless, Ruff, ESLint,
Prettier, and a frontend production build. Shared-contract checks validate both
schemas and example payloads.

Tests cover data mapping, input validation, orchestration outcomes, HTTP
communication, prediction contracts, and model behavior. See
[CONTRIBUTING.md](CONTRIBUTING.md) for local check commands, branch conventions,
and the review process.

## Work still in progress

The next integration work includes populating the frontend with game data and
prediction results, connecting application-facing APIs, and extending the local
data flow into ongoing season-data management. Model evaluation, prediction
aggregation, and persistent application storage are not completed by the current
execution framework. Architecture documents include proposed features as well
as implemented components.

## Documentation

- [Architecture](docs/architecture/README.md): component design and integration guides.
- [Domain model](docs/architecture/domain-model.md): shared entities and relationships.
- [Shared contracts](shared/README.md): schemas, examples, and validation.
- [Model development](docs/architecture/prediction-model-development.md): adapter and runner integration.
- [Code standards](docs/standards/README.md): language conventions and quality tooling.
- [Decision records](docs/decisions/README.md): documented architectural choices.
