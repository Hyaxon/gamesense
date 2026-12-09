# ADR: Hosting on a single Azure VM with Docker Compose

## Status

Proposed. Implemented for issue #125; pending team review.

## Context

The application must be reachable over HTTPS for the team, instructors, and the
2026-12-16 demo. #124 added container images and a Compose stack: an nginx frontend
that serves the built app and proxies `/api` to the Java backend, which calls the
Python prediction service.

Constraints:

- **Budget.** The team has an Azure for Students subscription with $100 of credit and
  no payment card. Spending must stay well inside that credit.
- **In-memory state.** Games, published snapshots, and predictions are held in memory
  and rebuilt at every backend start: ingestion, snapshot publication, startup
  predictions, and the season replay. A host that sleeps, scales to zero, or moves
  containers between machines would repeat that work on wake and serve empty or
  partial data meanwhile. Python's published snapshots are also lost if only Python
  restarts.
- **Three cooperating services.** The backend reaches Python by service name, and the
  frontend reaches the backend by service name. The hosted setup should match the
  local stack so a deployment problem can be reproduced on a laptop.
- **No custom domain.** HTTPS must work on a free platform-provided name.

## Decision

Run the existing Compose stack on one always-on Azure Linux VM.

- **VM:** Standard B2s (2 vCPU, 4 GB RAM) running Ubuntu 24.04 LTS, with a 2 GB swap
  file so image builds do not exhaust memory.
- **HTTPS:** a Caddy container (`compose.prod.yaml`, `Caddyfile`) listens on ports 80
  and 443 and forwards to the frontend. Caddy obtains and renews a Let's Encrypt
  certificate for the VM's free `<label>.<region>.cloudapp.azure.com` DNS name. The
  app and `/api` share one origin, so no CORS settings are needed.
- **Restarts:** every service uses `restart: unless-stopped`, and Docker starts on
  boot, so containers come back after a crash or a VM restart.
- **Configuration and secrets:** a git-ignored `.env` file on the VM, based on
  `.env.example`. The app currently needs no secrets; future ones go in the same file.
- **Deployment:** manual, from `main`, following `docs/deployment.md`. Images are
  built on the VM, so no container registry is needed.

### Cost

Approximate pay-as-you-go prices for a US region; confirm current figures in the
[Azure pricing calculator](https://azure.microsoft.com/pricing/calculator/):

| Resource                      | Approximate cost     |
| ----------------------------- | -------------------- |
| Standard B2s VM (Linux)       | ~$0.04/hour, ~$30/month |
| 30 GB OS managed disk         | ~$2–6/month          |
| Standard static public IP     | ~$4/month            |

Running continuously from setup through the demo costs well under $25. Deallocating
the VM afterwards stops the compute charge; the disk and IP continue to bill until the
resource group is deleted.

### Alternatives considered

- **Managed container platforms (for example Azure Container Apps or App Service).**
  They remove VM upkeep, but scale-to-zero or instance moves would rebuild the
  in-memory state, and running three services with private networking needs more
  platform-specific configuration than the existing Compose file.
- **Free hosting tiers that sleep when idle.** Each wake would restart ingestion and
  the replay, so pages would load empty during a demo.
- **Kubernetes.** Far more setup than three containers on one machine need.

## Consequences

- One `docker compose up -d --build` deploys the same stack the team runs locally.
- The VM is a single point of failure, with no high availability or autoscaling (out
  of scope for #125). A VM restart rebuilds all in-memory data, which takes a few
  minutes.
- The team maintains the VM: operating system updates, disk space, and Docker.
- If the live feed is down when the backend starts, the backend serves the packaged
  2025 data until it is restarted after the feed recovers.
- If only the prediction container restarts, custom predictions fail until the backend
  is restarted, because Python loses its published snapshots. Game data is unaffected.
  The runbook covers both cases.
- After the demo, deallocate the VM or delete the resource group to stop spending
  credit.
