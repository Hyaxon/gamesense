# Deployment runbook

The hosted application runs the Docker Compose stack on one Azure VM. Caddy serves
HTTPS and forwards to the frontend, which serves the app and proxies `/api` to the
backend. The reasons for this setup are in the
[hosting ADR](decisions/2026-12-08-hosting-on-an-azure-vm.md).

```text
browser ──HTTPS──▶ caddy :443 ──▶ frontend (nginx) ──/api──▶ backend ──▶ prediction
```

All commands below run in a terminal. Replace `gamesense-demo` with the DNS label you
choose; the examples use the `southcentralus` region.

## First deployment

### 1. Create the VM

Open [Azure Cloud Shell](https://shell.azure.com) (Bash), signed in with the Azure for
Students account, and run:

```bash
az group create --name gamesense-rg --location southcentralus
az vm create \
  --resource-group gamesense-rg --name gamesense-vm \
  --image Ubuntu2404 --size Standard_B2s \
  --admin-username azureuser --generate-ssh-keys \
  --public-ip-sku Standard --public-ip-address-dns-name gamesense-demo
az vm open-port --resource-group gamesense-rg --name gamesense-vm \
  --port 80,443 --priority 1010
```

The app's address is `https://gamesense-demo.southcentralus.cloudapp.azure.com`.
Azure for Students may refuse some regions or VM sizes; if so, repeat with another
nearby region and use that region in the address. Only ports 22 (SSH), 80, and 443
are open.

`--generate-ssh-keys` stores the SSH key in Cloud Shell. To connect from your own
computer instead, run the same commands with the [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli)
installed locally, or add your public key later with `az vm user update`.

### 2. Prepare the VM

```bash
ssh azureuser@gamesense-demo.southcentralus.cloudapp.azure.com

# 2 GB of swap, so image builds do not run out of memory.
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Docker Engine with Compose. Docker starts on boot.
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker azureuser
exit
```

Reconnect with `ssh` so the `docker` group applies.

### 3. Configure and start

```bash
git clone https://github.com/Hyaxon/gamesense.git
cd gamesense
cp .env.example .env
nano .env          # set SITE_ADDRESS to your DNS name
chmod 600 .env
docker compose up -d --build
```

`.env` sets `COMPOSE_FILE`, so every `docker compose` command on the VM uses both
`compose.yaml` and `compose.prod.yaml`. The first build takes several minutes.

### 4. Verify

```bash
docker compose ps                        # all four services "(healthy)"
docker compose logs caddy | grep -i certificate
curl -s https://gamesense-demo.southcentralus.cloudapp.azure.com/api/games | head -c 200
```

Startup ingestion, predictions, and the season replay take a few minutes after the
containers are healthy. Then open the address and check Games, Custom Predictor, and
Game History.

If the backend log shows `Current-season feed unavailable`, the live feed was down at
startup and only 2025 data is loaded. Restart the backend once the feed is back (see
[Recovery](#recovery)).

## Redeploy from `main`

```bash
cd ~/gamesense
git pull
docker compose up -d --build
docker image prune -f      # remove old images to save disk space
```

Compose recreates only the services whose image or settings changed. A backend
restart rebuilds its in-memory data, so pages may be empty for a few minutes.

## Roll back

```bash
cd ~/gamesense
git log --oneline -10            # find the last good commit
git checkout <commit>
docker compose up -d --build
```

To return to the latest version, run `git checkout main` and redeploy.

## Recovery

Every service restarts automatically after a crash, and all containers start again
after the VM reboots.

| Situation                                                    | Action                                    |
| ------------------------------------------------------------ | ----------------------------------------- |
| The live feed was down at startup; only 2025 games appear    | `docker compose restart backend`          |
| The `prediction` container restarted; custom predictions fail | `docker compose restart backend`          |
| Pages still show old or empty data after a restart           | Hard-refresh the browser (Ctrl/Cmd+Shift+R) |
| Anything else                                                | `docker compose logs <service>`, then `docker compose restart <service>` |

The backend must be restarted after Python restarts because Python keeps the data the
backend publishes in memory.

## Secrets

The app needs no secrets today: the data feed URL is public. All settings live in
`.env` on the VM, which is git-ignored. `.env.example` lists the settings.

- **Add or rotate a secret:** edit `.env` on the VM, then run `docker compose up -d`.
  Compose recreates the services whose settings changed.
- **Pass it to a service:** add the variable to that service's `environment` in
  `compose.yaml`, referencing `${NAME}` with no default, so the value only exists in
  `.env`.
- **Never commit `.env`.** Settings are read when containers start, not during image
  builds, so they do not appear in build logs or images.

## Stop and save credit

Stopping from inside the VM does not stop billing; deallocate it from Cloud Shell:

```bash
az vm deallocate --resource-group gamesense-rg --name gamesense-vm   # stop compute billing
az vm start --resource-group gamesense-rg --name gamesense-vm        # start again
```

The containers and data rebuild on start, and the address stays the same. When the
project is over, delete everything:

```bash
az group delete --name gamesense-rg
```

## Troubleshooting

- **The certificate is not issued.** Ports 80 and 443 must be open, and the DNS name
  must point at the VM (`nslookup <address>`). Check `docker compose logs caddy`.
  Let's Encrypt limits repeated failures, so fix the cause before restarting Caddy
  repeatedly.
- **The build fails or the VM freezes.** Check that swap is on (`swapon --show`) and
  disk space is free (`df -h`, `docker system prune`).
- **The site loads but data is empty.** Check `docker compose logs backend` for
  ingestion warnings, and see [Recovery](#recovery).
