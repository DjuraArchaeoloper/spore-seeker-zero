# SPØR WILD

**Every Solana token is a creature. Catch them on your Seeker.**

> **Hackathon submission: branch [`feat/wild-mobile`](https://github.com/DjuraArchaeoloper/spore-seeker-zero/tree/feat/wild-mobile).** `master` is the earlier SPØR / Seeker Zero app and does not contain WILD.
>
> **APK:** [`spor-wild-release.apk`](https://github.com/DjuraArchaeoloper/spore-seeker-zero/releases/download/v1.0.1-longtail-hackathon/spor-wild-release.apk) from the GitHub Release [`v1.0.1-longtail-hackathon`](https://github.com/DjuraArchaeoloper/spore-seeker-zero/releases/tag/v1.0.1-longtail-hackathon) (64,089,338 bytes, SHA-256 `0c7eadc0039fea04453964cfc2b0f77620fc6dc0474c1cbece8a9532d5f691b9`). **Server:** <https://spor-wild.vercel.app>.

<p align="center">
  <img src="apps/wild-mobile/docs/screens/run3/hero.gif" alt="Catching a creature in the Storm Belt, the sticker reveal and the album" width="320" />
</p>

SPØR WILD turns live Solana market data into a creature-collecting game. Four habitats fill up with real tokens: brand-new pools, long-running ones, today's biggest movers and the rarely traded. Each token is drawn as a one-of-a-kind creature, derived from its mint. Hold to catch it, get a die-cut sticker for your album, and come back tomorrow: the market moved, so the wild did too. It's free to play, there's no account, and catching never buys, sells or holds a token.

<p align="center">
  <img src="apps/wild-mobile/docs/screens/run3/catch-storm.png" alt="Storm Belt habitat with today's biggest movers" width="200" />
  <img src="apps/wild-mobile/docs/screens/run3/reveal-world-first.png" alt="World-first reveal with stamp and foil" width="200" />
  <img src="apps/wild-mobile/docs/screens/run3/friend-qr.png" alt="Show a creature to a friend as a QR code" width="200" />
  <img src="apps/wild-mobile/docs/screens/run3/welcome.png" alt="Welcome screen" width="200" />
</p>

- **Android app:** [`apps/wild-mobile`](apps/wild-mobile). Expo SDK 58, React Native, Skia, Mobile Wallet Adapter. Release package `com.spor.wild`.
- **Server:** [`apps/wild`](apps/wild). Next.js on Vercel (`spor-wild.vercel.app`) with Turso (libSQL). It also serves the original WILD web field.
- **Shared creature core:** [`packages/shared/src/wild`](packages/shared/src/wild). One genome and renderer for web and Seeker, plus the scan parser.
- **The original SPØR / Seeker Zero project** (the onchain organism this repo began with) is documented in [docs/SPOR_SEEKER_ZERO.md](docs/SPOR_SEEKER_ZERO.md).

## New work since Dec 1

This repository already held SPØR (Seeker Zero): `apps/mobile`, `apps/api`, `apps/web`, `programs/`. That work shipped before the hackathon window. SPØR WILD is new.

| | Where | Commits |
| --- | --- | --- |
| **Predates Dec 1** | SPØR Seeker Zero: Anchor program, API, web, the published `com.spor.seekerzero` app | up to `9d74aee` (2026-10-05) |
| New, Dec 2–3, SPØR side | Symbiosis habitat discovery for existing SPØR organisms (`apps/mobile`, `apps/api`, `apps/web`) | `3b9317c` … `33709ae` |
| **New, Dec 3: WILD web** | `apps/wild` field experience, ecosystem, CoinGecko surveys | `8f2b996` onward |
| **New, Dec 6: WILD mobile** | `apps/wild-mobile`, scaffolded from the official Solana Mobile template (`a76aae4`), plus the native API, Turso storage and the shared creature core | `a76aae4..HEAD` |
| **New, Dec 7: Run 3** | Painterly lit habitats, reveal choreography, sound, devnet world-first seal, Show to a friend, release build | `02a0448` … `HEAD` (release APK built from `178b87d`) |

To list the commits: `git log --oneline a76aae4^..HEAD` (mobile, from the template) and `git log --oneline --since=2026-12-01` (everything in the window). Nothing in `apps/mobile`, `apps/api`, `apps/web` or `programs/` was changed for WILD.

## How the CoinGecko API is used

All market data comes from CoinGecko's on-chain (GeckoTerminal) API, called **server-side only**. The key never reaches the app or the web bundle.

| What the player sees | Endpoint |
| --- | --- |
| **Shoals**: brand-new tokens (pools under 7 days old, $500+ liquidity) | `GET /onchain/pools/megafilter?networks=solana&pool_created_hour_max=168&reserve_in_usd_min=500&sort=pool_created_at_desc` |
| **Fossil Reef**: long-running tokens (90+ days, $10k+ liquidity, $20k+ daily volume) | `GET /onchain/pools/megafilter?…&pool_created_hour_min=2160&reserve_in_usd_min=10000&h24_volume_usd_min=20000` |
| **Storm Belt**: today's biggest movers | `GET /onchain/networks/solana/trending_pools?duration=24h` |
| **Quiet Deep**: rarely traded tokens | `GET /onchain/pools/megafilter?…&reserve_in_usd_max=80000&sort=h24_volume_usd_asc` |
| A creature's mood, rarity and "since you caught it" | `GET /onchain/networks/solana/pools/multi/{pools}` |
| The species page's 48-hour motion | `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour` |
| **Scan to Discover**: any token's QR (an address or Solana Pay `spl-token`) | `GET /onchain/networks/solana/tokens/{mint}/pools` |

- **Rarity** is observed activity: fewer than 100 swaps in 24 h is *Elusive*, 100–999 *Uncommon*, 1,000+ *Common*. 
- **Living expression** (same rules as the WILD web): in the field a creature swims faster when its pool's latest 24 h swap count is high and sways wider when its 24 h price move is large. On its species page it glows brighter or dimmer as pool volume rises or falls against an earlier reading (an archived survey, else the hourly bars of the day before), its hue shifts with the price move, and the page names the change with both reading times. Identity never changes; with no fresh reading a creature moves at its natural pace.
- **Identity is the mint**, so the same token is always the same creature. Market data only decorates it. Missing data stays missing: nothing is relabelled as live, and **no reading older than 24 h is ever shown** (CoinGecko API Terms s.6.1).
- **Budget:** CoinGecko calls are coordinated in the database across serverless instances, with per-minute and daily ceilings, de-duplicated jobs and backoff. A daily cron pre-warms every habitat.
- Attribution "Data provided by CoinGecko", linking to <https://www.coingecko.com/en/api>, appears wherever market data does. See [apps/wild/docs/COINGECKO_COMPLIANCE.md](apps/wild/docs/COINGECKO_COMPLIANCE.md).

## How Solana Mobile is used

| Feature | How |
| --- | --- |
| **Built on the Solana Mobile template** | Scaffolded with `solana-mobile create` (expo-kit-wallet). Wallet UI + `@solana/kit` + Mobile Wallet Adapter. |
| **Save your collection: signed save and restore** | Sign In With Solana through MWA. The server issues the SIWS payload and checks the signature, then links the wallet. Reinstall the app, sign in with the same wallet, and the album comes back. A signature only: no transaction, no fee. Wallets without native sign-in get the server's exact SIWS text signed in one MWA session. |
| **Seeker Genesis Token** | After saving, the server checks the saved wallet for the SGT (mainnet, read-only via Helius; there is no devnet bypass) and shows a *Verified Seeker* stamp. |
| **Companion from a Metaplex Core asset** | If the saved wallet owns a SPØR organism (a frozen Metaplex Core NFT), that organism swims beside you while you catch, drawn from its genome. |
| **World-first seal on devnet** | Be first to catch a species and you can seal it: the server builds a devnet Memo transaction `SPOR-WILD:first:{mint}:{explorerIdHash}:{captureHash}`, paid by its own fee payer, with your saved wallet as a required signer. Your wallet signs with MWA `signTransactions` (never sign-and-send). The server checks the message byte for byte and your signature, co-signs, submits and confirms. Then the app shows *Sealed on Solana* with an Explorer link. One seal per world first. Example, sealed from the release APK with the MWA Fake Wallet: [`Uagx3b…YrGd`](https://explorer.solana.com/tx/Uagx3b3GUwRLjAP3bsocyaNt8DDhsZCx2vQp8wLY1YsFk6JE9EzGaCqNedaqUS7kV9ouN72zG2UnSr2nQv7YrGd?cluster=devnet) (memo `SPOR-WILD:first:9V4iZc…Duns:…`). |
| **Seeker performance** | The lit habitat scenes (painted plate, light shafts, motes, vignette, contact shadows, colour bounce) hold **120 FPS on the Seeker with 12 creatures + the SPØR companion** (release build, 5 s windows: 120.4, 120.4, 120.0, 120.2, 120.2; 8 ms frames). See [the perf notes](apps/wild-mobile/docs/design/README.md#run-3-lit-scenes-on-the-seeker). |
| **Android asset links** | `https://spor-wild.vercel.app/.well-known/assetlinks.json` vouches for `com.spor.wild` (release cert) and `com.spor.wild.dev`, so wallets can verify the app's identity. |

## Install and test (judges)

**You need:** an Android phone (a Solana Seeker is ideal) or an emulator, and for the wallet features a Mobile Wallet Adapter wallet: Seed Vault on Seeker, Phantom or Solflare, or the MWA Fake Wallet on an emulator.

1. Download [`spor-wild-release.apk`](https://github.com/DjuraArchaeoloper/spore-seeker-zero/releases/download/v1.0.1-longtail-hackathon/spor-wild-release.apk) from the GitHub Release [`v1.0.1-longtail-hackathon`](https://github.com/DjuraArchaeoloper/spore-seeker-zero/releases/tag/v1.0.1-longtail-hackathon) and check it against the `.sha256` next to it (`0c7eadc0…f691b9`). Or build it yourself (below).
2. Turn on USB debugging (Settings → About → tap Build number 7 times → Developer options → USB debugging), then run:
   ```powershell
   adb install -r spor-wild-release.apk
   ```
   It installs as **SPØR WILD** (`com.spor.wild`), next to any SPØR app.
3. **First minute:** open it, tap *Catch your first creature*, then press and hold the ring until it closes. You get the sticker reveal, the album, and the next objective.
4. **Habitats:** switch between Shoals, Reef, Storm and Deep. Storm Belt shows today's real biggest movers.
5. **Scan:** the Scan button reads any Solana token QR (an address or a Solana Pay link with `spl-token`). Test codes: [apps/wild-mobile/docs/demo-qr](apps/wild-mobile/docs/demo-qr). WILD refuses links, SOL transfers and transaction requests, and never opens or signs them.
6. **Show to a friend:** open a creature you caught → *Show to a friend*. A second phone scans the QR with WILD's Scan and gets its own encounter.
7. **Save your collection:** Me → *Save to wallet* → approve in your wallet. Then uninstall, reinstall, and use *Restore with your wallet*.
8. **World first:** catch a species nobody has caught (the reveal says *World first!*), then tap *Seal on Solana* and sign. Open the Explorer link (devnet).

Step-by-step Seeker notes: [apps/wild-mobile/docs/INSTALL.md](apps/wild-mobile/docs/INSTALL.md).

## Architecture

```mermaid
flowchart LR
  subgraph Seeker["Seeker / Android: apps/wild-mobile"]
    UI["Expo Router screens<br/>Skia habitats + creatures"]
    MWA["Mobile Wallet Adapter<br/>(Wallet UI + @solana/kit)"]
    Scan["Camera QR scan<br/>(parse only, never opens or signs)"]
  end
  Wallet["Wallet app<br/>Seed Vault / Phantom / Solflare"]
  subgraph Vercel["spor-wild.vercel.app: apps/wild (Next.js)"]
    API["/api/mobile/v1<br/>bearer tokens, single-use grants,<br/>DB-counted rate limits"]
    Cron["Daily prewarm cron"]
  end
  DB[("Turso / libSQL<br/>explorers, catches, world firsts,<br/>surveys ≤24 h, seals")]
  CG["CoinGecko on-chain API<br/>(server-side key)"]
  Helius["Helius, mainnet read-only<br/>SGT + SPØR Core companion"]
  Devnet["Solana devnet<br/>Memo seal"]
  Shared["packages/shared/src/wild<br/>genome, renderer, scan parser"]

  UI -->|HTTPS JSON| API
  Scan --> UI
  UI --- Shared
  API --- Shared
  MWA <-->|sign in / sign seal| Wallet
  UI --> MWA
  API --> DB
  Cron --> API
  API -->|surveys, pools, OHLCV| CG
  API -->|after Save| Helius
  API -->|co-sign + submit| Devnet
```

## Environment setup

Both apps ship a `.env.example`. **Secrets live only in the server environment.** The app gets nothing but the public server URL (`EXPO_PUBLIC_*`).

**Server**, [`apps/wild/.env.example`](apps/wild/.env.example) → copy it to `apps/wild/.env.local`:

| Variable | Purpose |
| --- | --- |
| `COINGECKO_API_KEY` | CoinGecko API key (server only) |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Database. Without them a local SQLite file at `data/wild.db` is used |
| `HELIUS_API_KEY` | Mainnet read-only checks for the SGT and the SPØR companion |
| `WILD_SECURITY_KEY` | 32-byte hex HMAC key (sightings, creature codes) |
| `WILD_SEAL_FEE_PAYER` | Devnet-only fee payer for world-first seals (base58 or JSON byte array). Fund it at <https://faucet.solana.com> |
| `WILD_OPS_TOKEN`, `CRON_SECRET` | Ops endpoint and cron authentication |

```powershell
npm ci
```

```powershell
npm run dev --workspace @spore/wild
```

```powershell
npm test --workspace @spore/wild
```

The server suite is 65 tests, all passing on 2026-12-07 (node:test), including the seal (6), Show to a friend (3) and guest-limit tests. The app is checked with `npx tsc --noEmit` and ESLint in `apps/wild-mobile`.

**App**, [`apps/wild-mobile/.env.example`](apps/wild-mobile/.env.example). The build scripts set these:

```powershell
cd apps/wild-mobile; npm ci
```

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-preview-apk.ps1 -ApiUrl https://spor-wild.vercel.app -Clean
```

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-release-apk.ps1
```

The release script signs with a keystore kept **outside the repo** (`%USERPROFILE%\.spor-wild\release\`). See [apps/wild-mobile/docs/DAPP_STORE.md](apps/wild-mobile/docs/DAPP_STORE.md).

## Known limitations

- **Android only.** Mobile Wallet Adapter has no iOS equivalent. The game runs on Solana **devnet**: the seal and wallet sign-in use devnet, while SGT and companion checks read mainnet.
- **The Seeker Wallet blocks the devnet seal.** Its scam protection rejects the seal transaction ("Scam site detected"; the app shows "No seal this time. Your world first is still yours."). Use **Solflare on devnet** instead: verified on the Seeker (seals `2CpmyR…cVgC` and `55Azuj…ApPX`, the second signed in with the Seeker Wallet and sealed in Solflare). Solflare adds priority-fee instructions before signing, which the server accepts within a cap. Sign-in and Save work with the Seeker Wallet. WILD never switches the seal to mainnet.
- **World-first seal needs a funded fee payer.** The devnet fee payer holds 1 SOL; a seal costs 10,000 lamports (two signatures), so about 100 seals per 0.001 SOL. If it ever runs dry, the app says sealing is "resting" and the world first is kept, to be sealed later. The public devnet RPC faucet is closed, so top it up at faucet.solana.com.
- **Market freshness.** Habitats refresh about every 30 minutes on demand, plus a daily pre-warm. If CoinGecko is unreachable and nothing under 24 h old is cached, habitats show "last seen" or an honest "the wild is quiet" message, never invented creatures.
- **Guest explorers live on the device** until saved to a wallet. Uninstalling an unsaved explorer loses its album.
- **The MWA Fake Wallet** (emulator testing) issues a new account per fresh authorization. WILD reuses the cached authorization so save, remove and seal stay on one account.
- CoinGecko terms: open questions about derived game mechanics are listed in [the compliance notes](apps/wild/docs/COINGECKO_COMPLIANCE.md).

## Attribution

Market data: **[Data provided by CoinGecko](https://www.coingecko.com/en/api)**. SPØR WILD is not affiliated with or endorsed by CoinGecko. Sound effects are synthesized for this project and released under CC0 ([licenses](apps/wild-mobile/assets/sfx/LICENSES.md)). Built on the [Solana Mobile](https://solanamobile.com) Expo template.

## Disclaimer

SPØR WILD is a game. Creatures are game characters generated from public token data. Catching, collecting, sealing or sharing a creature never buys, sells, holds or recommends any token. Rarity describes observed trading activity, not value, and nothing here is financial advice. Market data may be delayed or wrong. Devnet transactions have no monetary value.
