# Symbiosis observatory and rollout

**Consumer Apps · CoinGecko × Superteam Long Tail.** The organizer's builder
kit gives the cutoff as **15 December 2026 at 23:59 UTC**, which is
**16 December at 00:59 in Belgrade**. Existing projects qualify with a distinct
feature built from 1 December. The track judges usefulness, use of CoinGecko
data, end-to-end execution, Solana integration and the three-minute demo.
[Official cutoff](https://faint-thicket-5vqq.here.now/start/index.html) ·
[Consumer Apps rules](https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/)

## Run locally

1. Install npm workspace dependencies with `npm ci`. Copy the matching API
   environment example and configure an isolated devnet database and stable
   Solana identity namespace. Normal API reads require `SPORE_ENV`,
   `SPORE_SOLANA_CLUSTER`, `SPORE_PROGRAM_ID` and `MONGODB_URI`. A real devnet
   birth additionally uses the existing server-mode setup in the README.
2. Set the API-only `COINGECKO_API_KEY`, `CRON_SECRET` and
   `SPORE_HABITAT_CUTOVER`. Use a fixed UTC ISO instant with milliseconds, for
   example `2026-12-10T12:00:00.000Z`. A blank cutover disables Symbiosis.
   For interactive local runs with Node 22.21+ or Node 24 behind a managed
   HTTP proxy, use its provisioned key binding, TLS trust and
   `NODE_USE_ENV_PROXY=1`. If the Cloud environment provisions the key as a
   matching HTTP placeholder, use the placeholder as the server variable.
   CoinGecko authenticates the `x-cg-pro-api-key` request header.
3. Run `npm run prepare:indexes -w @spore/api` with the API environment
   loaded. Mongo's built-in unique `_id` indexes cover catalogue days, scoped
   assignments, tracked pools and maintenance jobs. The index script adds
   catalogue chronology and the finalized-birth recovery scan.
4. Start the API with `npm run dev -w @spore/api -- --port 3001`. Place
   `SPORE_OBSERVATORY_API_ORIGIN=http://localhost:3001` in
   `apps/web/.env.local`, then start `npm run dev -w @spore/web` and open
   `/symbiosis`. Without an API origin override, the web app uses the public
   SPØR API. For mobile, use the existing devnet EAS profile and API URL.
5. Trigger `GET /api/internal/habitats/refresh` with a bearer
   `CRON_SECRET` to publish the first catalogue before cutover. Invoke this
   route from the approved environment's scheduler. A five-minute cadence
   targets recent observations for up to 50 tracked pools. A slower cadence
   works and naturally shows more last-known readings. The route returns
   sanitized maintenance outcomes. A UTC five-minute slot and minimum 65-second Mongo lease deduplicate
   concurrent invocations across instances. A validated empty catalogue records
   that day's result. A failed or structurally suspect attempt keeps the day
   eligible to retry.

## Assignment and freshness

- Discovery samples up to three pages of Solana Megafilter results. It validates
  32-byte canonical pool and token addresses, wrapped SOL or USDC quote mint,
  age from 1 to 30 days, at least $10,000 in pool reserves and at least $1,000
  in 24-hour volume. These thresholds guide discovery. If Megafilter is denied,
  the new-pools fallback covers the past 48 hours and may yield fewer
  eligible pools. Current observations come from the multi-pool endpoint.
  [Megafilter](https://docs.coingecko.com/reference/pools-megafilter) ·
  [New pools](https://docs.coingecko.com/reference/latest-pools-network) ·
  [Multi-pool observations](https://docs.coingecko.com/reference/pools-addresses)
- Catalogues use UTC dates and a publication timestamp recorded after discovery.
  They are scoped to the Solana deployment cluster and SPØR program namespace
  within the deployment database. Rows sort by canonical pool ID, with the
  newest observed duplicate winning. A fixed field-order tie-break covers
  duplicates with identical times. A catalogue is inserted once for the day.
- Catalogue hash v1 is SHA-256 of the UTF-8 JSON array
  `[1, scope, utcDay, source, publishedAtISO, rows]`. Each row is
  `[poolId, address, label, quote, observedAtISO, reserveUsd, volume24hUsd, transactions24h, priceMovement24hPct, poolAgeDays]`.
  Selection v1 hashes `[1, scope, organismIdentity, organismNumber, catalogueHash]`
  in the same way and takes the unsigned digest modulo the row count. The
  resulting association and initial observation are inserted as one unique
  document. Multiple organisms can share a pool. The algorithm is reproducible
  given the catalogue snapshot. Mongo enforces association uniqueness and
  SPØR operates the ingestion process.
- An eligible birth uses the most recent nonempty catalogue published in the
  preceding 24 hours. This is a prior catalogue observation. If none existed,
  the earliest nonempty catalogue published strictly after birth supplies the
  discovery observation. Until then the habitat is pending. Genesis and births
  before cutover have no Symbiosis association. Keep the configured cutover
  fixed once activated.
- Assignment runs after authoritative finalization using stored catalogues.
  The protected maintenance route scans verified finalized births in rolling
  batches. It also rotates groups of at most 50 tracked pools, retaining the
  latest timestamped observation separately. A 429 postpones provider calls
  according to `Retry-After` while local reconciliation continues.
- Reading timestamps represent SPØR's receipt of the provider response. The pool
  creation timestamp determines age. At five minutes the latest reading becomes
  last known. Missing metrics are neutral. Expression v1 uses capped logarithmic
  scales and reduced-motion preferences. Daily snapshots supply the historical
  baseline. Liquidity comes from observed pool reserves.
- The observatory returns at most ten recent finalized specimens, a selected
  specimen, its parent and up to twelve children. The API serves normalized
  application data and keeps provider responses private. Display attribution
  wherever market observations appear. Analyst access lasts through
  31 December 2026 under the hackathon terms. CoinGecko lists Analyst from
  **$129/month billed annually**. At five-minute intervals, one observation
  batch per tick plus daily discovery uses roughly 8,800–9,000 calls per month
  with continuous activity. Confirm paid terms and quotas in the account before
  enabling longer-term scheduling.
  [Pricing and attribution](https://www.coingecko.com/en/api/pricing)

## Verification commands

Run these commands with Node 24.

```sh
node --test apps/api/test/symbiosis.test.mjs
node --experimental-loader ./packages/shared/test/extensionless-loader.mjs --test packages/shared/test/*.test.mjs
SPORE_TEST_MONGO_PORT=27027 npx --yes tsx --test apps/api/test/symbiosis.mongo.test.mjs
npx tsc -p apps/mobile --incremental false
npm run build -w @spore/api
npm run build -w @spore/web
```

The Mongo test expects a local MongoDB on the supplied port and creates and
drops a process-specific synthetic test database. It never uses the app's
configured database. The API build uses the standard devnet environment
variables. Expo can bundle Android without a signing key using
`npx expo export --platform android` from `apps/mobile`.

## Demo and submission

- **0:00–0:30** Show a specimen breathing in the web observatory. Switch between
  baseline and latest so the same creature visibly responds. Point out the
  reading timestamp and attributed source.
- **0:30–1:40** On two authorized Seekers, release a spore, scan, and reveal the
  finalized child. Show its new habitat and the parent's specimen. Show the
  pending state if discovery is still in progress.
- **1:40–2:30** Open the child's bloodline in the observatory. Explain what
  Solana verifies, what SPØR records, and how CoinGecko shapes the creature's
  appearance. Leave the observatory URL on screen.

- [ ] Prepare indexes and configure a demo scheduler and a fixed cutover on an
  authorized deployment. Verify an eligible live catalogue and the first
  observation refresh.
- [ ] Run a genuine, labeled devnet birth and physical Seeker verification.
  Use authorized test accounts and capture the resulting real habitat.
- [ ] Publish a judge-accessible demo URL and review the public branch/repo.
- [ ] Add two to four genuine screenshots or GIFs to the README and record a
  publicly viewable demo under three minutes.
- [ ] Submit once to the Consumer Apps track before the official cutoff.

## Devnet rollout and device walkthrough

These steps apply to the approved **devnet** API, its own Mongo database and
a devnet web host. Start from an existing working server-mode devnet with
Seeker Zero bootstrapped. For a fresh environment, use the generated devnet
roles in [DEVNET_FRESH_SETUP.md](DEVNET_FRESH_SETUP.md) and the
server-mode settings in [the API template](../apps/api/devnet.env.example).
The legacy Anchor deployment steps in the fresh setup guide concern Anchor
mode. The current server-mode app uses its configured program ID as a stable
identity namespace.

1. On the devnet API host, set `SPORE_ENV=devnet`,
   `SPORE_SOLANA_CLUSTER=devnet`, and `SPORE_REPRODUCTION_MODE=server`.
   Match `SPORE_PROGRAM_ID` to the already bootstrapped devnet namespace.
   Use the existing authorized devnet Helius, Mongo, treasury, server-authority,
   and Test-SGT/sponsor configuration. Use the devnet API hostname for
   `SIWS_DOMAIN` and its HTTPS origin for `SIWS_URI` and
   `SPORE_METADATA_BASE_URI`. Leave all existing fee settings in place.
2. In that API's secret store, set `COINGECKO_API_KEY` and a separate strong
   `CRON_SECRET`. Set a **future** `SPORE_HABITAT_CUTOVER`, for example
   `2026-12-10T12:00:00.000Z`, then keep it fixed through the demo. Point
   `SPORE_OBSERVATORY_API_ORIGIN` on the web host at that exact devnet
   HTTPS API origin. Prepare indexes with the isolated API environment
   loaded using `npm run prepare:indexes -w @spore/api`.
3. For an approved Vercel Pro or Enterprise devnet project, add this entry
   to the existing cron list at rollout. Vercel's schedule is UTC and it
   supplies the `Authorization: Bearer <CRON_SECRET>` header to its Cron
   requests. Vercel Cron targets the production deployment of that **separate
   devnet project**. A branch-preview URL or a Hobby project needs an
   approved external scheduler sending the same HTTPS GET and header
   every five minutes. Scope the credential to the devnet scheduler.
   [Vercel cadence and limits](https://vercel.com/docs/cron-jobs/usage-and-pricing) ·
   [Vercel Cron security](https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs)

   ```json
   {"path":"/api/internal/habitats/refresh","schedule":"*/5 * * * *"}
   ```

4. Check `GET /api/health` for the intended API. Run one protected refresh
   before cutover. The first response should include `ran: true` and
   `published: true` if the UTC day has no snapshot. A duplicate trigger can
   return `ran: false` until the gate opens. Check
   `GET /api/habitats/proof?day=YYYY-MM-DD` for a nonempty preimage row array
   and confirm the source. If it is a valid empty day, verify the following
   UTC day's catalogue before testing a live assignment. For a manual check
   in Bash, set `DEVNET_API_ORIGIN` to the approved HTTPS origin and use:

   ```sh
   read -rsp "Devnet CRON_SECRET: " DEVNET_CRON_SECRET
   printf '\n'
   printf 'header = "Authorization: Bearer %s"\n' "$DEVNET_CRON_SECRET" |
     curl -sS --config - -w '\nHTTP %{http_code}\n' \
       "$DEVNET_API_ORIGIN/api/internal/habitats/refresh"
   unset DEVNET_CRON_SECRET
   ```

5. In `apps/mobile/.env.local`, copy the **public** devnet mobile template.
   Use the exact approved API origin in `EXPO_PUBLIC_SPORE_API_URL` and the
   same namespace in `EXPO_PUBLIC_SPORE_PROGRAM_ID`. Confirm devnet,
   `EXPO_PUBLIC_SPORE_REPRODUCTION_MODE=server`, and
   `EXPO_PUBLIC_SPORE_VISUAL_PREVIEW=false`. Existing EAS profiles pin
   their own API and program ID. Use a local build or an approved devnet
   profile whose resolved values match this backend.
6. **Physical Seeker.** Install the devnet Android build on the Seeker.
   For a local development build, enable USB debugging, connect it to
   the development machine, accept the debugging prompt, and check
   `adb devices -l`. From `apps/mobile`, run
   `npx expo run:android --device` and select the Seeker. If Metro is on
   the USB host and the app cannot load it, run
   `adb -s <seeker-serial> reverse tcp:8081 tcp:8081`.
   Use an authorized devnet wallet in the Mobile Wallet Adapter picker.
7. **Emulator.** Launch a Google APIs Android virtual device in Android
   Studio and confirm its serial in `adb devices -l`. Install an
   MWA-compatible devnet test wallet onto the AVD and select the emulator
   in `npx expo run:android --device`. Use
   `adb -s <emulator-serial> reverse tcp:8081 tcp:8081` if necessary.
   The app still talks to the authorized HTTPS devnet API. If the wallet
   picker has no compatible wallet, the emulator can cover layout only.
   Use a second physical device for the genuine birth in that case.
8. After cutover, sign in on the parent device with a test identity that
   already has an organism. Sign in on the child device using a different
   authorized devnet test wallet with a valid Test-SGT and no organism.
   Verify each wallet and network before proceeding. On the parent tap
   **Release spore**. Scan that QR on the child. For an emulator recipient,
   feed an image of the QR through its virtual camera. If camera capture
   is unreliable, switch roles so the physical Seeker scans the emulator's
   display, or use two physical devices.
9. On the child, review devnet and approve the intended reproduction in
   its wallet. Confirm the finalized birth and save only its public
   organism number and settlement signature. Open its habitat details.
   If the habitat is pending, wait for the next approved scheduler
   tick and reopen the specimen. Open the matching GeckoTerminal link.
10. Open `/symbiosis?specimen=<number>` and verify the source timestamp,
    baseline/latest comparison, parent and creature identity. Use the
    proof route below to reproduce the assignment. Check the public
    settlement signature on Solana devnet. Repeat with a fresh authorized
    child identity for a second genuine birth.

## Verify a published catalogue or assignment

Fetch exactly one `day` or `specimen` from the configured API.

```sh
curl -fsS "$DEVNET_API_ORIGIN/api/habitats/proof?specimen=2" -o /tmp/spor-proof.json
```

A day-only response contains the catalogue's hash and exact UTF-8 JSON
preimage. A specimen response also includes the finalized logical organism
identity, selection version, recorded timing and selected pool ID. The
endpoint uses the configured deployment scope, allows 20 requests per minute
per client per API instance and returns at most 60 catalogue rows and 64 KiB
of preimage.
It serves published normalized snapshot data. Confirm provider licensing for
public exposure of the proof before enabling it on the intended host.
The proof establishes reproduction of SPØR's recorded selection from that
snapshot. CoinGecko remains the observation source and SPØR operates publication.

```sh
node --input-type=module <<'JS'
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const { catalogue, assignment } = JSON.parse(readFileSync("/tmp/spor-proof.json", "utf8"));
const hash = (input) => createHash("sha256").update(input, "utf8").digest("hex");
const digest = hash(catalogue.preimage);
if (digest !== catalogue.hash) throw new Error("Catalogue hash mismatch");
const [version, scope, day, , , rows] = JSON.parse(catalogue.preimage);
if (version !== 1 || !Array.isArray(rows)) throw new Error("Unsupported catalogue");
if (assignment) {
  if (assignment.selectionVersion !== 1 || digest !== assignment.catalogueHash ||
      day !== assignment.catalogueDay || !rows.length) throw new Error("Assignment input mismatch");
  const pick = hash(JSON.stringify([1, scope, assignment.organismIdentity, assignment.organismNumber, digest]));
  const index = Number(BigInt("0x" + pick) % BigInt(rows.length));
  if (rows[index][0] !== assignment.poolId) throw new Error("Pool selection mismatch");
}
console.log(assignment ? "Catalogue and assignment verified" : "Catalogue verified");
JS
```

The [hardening report](SYMBIOSIS_HARDENING.md) contains the live provider check,
scheduler review and dependency exposure assessment.
