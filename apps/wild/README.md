# SPØR WILD · The Living Ecosystem

Explore four CoinGecko-powered Solana habitats, discover and collect living species, compare their observed expressions, and share species and expedition trails.

Use the world chart to travel between habitats. Follow a trace or approach the creature in view, then attune and record the encounter in My Journal. The Field Guide tracks how many registered species you have collected and can search across the shared catalogue. Species with comparable observations have an Earlier and Now view and a replay. Sound is optional, and the encounter respects the browser’s reduced-motion setting.

## Run locally

Use Node.js 24 and run these commands from the repository root on `feat/wild`.

```sh
npm ci --workspace @spore/wild --workspace @spore/shared
cp apps/wild/.env.example apps/wild/.env.local
```

Set `COINGECKO_API_KEY` in `apps/wild/.env.local` to a CoinGecko Pro key with Onchain trending pools, Megafilter, pool observations, and OHLCV access. Start the app and open [localhost:3000](http://localhost:3000).

```sh
npm run dev --workspace @spore/wild
```

For a production-mode check, stop the dev server and run:

```sh
npm test --workspace @spore/wild
npm run build --workspace @spore/wild
npm run start --workspace @spore/wild
```

The WILD-only SQLite database defaults to `apps/wild/data/wild.sqlite`. Set `WILD_DB_PATH` to an absolute path on a persistent local volume to keep it elsewhere. Keep the database private and use a SQLite-aware backup for the WAL database. When serving WILD through a reverse proxy, set `WILD_PUBLIC_ORIGIN` to the HTTPS origin with no trailing slash so mutation-origin checks, secure cookies, and public sharing previews use the correct address. Local HTTP is supported on loopback.

## Ecosystem rules

- Each habitat uses its own CoinGecko criteria and search order. The Shoals follow recently opened pools, the Reef follows long-established active pools, the Storm Belt follows unusually large 24-hour moves, and the Quiet Deep searches pools with low recorded activity. The survey shows the criteria in context.
- A canonical Solana mint indexes one registry entry. Its genome uses the same version-one derivation as First Contact. The registry pins the first observed eligible pool for that mint so later comparisons use a consistent source.
- Rarity describes the most recent 24-hour swap count in the pinned pool. Below 100 is Elusive, 100–999 is Uncommon, and at least 1,000 is Common. Missing counts are Unclassified.
- A verified scan creates a server-side discovery. A unique first claim per mint is awarded in the same database transaction. Collecting adds the verified discovery to the explorer’s field log. Guests can name their expedition and keep the same discoveries, collection, and lineage. First Contact browser records remain a separate local archive.
- Public profile and species links show verified records. An invited guest who scans a species adds that actual discovery to the inviter’s public trail. Handles and named field logs are public. The account uses a handle and passphrase, without an email address.
- Living expression combines the latest observed pool metrics with an earlier archived reading or a complete historical 24-hour window of hourly OHLCV bars. Motion, color, and glow respond to the readings while genetics stay fixed. When data is missing, the app keeps the last recorded observation where available and labels gaps explicitly.

## Runtime limits

This iteration uses a single SQLite database for one WILD deployment. Provider calls share persistent cooldowns and budgets of 12 per minute and 320 per 24-hour window. Habitats use one provider page per survey and refresh on demand after 30 minutes. A failed upstream call can fall back to a dated survey for up to 24 hours. Observation refresh batches at most 20 pinned pools, and species pages request historical data on demand. There is no continuous background polling of every species or email-based account recovery.
