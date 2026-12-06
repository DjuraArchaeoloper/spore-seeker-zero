# WILD native API — `/api/mobile/v1`

The contract between the SPØR WILD Android app (`apps/wild-mobile`) and the WILD server (`apps/wild`). Handlers live in `lib/server/mobile-api.ts`; the route files under `app/api/mobile/v1/` only wrap them. Contract tests: `test/mobile.test.mjs`.

## Principles

- **The server decides what can be caught.** A client gets a single-use *encounter grant* for a mint the habitat offers right now, and can capture only with that grant. A client cannot create discoveries, collection entries, world-firsts or points.
- **Identity is the mint.** Species are keyed by canonical Solana mint address only, never by symbol. `genome` is derived from the mint (`genomeForMint`) and never changes; market data only changes temporary expression.
- **Missing data stays missing.** Observation fields are `null` when CoinGecko did not report them. Old observations are labelled with their time, never relabelled as live.
- **Catching is not buying.** No endpoint buys, sells, transfers or grants any token. Responses carry a `notice` saying so.
- **Attribution travels with the data.** Every data-bearing response includes `attribution: { text: "Data provided by CoinGecko", url: "https://www.coingecko.com/en/api" }`. Clients must show it near the data.

## Authentication

- `POST session/guest` returns an opaque bearer token: 32 URL-safe characters, random, valid for 90 days. Only its SHA-256 hash is stored.
- Send it as `Authorization: Bearer <token>`. It is never a cookie, so browser CSRF protections are unaffected. No CORS headers are sent.
- Mobile tokens are a separate table from browser sessions. Neither works in place of the other.
- `POST session/revoke` revokes the presented token. The explorer and collection remain.
- Store the token in `expo-secure-store` (Android Keystore-backed). Never in AsyncStorage or MMKV.
- No wallet is needed to play. "Save your collection" (Sign In With Solana, below) attaches a verified wallet to the explorer. A restore or switch issues a new token for the wallet's explorer and revokes the presented one.

## Errors

Errors use `{ "error": { "code": string, "message": string } }`. Status codes:

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `invalid_request`, `invalid_mint` | Malformed body or address |
| 401 | `unauthorized` | Missing, expired or revoked token |
| 404 | `unknown_species` | WILD has never seen this mint in a habitat |
| 409 | `unavailable` | The habitat does not offer this mint now |
| 409 | `grant_invalid` | The grant is unknown, expired, already used, or belongs to another explorer |
| 409 | `hold_incomplete` | The capture came sooner than `minHoldMs` after the grant |
| 401 | `signature_invalid` | The wallet signature does not match the stored sign-in payload |
| 409 | `challenge_invalid` | The sign-in nonce is unknown, expired (5 min) or already used |
| 409 | `wallet_mismatch` | This collection is saved to a different wallet (or unlink was signed by another wallet) |
| 409 | `ticket_invalid` | The switch ticket expired or was used |
| 422 | — | `scan/resolve` refused the payload: `{ status: "refused", reason, message }` |
| 429 | `rate_limited` | Includes `Retry-After` |
| 503 | `unavailable` | Storage or upstream failure |

## Rate limits

Rate limits are counted in the database, so every serverless instance shares them. Network buckets come from trusted infrastructure headers only: `x-real-ip` on Vercel, and `x-wild-client-ip` set by Caddy on the VPS.

| Endpoint | Per token | Per network |
| --- | --- | --- |
| session/guest | — | 10 per 10 min, plus 300/min globally |
| world | 60/min | 240/min |
| encounter/grant | 30/min | 180/min |
| encounter/capture | 8 per 10 s | 120/min |
| collection, progress | 120/min | — |
| species/:mint | 60/min (per token, or per network without one) | — |
| scan/resolve | 20 per 10 min | 60 per 10 min |
| auth/challenge, auth/verify | 20 per 10 min | 60 per 10 min |
| me | 30/min | — |
| compete | 120/min | — |
| collection/favorite | 60/min | — |

## Endpoints

### `POST session/guest`
Body (optional): `{ "invite"?: string }`. Returns `201 { token, expiresAt }`.

### `POST session/revoke`
Returns `200 { revoked: true }`, or `401` if the token is already invalid.

### `GET world` (token optional)
```jsonc
{
  "servedAt": "ISO",
  "habitats": [{
    "id": "shoals|reef|storm|deep", "name": "Hatchery Shoals", "short": "Shoals", "color": "#e9bf83",
    "summary": "...", "criteria": "...",
    "status": "live|cached|stale|unavailable",   // live < 30 min, cached < 24 h, stale = last seen > 24 h
    "observedAt": "ISO|null", "lastSeenAt": "ISO|null", "daily": true,
    "sightings": [{
      "mint": "...", "habitat": "reef", "rarity": "Elusive|Uncommon|Common|Unclassified",
      "signal": { "ageDays": 4.1, "priceMovement24hPct": 3.5, "swaps24h": 42 },
      "species": SpeciesView | null,
      "collected": false, "daily": false, "weekly": false,
      "catchable": true                          // false for stale habitats
    }]
  }],
  "progress": Progress, "attribution": {...}, "notice": "..."
}
```
Surveys are read from cache. A refresh (at most one CoinGecko call per habitat per 30 min, inside the shared budget) runs after the response.

### `POST encounter/grant`
Body: `{ "habitat": "reef", "mint": "<mint>" }`. Returns `201 { grant, habitat, mint, issuedAt, expiresAt, minHoldMs, species }`. A grant lives 5 minutes and can be used once. `minHoldMs` (900) is the shortest gap before a capture is accepted, which matches the hold-to-catch interaction.

### `POST encounter/capture`
Body: `{ "grant": "<grant>" }`. Returns:
```jsonc
{ "species": SpeciesView, "newCollection": true, "newDiscovery": true, "worldFirst": true,
  "firstDiscovery": { "handle": null, "habitat": "reef", "discoveredAt": "ISO" },
  "habitat": "reef", "progress": Progress, "attribution": {...} }
```
One database transaction consumes the grant (a conditional `UPDATE … WHERE consumed_at IS NULL`) and records the catch. Collection, world-first, habitat, daily and weekly credit use primary keys with `INSERT OR IGNORE`, so concurrent captures cannot double-count.

### `GET collection?page=N`
Returns `{ page, more, catalogue, collected, items: (SpeciesView & { collectedAt, first, habitat, favorite })[], attribution }`. The page size is 48, newest first. `catalogue` is the number of species WILD has registered, which is the denominator for "3 / 48".

### `GET species/:mint` (token optional)
Returns `{ species, rarityWords, habitat: HabitatInfo | null, firstDiscovery, evolution: { current, earlier, historical }, collected, sinceCaught: { caughtAt, atCatch, current, change } | null, attribution }`. It may trigger one bounded observation and history refresh. `sinceCaught.atCatch` is the reading closest to the catch while it is inside the 7-day retention window, else `null`.

### `GET progress`
Returns `{ progress, catalogue, achievements: string[], explorer: { handle } }`.

### `SpeciesView`
```jsonc
{ "mint": "...", "genome": "32 hex chars", "name": "...", "symbol": "...", "pool": "...", "rarity": "...",
  "observation": { "observedAt": "ISO", "swaps24h": 42, "liquidityUsd": 9000, "volume24hUsd": 3000,
                   "priceMovement24hPct": 3.5, "poolAgeDays": 4 } | null,
  "fact": { "text": "42 swaps in its monitored pool over 24 hours.", "observedAt": "ISO", "source": "CoinGecko" } | null }
```
Clients show `fact` with a relative time ("3 h ago") from `observedAt`. Symbols are provider text and are sanitized server-side. Clients still truncate names to one line and always show the symbol.

## Run 2 endpoints

### `POST scan/resolve`
Body: `{ "payload": "<raw QR text, ≤ 1024 chars>" }`. The server re-parses the text with `parseScan` (`@spore/shared/wild/scan`), the same parser the app uses for instant feedback.
- A canonical mint, or a Solana Pay transfer request's `spl-token`: one CoinGecko call per mint per 30 min (`/networks/solana/tokens/{mint}/pools`), judged by the existing habitat rules on its main pool (pinned, else most 24 h volume). Returns `201 { status: "found", source: "address" | "solana-pay", grant, habitat, mint, expiresAt, minHoldMs, habitatInfo, species, attribution }`, a single-use grant from source `scan`.
- `200 { status: "unsupported", mint, message }` when CoinGecko has no active Solana trading for it.
- `422 { status: "refused", reason, message }` for SPØR spores (`spore:`), SOL transfers, transaction requests (`solana:https…`), web links, invalid addresses and anything else. Refused payloads never reach CoinGecko.
- `200 { status: "coming-soon" }` for reserved `spor-wild:` share links.
A scan never adds to the collection, opens a URL, builds a transaction or asks for a signature.

### `POST auth/challenge`
Body: `{ "purpose": "link" | "unlink", "address"?: "<base58>" }`. Returns `201 { purpose, payload, message }`. `payload` is a Sign In With Solana input: `domain` spor-wild.vercel.app, `uri` https://spor-wild.vercel.app, `statement` "Sign in to SPØR WILD to save your collection" (unlink: "Remove this wallet from your SPØR WILD collection"), `chainId` solana:devnet, a 128-bit `nonce`, `issuedAt`, `expirationTime` (5 min). The server stores it (nonce hashed) for this explorer; single use. With `address`, `message` is the exact SIWS text for wallets without sign-in (sign it with signMessages).

### `POST auth/verify`
Body: `{ nonce, method: "signIn" | "signMessage", address, signedMessage (base64), signature (base64) }`. Verified against the server's stored copy (never the client's) with `@solana/wallet-standard-util`. Exactly one outcome:
- `{ outcome: "linked", wallet }`: the guest's collection is now saved to that wallet.
- `{ outcome: "restored", wallet, collected, token, expiresAt }`: this explorer had nothing caught and the wallet holds a collection, so the device now plays as it (reinstall / new phone).
- `{ outcome: "conflict", wallet, collected, ticket }`: both have catches. Nothing changes; `ticket` (5 min, single use) lets the player switch. Collections never merge.
- `{ outcome: "unlinked", wallet }`: unlink purpose signed by the linked wallet.

### `POST auth/switch`
Body: `{ ticket }`. Returns `{ wallet, token, expiresAt }` for the wallet's explorer and revokes the presented token.

### `GET me`
Returns `{ explorer: { handle, collected, firsts }, wallet: { address, linkedAt } | null, seeker: { verified, sgtMint } | null, companion: { organismNumber, generation, genome, coreAsset, bornAt } | null, perksStatus: "ok" | "unavailable" | null }`. Seeker perks are looked up only for a saved wallet, on Solana mainnet and read-only: the Seeker Genesis Token through Helius (logic copied from apps/api, no devnet bypass), and the SPØR companion through Helius DAS (a frozen SPØR core asset) cross-checked with `GET https://api.sporseekerzero.fun/api/organisms/{n}`. Cached 24 h per wallet. WILD never writes to the SPØR API or database.

### `GET compete`
Returns `{ progress, daily: { habitat, goal, seen, targets }, weekly: { week, endsAt, goal, completed, targets }, boards: { global, weekly }, achievements: { name, detail, earned }[], catalogue, saved, attribution }`. Boards list handle-registered and wallet-saved explorers (shown as a short wallet), top 50, with `you`. Points and achievements are the existing rules.

### `POST collection/favorite`
Body: `{ mint, favorite: boolean }`. Only collected species can be starred.

## Not in v1
- Shared creature links (`spor-wild:` payloads) answer `coming-soon`.
- The devnet Memo "world-first seal" is a Run 2 stretch goal.
