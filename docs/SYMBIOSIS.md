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
   sanitized maintenance outcomes. A five-minute Mongo gate deduplicates
   concurrent invocations across instances. An empty catalogue still records
   that day's result. A failed attempt leaves that day eligible to retry.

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
