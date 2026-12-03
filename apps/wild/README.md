# SPØR WILD · First Contact

WILD is a standalone Next.js app in the SPØR monorepo. Explore the Violet Veil, scan a signal to reveal its species, and add it to your local field log.

## Run locally

Use Node.js 24 and run these commands from the repository root on `feat/wild`.

```sh
npm ci --workspace @spore/wild --workspace @spore/shared
cp apps/wild/.env.example apps/wild/.env.local
```

Set `COINGECKO_API_KEY` in `apps/wild/.env.local` to a CoinGecko Pro key with access to the Onchain trending pools endpoint. Start the app and open [localhost:3000](http://localhost:3000).

```sh
npm run dev --workspace @spore/wild
```

For the production build, stop the dev server and run these commands.

```sh
npm test --workspace @spore/wild
npm run build --workspace @spore/wild
npm run start --workspace @spore/wild
```

## Field behavior

- The server samples one page of CoinGecko’s trending Solana pools. A pool qualifies when CoinGecko supplies a canonical base-token mint, a token name and symbol, and positive liquidity. If several pools represent the same mint, WILD keeps the reading from the most liquid pool in that response.
- The Solana mint is the species ID. A versioned SHA-256 seed becomes a 16-byte genome for the existing SPØR morphology and portrait system. Token names, market readings, and pool changes do not affect it.
- The feed refreshes on demand after two minutes. A provider failure can return a dated, explicitly labeled snapshot for up to 24 hours from process memory. On a cold failure, exploration offers a retry. The local collection stays available.
- The field log stores each mint once in this browser’s local storage. It keeps the CoinGecko reading and local discovery time from the moment of collection. Clearing site data removes the log. If storage is blocked, the log lasts for the current visit.
