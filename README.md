# GameSense: Sports Prediction Platform

GameSense is a college football prediction platform built with React, Java, and
Python. It ingests schedules and results, runs six prediction models, and presents
individual model predictions, consensus picks, and evaluated winner-pick accuracy.

**Deployment status:** the site is no longer deployed. Run the application locally
using Docker Compose or the development instructions below. The repository retains
its Azure VM deployment configuration and runbook for future use.

## Current capabilities

- **Games:** browse upcoming current-season matchups and view each game's model
  predictions, weighted consensus, and model accuracy badges.
- **Custom Predictor:** select two teams, a season, and home-field or neutral-site
  conditions, then request predictions and a consensus through the backend API.
  Successful results remain available when some models fail.
- **Game History:** compare current-season completed games with stored predictions,
  review consensus and individual model accuracy, and distinguish replayed picks
  from predictions made before a game.
- **Data ingestion:** load the live college football feed and the bundled 2025
  historical schedule into canonical team and game records, deduplicating games
  and exposing them through REST endpoints.
- **Background prediction and replay:** predict scheduled live-season games after
  startup and replay completed games in each loaded season using only results
  from earlier weeks. Predictions expose pending, available, and unavailable states.
- **Model evaluation:** calculate season-level winner-pick accuracy from stored
  results. An offline Python backtester also reports accuracy, Brier score,
  log loss, and coverage.
- **Shared contracts:** JSON schemas and example payloads define cross-service
  requests, results, simulations, and errors, with validation in CI.

Teams, Standings, and Settings remain disabled in navigation. Game recaps are not
implemented. See [Current limitations](#current-limitations) for other boundaries.

## Architecture

| Component | Technology | Responsibility |
| --- | --- | --- |
| Frontend | React 19, React Router, TanStack Query, Vite | Pages, navigation, API requests, and query caching |
| Backend | Java 17, Spring Boot, Maven | Ingestion, canonical data, REST API, orchestration, consensus, replay, and accuracy reporting |
| Prediction service | Python 3.12+, FastAPI, Uvicorn | Snapshot storage, model registration, validated execution, and standardized results |
| Shared contracts | JSON Schema | Common data formats and validation rules |

```mermaid
flowchart LR
    Live[Live feed] --> Backend[Java backend]
    Historical[2025 schedule JSON] --> Backend
    UI[React frontend] <-->|REST /api| Backend
    Backend -->|Publish snapshots| Python[Python prediction service]
    Backend <-->|Execute models / results| Python
    Python <--> Models[Six model adapters]
    Backend --> Results[In-memory predictions and accuracy]
    Results --> Backend
```

Java resolves teams and games, publishes immutable snapshots to Python, and
executes configured models sequentially for each prediction request. Python's
registry routes each execution to its model adapter. Java retains successful
results and categorized failures, builds consensus predictions, and serves the UI.
Both services use in-memory storage; there is no database.

## Prediction models

The standard Python service registers the five models that require no trained
artifact and loads XGBoost from its packaged artifact by default.

| Model | Model ID | Behavior |
| --- | --- | --- |
| [Elo](prediction/src/gamesense_prediction/models/elo/README.md) | `elo-v1` | Replays completed games to calculate ratings and matchup probabilities |
| [Glicko-2](prediction/src/gamesense_prediction/models/glicko/) | `glicko2` | Uses ratings and rating deviations to estimate outcomes |
| [Bradley-Terry](prediction/src/gamesense_prediction/models/bradley_terry/README.md) | `bradley-terry-v1` | Fits relative team strengths from completed game outcomes |
| [Monte Carlo](prediction/src/gamesense_prediction/models/monte_carlo/README.md) | `monte-carlo-v1` | Simulates scores from team scoring history |
| [Coin flip](prediction/src/gamesense_prediction/models/coin_flip/README.md) | `coin-flip-v1` | Provides a seeded fair-coin simulation baseline |
| [XGBoost](prediction/src/gamesense_prediction/models/xgboost/README.md) | `xgboost-v1` | Uses a trained classifier and historical features for deterministic inference |

The Games consensus gives Elo, Glicko-2, Bradley-Terry, and Monte Carlo one share
each, and XGBoost half a share. Coin flip is displayed as a baseline and excluded
from that consensus. See the [consensus weights decision](docs/decisions/2026-12-03-mvp-consensus-weights.md).

The packaged XGBoost artifact was trained on 2025 data. Season replay excludes it
from 2025 and earlier seasons to avoid evaluating it on its training data.
`PREDICTION_XGBOOST_MODEL_PATH` can select another artifact in the Python process;
an empty value disables XGBoost, and a missing or invalid artifact skips that model
without stopping the service. Update the backend's replay training cutoff when
using a model trained on later data.

Accuracy badges measure correct winner picks over completed, untied games with
stored model predictions. Defaults are High at 65% or above, Medium at 58% or
above, and Low below 58%, with no badge until 50 games have been evaluated.
These describe observed performance, not calibrated probabilities or guaranteed
outcomes. See [season replay](docs/architecture/season-replay.md) and
[offline backtesting](docs/architecture/backtesting.md) for evaluation details.

## Repository layout

```text
frontend/          React application, styles, API clients, and frontend tests
backend/           Spring Boot API, ingestion, orchestration, replay, and tests
prediction/        FastAPI service, models, trained artifact, scripts, and tests
data/historical/   Historical schedule data bundled into the backend build
shared/            JSON schemas, example payloads, and schema validation tooling
config/            Shared code-quality configuration
.github/           CI workflow and pull request template
docs/              Architecture, standards, decisions, and deployment runbook
compose.yaml       Local three-service Docker stack
compose.prod.yaml  Retained deployment overrides with Caddy HTTPS
Caddyfile          Reverse-proxy configuration for deployment
```

## Run with Docker

Install Docker with Compose, then run from the repository root:

```bash
docker compose up --build
```

Open <http://localhost:3000>. The frontend container serves the built application
and proxies `/api` to Java; Java reaches Python at `http://prediction:8000`.
Only the frontend port is published. The first build downloads dependencies and
can take several minutes.

Local startup does not require a `.env` file. **Do not copy `.env.example` unchanged
for local use:** it enables the retained production overrides and HTTPS hostname.
For local overrides, create a `.env` containing only the settings you need.

| Variable | Default | Purpose |
| --- | --- | --- |
| `FRONTEND_PORT` | `3000` | Host port for the web UI |
| `PREDICTION_SERVICE_BASE_URL` | `http://prediction:8000` | Backend's Python service URL |
| `BACKEND_URL` | `http://backend:8080` | Frontend proxy's backend URL |
| `PREDICTION_SNAPSHOT_PATH` | empty | Optional snapshot file inside the Python container |

Additional backend or Python settings must be passed into the corresponding
service's `environment` in Compose; putting an arbitrary setting in `.env` alone
does not pass it into a container.

```bash
docker compose ps
docker compose logs -f backend
docker compose down
```

The services have health checks, but a healthy backend does not mean all
background predictions are complete. Replay can take several minutes while the
API continues to serve games. If Python restarts, restart the backend too
(`docker compose restart backend`) to republish snapshots and rebuild predictions.

The [deployment runbook](docs/deployment.md), `compose.prod.yaml`, and `Caddyfile`
document the former Azure VM setup. They are retained deployment instructions;
they do not indicate an active hosted site.

## Local development

Requirements: JDK 17, Python 3.12 or newer, and Node.js 22.12 or newer with npm
(Node.js 24 is used in CI). The backend includes a Maven wrapper.

Start each service in a separate terminal, beginning with Python. Commands below
start from the repository root; activate the Python environment using the
appropriate command for your shell (the example uses macOS/Linux).

**Prediction service — port 8000:**

```bash
cd prediction
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e ".[dev]"
uvicorn gamesense_prediction.main:app --port 8000
```

**Backend — port 8080:**

```bash
cd backend
./mvnw spring-boot:run
```

**Frontend — usually port 5173:**

```bash
cd frontend
npm ci
npm run dev
```

Open the URL printed by Vite. Its development proxy forwards `/api` to
`http://localhost:8080`. Use one Python worker: published snapshots live in that
process's memory. Restarting Python, including a development reload, requires
restarting Java to publish its snapshots again.

See the [frontend](frontend/README.md), [backend](backend/README.md), and
[prediction service](prediction/README.md) READMEs for component-specific setup,
configuration, and examples.

### Startup and data availability

The backend attempts the live feed, then loads the packaged
`data/historical/Schedule-2025.json`. An unavailable live feed produces a warning
and falls back to historical data; a missing or invalid historical dataset fails
startup. Live-season snapshots are published to Python, scheduled predictions
are queued, and completed-game replay runs in the background, newest season first.
Snapshot publication failures are logged without stopping game browsing.

The Games and Game History pages select the current football season using a July
boundary. Historical fallback alone may therefore leave those pages empty even
though 2025 games are available through the API. Custom predictions require a
snapshot for the requested season; replay's as-of snapshots do not substitute for
a published live-season snapshot.

| Backend environment variable | Default | Purpose |
| --- | --- | --- |
| `GAMESENSE_INGESTION_ENABLED` | `true` | Load data and trigger startup publication, predictions, and replay |
| `GAMESENSE_INGESTION_HISTORICAL_LOCATION` | `classpath:historical/Schedule-2025.json` | Override with `file:/absolute/path/Schedule.json` |
| `PREDICTION_SNAPSHOT_PUBLISH_ENABLED` | `true` | Publish snapshots; required for replay |
| `PREDICTION_ORCHESTRATION_ENABLED` | `true` | Enable prediction orchestration and the custom prediction endpoint |
| `PREDICTION_STARTUP_ENABLED` | `true` | Predict scheduled live-season games in the background |
| `PREDICTION_REPLAY_ENABLED` | `true` | Replay completed games using earlier weeks' results |

See the [connectivity guide](docs/architecture/prediction-service-connectivity.md)
for optional file-based snapshots and Java-to-Python smoke checks.

## API overview

| Service | Endpoint | Purpose |
| --- | --- | --- |
| Java | `GET /health` | Basic service health |
| Java | `GET /api/games`, `GET /api/games/{gameId}` | Games with embedded teams and available prediction state/results |
| Java | `GET /api/teams`, `GET /api/teams/{teamId}` | Canonical teams |
| Java | `POST /api/predictions/custom` | Predictions for a supplied matchup |
| Java | `GET /api/models/performance?season=2026` | Evaluated model accuracy for the requested season |
| Python | `GET /health` | Basic service health |
| Python | `POST /snapshots` | Validate and store an immutable snapshot |
| Python | `POST /model-executions` | Execute a registered model against a snapshot |

The frontend calls Java; Python is an internal service. Consult the
[backend API documentation](backend/README.md#api) for filters, payloads, and errors,
and [shared contracts](shared/README.md) for schemas and examples. Some shared
contracts and architecture documents also describe planned features.

## Testing and code quality

GitHub Actions runs Java tests with Checkstyle and Spotless, Python tests with Ruff,
frontend tests with ESLint and Prettier, a frontend production build, shared-schema
validation, and repository Markdown checks.

| Directory | Commands |
| --- | --- |
| `backend/` | `./mvnw verify` |
| `prediction/` (activated environment) | `python -m pytest`, `python -m ruff check .`, `python -m ruff format --check .` |
| `frontend/` | `npm test`, `npm run lint`, `npm run format:check`, `npm run build` |
| Repository root | `python -m pip install -r shared/validation/requirements.txt`, then `python shared/validation/validate_schemas.py` |
| Repository root (frontend dependencies installed) | `npm run lint:markdown --prefix frontend` |

See [CONTRIBUTING.md](CONTRIBUTING.md) for branch conventions and the review process.

## Current limitations

- Data, snapshots, and predictions are stored in memory and rebuilt on restart.
  There is no scheduled feed refresh or persistent application storage.
- Teams, Standings, Settings, game recaps, and richer browsing controls such as
  search and pagination remain unfinished. Team imagery uses placeholders.
- The source provides game dates without reliable kickoff times; ingestion uses
  noon UTC as a placeholder timestamp.
- Early-season replay can lack enough team history. Missing snapshots or model
  failures can also leave predictions unavailable; partial results are supported.
- Replay evaluates results retrospectively using earlier-week data and is labeled
  accordingly. Model calibration and broader evaluation remain further work.
- The site is not currently hosted; the supported way to try this checkout is local
  execution.

## Documentation

- [Architecture](docs/architecture/README.md): component design and integration guides.
- [Domain model](docs/architecture/domain-model.md): shared entities and relationships.
- [Shared contracts](shared/README.md): schemas, examples, and validation.
- [Model development](docs/architecture/prediction-model-development.md): adapter and runner integration.
- [Season replay](docs/architecture/season-replay.md): historical prediction flow and provenance.
- [Backtesting](docs/architecture/backtesting.md): offline evaluation and metrics.
- [Code standards](docs/standards/README.md): language conventions and quality tooling.
- [Decision records](docs/decisions/README.md): documented architectural choices.
