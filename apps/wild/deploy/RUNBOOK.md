# WILD public deployment

Run the WILD container and its TLS edge on a dedicated Linux host with Docker Engine and Compose v2. This stack has its own project, network, data directory and TLS volumes. Reserve ports 80 and 443 on that host and point a dedicated DNS name at it. Keep the app on the private Compose network because the TLS edge supplies its verified client network header.

## Before launch

Obtain approval and confirm the legal operator, privacy/support address, licensed provider use, encrypted persistent local storage, encrypted off-host backups, and policy sign-off. Confirm DNS, TLS, uptime checks and the on-call owner. Start a measured pilot with 2 vCPU, 2 GiB RAM and 20 GiB of encrypted local disk for the image, SQLite and daily operations. Keep at least 30% free and size off-host backups separately. Run one app replica on the same host as its SQLite volume. The volume requires local filesystem locking and persistence across container replacement.

## Build and configure

From the approved checkout, substitute the commit ID for RELEASE_SHA. Use the same built app and patched edge images for staging and production.

    git checkout RELEASE_SHA
    wild_release=$(git rev-parse --short=12 HEAD)
    docker build -f apps/wild/deploy/Dockerfile -t "spor-wild:$wild_release" .
    docker build -f apps/wild/deploy/Edge.Dockerfile -t "spor-wild-edge:$wild_release" .
    sudo install -d -m 0755 /srv/wild
    sudo install -o 1000 -g 1000 -m 0700 -d /srv/wild/data /srv/wild/backups
    sudo install -m 0644 apps/wild/deploy/compose.yml apps/wild/deploy/Caddyfile /srv/wild/
    sudo install -m 0600 apps/wild/deploy/wild.env.example /srv/wild/wild.env
    sudo install -m 0644 apps/wild/deploy/wild-backup.service apps/wild/deploy/wild-backup.timer /etc/systemd/system/

Edit **/srv/wild/wild.env** privately. Set **WILD_IMAGE** and **WILD_EDGE_IMAGE** to the two built release tags. Set **WILD_HOST** to the bare DNS name, and **WILD_PUBLIC_ORIGIN** to its canonical HTTPS origin with no trailing slash. Set **WILD_OPERATOR_NAME**, **WILD_CONTACT_EMAIL** and the approved **COINGECKO_API_KEY**. Generate **WILD_SECURITY_KEY** and **WILD_OPS_TOKEN** independently with **openssl rand -hex 32**. Store both in the private file and keep them out of shell transcripts and Git. The first signs ephemeral sightings and network groups. The second protects operational metrics. Compose supplies public mode and the absolute SQLite path inside its persistent mount.

| Setting | Default and use |
| --- | --- |
| WILD_PROVIDER_MINUTE_LIMIT and WILD_PROVIDER_DAILY_LIMIT | Upper caps of 12 per minute and 320 per 24-hour window. Lower them to fit your contracted allowance and other apps on the key. |
| WILD_METRICS_ENABLED | Off. Set to 1 after policy approval. The app honors DNT and GPC. |
| WILD_MIGRATE_LEGACY_SESSIONS | Off. Enable only for a short cutover on a trusted hostname with legacy WILD cookies. Visiting a habitat replaces a valid legacy cookie with the secure host-only cookie. |
| WILD_EDGE_IMAGE | The patched edge image built from the pinned Caddy base. Promote the same tested edge image to production. |
| NODE_USE_ENV_PROXY | Optional Node runtime environment proxy. Install that proxy’s CA separately and keep TLS verification enabled. |

Burn in against a separate staging hostname and disposable database. Use HTTPS for public-mode cookies and clipboard use. Run these steps only after approval.

    cd /srv/wild
    sudo docker compose --env-file wild.env config -q
    sudo docker compose --env-file wild.env up -d --wait
    curl --fail --silent https://wild.example.com/api/health/live
    curl --fail --silent https://wild.example.com/api/health/ready
    sudo systemctl daemon-reload
    sudo systemctl enable --now wild-backup.timer
    sudo systemctl start wild-backup.service
    sudo systemctl status wild-backup.timer --no-pager

Verify a first capture, Journal persistence after restart, sign-in, a public species card and sanctuary withdrawal on staging. Confirm the edge denies public access to **/api/ops**. Keep direct app ingress private. Treat the absence of a persistent writable WILD volume as a launch failure.

## Monitoring and provider data

Use 30-second HTTPS health checks from the existing monitor. Alert after two readiness failures, on failed backup service runs, when the latest off-host copy is more than two hours old, or at 70% disk use. Add host/edge latency and 5xx alerts without storing cookie values, headers, query strings, or bodies. Structured app events include startup, provider results and internal request failures. Watch sustained provider errors, shared cooldown after 429, and a last successful habitat survey older than 24 hours. Readiness remains healthy when CoinGecko is unavailable.

The protected ops endpoint provides schema, survey ages, provider budget and aggregate event counts. Query it inside the service without printing the token or publishing the port.

    sudo docker compose --env-file wild.env exec -T wild node -e 'fetch("http://127.0.0.1:3000/api/ops",{headers:{authorization:"Bearer "+process.env.WILD_OPS_TOKEN}}).then(async r=>{if(!r.ok)process.exitCode=1;else console.log(await r.text())})'

The app counts all upstream attempts across operations. Active jobs have a persisted lease. CoinGecko 429 triggers a shared cooldown. A cached habitat responds immediately and a bounded refresh runs after the response. A new weekly route needs eligible observations from all four habitats. A pinned route remains playable during an outage. Size the plan for up to 32 daily windows overlapping a 31-day billing month, or 10,240 raw attempts at 320/day before provider-specific credit multipliers and other apps on the key.

Confirm the derived displays and archived comparisons with the plan owner. Follow the display cache, encryption, breach response and termination deletion requirements. Assign an operator for account deletion requests, backup handling, public handle moderation and reporting. Suspend affected displays and coordinate data removal if provider rights end. [API terms](https://www.coingecko.com/en/api_terms) · [Attribution guide](https://brand.coingecko.com/resources/attribution-guide)

## Backup and restore

The timer makes an hourly online SQLite snapshot using SQLite’s backup API. It checks the snapshot, publishes atomically, refuses overwrites and keeps 14 days of snapshots locally. Configure an encrypted off-host backup job to copy completed wild-*.sqlite files and verify its restores in staging. Exclude the live DB, its journals and partial files. An hourly successful off-host copy targets an RPO of up to one hour.

From **/srv/wild**, select a verified backup and restore to a new filename. Stop both services and keep the old database and its WAL files together in quarantine before swapping in the restored file.

    sudo docker compose --env-file wild.env stop edge wild
    sudo docker compose --env-file wild.env run --rm --no-deps wild node /app/ops/backup.mjs check /backups/SELECTED.sqlite
    sudo docker compose --env-file wild.env run --rm --no-deps wild node /app/ops/backup.mjs restore /backups/SELECTED.sqlite /data/restore.sqlite
    wild_quarantine="/srv/wild/quarantine-$(date -u +%Y%m%dT%H%M%SZ)"
    sudo install -m 0700 -d "$wild_quarantine"
    for wild_file in wild.sqlite wild.sqlite-wal wild.sqlite-shm; do
      if sudo test -f "/srv/wild/data/$wild_file"; then
        sudo mv "/srv/wild/data/$wild_file" "$wild_quarantine/"
      fi
    done
    sudo mv /srv/wild/data/restore.sqlite /srv/wild/data/wild.sqlite
    sudo docker compose --env-file wild.env up -d --wait
    curl --fail --silent https://wild.example.com/api/health/ready
    sudo systemctl start wild-backup.service

Verify known collections and first claims after the restore. Keep the original snapshot and quarantined files until recovery is verified.

## Application rollback

Before each rollout, record the previous approved image tag and take a verified snapshot. Restore the previous approved **WILD_IMAGE** and, when rolling back the edge, **WILD_EDGE_IMAGE**. Then run **docker compose --env-file wild.env up -d --wait** and verify readiness and a known Journal read. Keep the current data if the previous image supports its schema. If restoration is required, follow the offline procedure and report expected loss of writes since the snapshot. Iteration 7 predates these launch safeguards. Keep its edge closed if using it for recovery.
