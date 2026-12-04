# SPØR WILD

Explore four CoinGecko-powered Solana habitats, discover and collect living species, compare their observed expressions, and share species and expedition trails.

Drag empty water to search a habitat. Press and hold a moving creature, then follow it until the capture ring closes. A catch goes straight into My Journal. With the habitat surface focused, use the arrow keys to search and Enter or Space to capture the nearest creature. Capture Assist offers equivalent buttons. Reduced motion parks the wildlife and turns off the capture burst. Sound is optional.

The first visit opens on the title screen. After entering, the game remembers the last habitat in this browser. The habitat map opens over the dive. Today’s dive marks up to three species from an eligible CoinGecko survey and keeps that route fixed until midnight UTC. Previously collected species can still count toward the day’s route. My Journal shows habitat milestones, discovery achievements, and completed daily routes.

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

Open [the Creature Atlas](http://localhost:3000/creature-atlas) in development for the 48 reference species and their poses. The authored renderer is the default in the game.

The WILD-only SQLite database defaults to `apps/wild/data/wild.sqlite`. Set `WILD_DB_PATH` to an absolute path on a persistent local volume to keep it elsewhere. Keep the database private and use a SQLite-aware backup for the WAL database. When serving WILD through a reverse proxy, set `WILD_PUBLIC_ORIGIN` to the HTTPS origin with no trailing slash so mutation-origin checks, secure cookies, and public sharing previews use the correct address. Local HTTP is supported on loopback.

## Ecosystem rules

- Each habitat uses its own CoinGecko criteria and search order. The Shoals follow recently opened pools, the Reef follows long-established active pools, the Storm Belt follows unusually large 24-hour moves, and the Quiet Deep searches pools with low recorded activity. The survey shows the criteria in context.
- A canonical Solana mint indexes one registry entry. Its genome uses the same version-one derivation as First Contact. The registry pins the first observed eligible pool for that mint so later comparisons use a consistent source.
- Rarity describes the most recent 24-hour swap count in the pinned pool. Below 100 is Elusive, 100–999 is Uncommon, and at least 1,000 is Common. Missing counts are Unclassified.
- A successful capture writes the discovery, any first claim, the journal entry, and expedition progress in one transaction. Guests can name their expedition and keep the same discoveries, collection, and lineage. First Contact browser records remain a separate local archive.
- The WILD-only [authored Menagerie](creatures/authored/README.md) assembles cutouts into eight anatomical families from the existing mint genome. The art is independent of NFT artwork and market quality.
- Public profile and species links show verified records. An invited guest who captures a species adds that actual discovery to the inviter’s public trail. Handles and named field logs are public. The account uses a handle and passphrase, without an email address.
- Living expression combines the latest observed pool metrics with an earlier archived reading or a complete historical 24-hour window of hourly OHLCV bars. Motion, color, and glow respond to the readings while genetics stay fixed. When data is missing, the app keeps the last recorded observation where available and labels gaps explicitly.

## Runtime limits

This iteration uses a single SQLite database for one WILD deployment. Provider calls share persistent cooldowns and budgets of 12 per minute and 320 per 24-hour window. Habitats use one provider page per survey and refresh on demand after 30 minutes. A failed upstream call can fall back to a dated survey for up to 24 hours. Observation refresh batches at most 20 pinned pools, and species pages request historical data on demand. There is no continuous background polling of every species or email-based account recovery. Wildlife gets its positions from the local 2D simulation. Catch eligibility and progress are stored on the server, and each habitat draws from a bounded provider survey.
