# SPØR - Seeker Zero

> **It started with Seeker Zero.**

SPØR is a mobile-native onchain species built for Solana Seeker.

One Seeker releases a spore. Another scans it. A new organism is born - related to its parent, but mutated.

Every organism belongs to one shared bloodline beginning with:

**Seeker Zero · Organism #000000 · Generation 0**

```text
Own organism
→ Release spore
→ Another Seeker scans
→ Accept life
→ Child is born
→ Genome mutates
→ Bloodline grows
→ Spread again
```

Every organism has a deterministic 16-byte genome, a permanent place in the bloodline, and a frozen Metaplex Core NFT that acts as its birth certificate.

A child inherits its parent's genome and mutates exactly one gene, allowing the species to evolve while descendants remain visibly related.

## Features

- Seeker Genesis Token verification
- Seeker-to-Seeker QR reproduction
- deterministic genome mutation
- deterministic genome-driven organism rendering
- permanent ancestry back to Seeker Zero
- frozen Metaplex Core birth certificates
- 2-hour spore regeneration
- population and generation tracking
- Infection Map showing how the species spreads
- Outbreak season / points infrastructure and UI

Birth-location submission is optional and coarse. Public map regions are only exposed after enough births exist in that region.

SKR rewards and airdrops are planned as the reward layer around reproduction and Outbreak participation. SKR claiming and distribution are not currently enabled.

---

## App

The main mobile surfaces are:

- **Specimen** - your organism and reproduction state
- **Bloodline** - your ancestry and descendants
- **Spread** - population, deepest generation, Seeker Zero and Infection Map
- **Rank** - Outbreak / participation ranking

Authentication is wallet-only:

```text
Mobile Wallet Adapter
→ Sign In With Solana
→ SGT verification
→ SPØR session
```

The permanent SPØR identity is the **Seeker Genesis Token mint**, not the wallet address.

```text
1 valid SGT = maximum 1 organism
```

---

## Architecture

Current mainnet production uses **server-mode reproduction**.

The API reserves and finalizes births in MongoDB while the claimant signs the Solana transaction that transfers the birth fee and creates the frozen Metaplex Core asset.

After confirmation, the genome is deterministically mutated and the organism, bloodline and permanent metadata are finalized.

The legacy Anchor path is not called by current mainnet reproduction. `SPORE_PROGRAM_ID` remains a stable SPØR identity namespace.

### Stack

```text
Mobile      Expo + React Native + TypeScript + Skia
API         Next.js + TypeScript
Database    MongoDB + Mongoose
Solana      Mobile Wallet Adapter + Token-2022 + Metaplex Core
Indexing    Helius
Core logic  Rust + WASM
```

### Repository

```text
spore-seeker-zero/
├── apps/
│   ├── mobile/
│   ├── api/
│   └── web/
├── packages/
│   ├── shared/
│   └── spore-core-wasm/
├── crates/
│   ├── spore-core/
│   └── spore-core-wasm/
├── programs/
│   └── spore/
├── scripts/
└── docs/
```

npm workspaces:

```text
apps/mobile
apps/api
apps/web
packages/shared
packages/spore-core-wasm
```

---

# Getting Started

## Requirements

Recommended development environment:

- Git
- Node.js 22.13+
- npm
- JDK 17
- Android SDK / Android Studio
- EAS CLI 24.3.0+

Local EAS Android builds require **Linux or macOS**.

On Windows, use **WSL** with the JDK and Android SDK configured inside WSL.

---

## Clone & Install

```bash
git clone https://github.com/DjuraArchaeoloper/spore-seeker-zero.git
cd spore-seeker-zero
npm install
```

Run `npm install` once from the repository root. It installs all npm workspaces.

The committed WASM output is used during normal installation. Rust and Anchor tooling are only required when modifying those parts of the project.

---

# API

API source:

```text
apps/api/
```

Use the checked-in environment examples:

```text
.env.example
devnet.env.example
mainnet.env.example
```

Create your local file:

```text
apps/api/.env
```

Never commit it.

Core startup configuration includes:

```env
SPORE_ENV=
SPORE_SOLANA_CLUSTER=
SPORE_PROGRAM_ID=
MONGODB_URI=
```

Mainnet additionally requires the Helius, SIWS, treasury, birth-fee, metadata, server-authority and asset-derivation configuration documented in `mainnet.env.example`.

`SPORE_REPRODUCTION_MODE` defaults to `server`; mainnet only supports server mode.

Devnet Test-SGT and bootstrap configuration is documented in `devnet.env.example`.

Prepare MongoDB indexes from the repository root:

```bash
npm run prepare:indexes -w @spore/api
```

Run the API:

```bash
npm run dev -w @spore/api
```

Production API:

```text
https://api.sporseekerzero.fun
```

Useful public endpoints:

```text
GET /api/species
GET /api/organisms/:organismNumber
GET /api/nft/:organismNumber
GET /api/nft/:organismNumber/image
```

`GET /api/organisms/me` and reproduction endpoints require an authenticated SPØR bearer session.

---

# Mobile

SPØR uses Solana Mobile Wallet Adapter, so **Expo Go cannot run the real wallet flow**.

Use an Android custom build on a Seeker or another compatible Android device.

From:

```bash
cd apps/mobile
```

Build profiles:

```text
development → devnet development-client APK
preview     → devnet internal APK
dapp-store  → mainnet APK
production  → mainnet store build / AAB
```

Android packages:

```text
SPØR Dev → com.spor.seekerzero.dev
SPØR     → com.spor.seekerzero
```

This allows devnet and mainnet builds to exist on the same device.

Before building, make sure stale mobile environment overrides are not present:

```bash
for v in $(env | cut -d= -f1 | grep '^EXPO_PUBLIC_SPORE_'); do
  unset "$v"
done
```

The selected EAS profile supplies the correct mobile environment.

---

## Build Devnet APK

```bash
npx eas-cli build \
  --platform android \
  --profile preview \
  --local \
  --output ./spor-devnet.apk
```

Output:

```text
apps/mobile/spor-devnet.apk
```

---

## Build Mainnet APK

```bash
npx eas-cli build \
  --platform android \
  --profile dapp-store \
  --local \
  --output ./spor-mainnet.apk
```

Output:

```text
apps/mobile/spor-mainnet.apk
```

The `dapp-store` and `production` profiles connect to live mainnet infrastructure and may spend real SOL.

---

## Development With Metro

First build and install the development client:

```bash
npx eas-cli build \
  --platform android \
  --profile development \
  --local \
  --output ./spor-dev-client.apk
```

Install it on the Android device, then run:

```bash
npx expo start --dev-client
```

For the real wallet / SGT flow, use a Seeker or another Android device with a compatible Solana wallet.

Optional type check:

```bash
npx tsc --noEmit
```

---

# Production

SPØR is live on Solana mainnet in server reproduction mode with:

```text
Seeker Zero
Organism #000000
Generation 0
```

Current mainnet birth fee:

```text
0.02 SOL
20,000,000 lamports
```

Current server-mode validation cap:

```text
0.1 SOL
100,000,000 lamports
```

The legacy Anchor path retains its older fee limit and is not used for current production births.

`SPORE_METADATA_BASE_URI` must be the stable HTTPS API origin without a trailing slash:

```text
https://api.sporseekerzero.fun
```

Permanent organism metadata is derived as:

```text
{base}/api/nft/{organismNumber}
```

The treasury, birth fee and metadata base URI are copied into the canonical Species state during the one-time Seeker Zero bootstrap.

Changing those environment variables later does not automatically change the live Species configuration.

---

# Security

Never commit or expose:

- `.env` files
- MongoDB credentials
- Helius secrets
- server-authority private keys
- asset-derivation secrets
- sponsor/private-key material

`SPORE_TREASURY` is a **public address**. No treasury private key belongs in API configuration.

Every `EXPO_PUBLIC_*` variable is embedded in the Android application and must be treated as public.

Never put private keys, backend secrets, privileged RPC credentials or Helius secrets in mobile environment variables.

Seeker Zero bootstrap is a **one-time deployment operation** and is not required for normal cloning, development or builds.

---

## Philosophy

SPØR is not a generic Web3 game.

There is no marketplace, XP grind or pay-to-win biology.

The product is the species itself:

> **one organism → one spore → one new Seeker → one growing bloodline**

**It started with Seeker Zero.**
## Symbiosis · Long Tail Consumer Apps entry

Symbiosis is the feature added for the December 2026 Long Tail build window.
A finalized SPØR birth can discover a Solana liquidity pool as its habitat.
The mobile specimen breathes and glows with the latest pool observation. The
read-only observatory at `/symbiosis` opens the same organism and bloodline
without a Seeker or a wallet.

### How CoinGecko API is used

The API builds a daily catalogue of young Solana pools from CoinGecko Megafilter
and refreshes tracked pools in batches. Reserves, volume, swaps, absolute price
movement and age shape the creature's presentation. Baseline and current readings
have distinct timestamps and linked CoinGecko attribution.

### How Solana is used

Mobile reproduction uses SGT identity and a confirmed Solana settlement to create
a frozen Metaplex Core birth certificate. The SPØR server finalizes the genome
and bloodline. Symbiosis tracks real Solana pools and records the habitat
association in MongoDB.

See [the Symbiosis runbook](docs/SYMBIOSIS.md) for local setup, verification,
the demo sequence and submission checklist.
