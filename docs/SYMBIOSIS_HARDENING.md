# Symbiosis hardening verification

## Live CoinGecko check

At **22:02 UTC on 2 December 2026** the Cloud HTTP secret authenticated the
production CoinGecko API. The read-only check made three Megafilter page
requests and one multi-pool request. It wrote no catalogue or observations to
an application database.

| Source | Returned | Accepted | Rejected |
| --- | ---: | ---: | --- |
| Megafilter, pages 1–3 | 60 | 45 distinct eligible pools | 15 quote mints outside wrapped SOL and USDC. Zero malformed, threshold rejects or duplicates |
| Multi-pool, three selected addresses | 3 | 3 matched observations | Zero malformed, unexpected or missing |

All three refreshed observations were received at `2026-12-02T22:02:07.821Z`.
Values below are rounded. The timestamps describe receipt by SPØR.

| Public Solana pool | Quote | Reserve USD | 24h volume USD | 24h swaps | Absolute 24h movement | Age |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `37UeTdSTAKaixps8ZMmdd9gcSSTCQkeurFVkwkfPzicL` | SOL | 14,592,779 | 216,652 | 2 | 0.012% | 1.43 days |
| `3oioj7gwPUxeWwr1RpmkCAUTsk2M3vJ5TEDWGYAQHiS7` | SOL | 887,890 | 3,329 | 156 | 87.057% | 1.01 days |
| `41ZVyf3h5gcBG4L9ac9Ufj8V3cGwRoQFc8fYf6toeHmc` | SOL | 10,140 | 2,396 | 196 | 4.991% | 1.01 days |

[Data provided by CoinGecko](https://www.coingecko.com/en/api)

### Request contract

- Megafilter sends `networks=solana`, `reserve_in_usd_min=10000`,
  `h24_volume_usd_min=1000`, `pool_created_hour_min=24`,
  `pool_created_hour_max=720`, `sort=pool_created_at_desc`, and `page=1..3`.
  The current reference also lists `quote_token_addresses`. SPØR omits it
  and enforces the quote mint locally on both discovery and refresh.
  [Official Megafilter query reference](https://docs.coingecko.com/reference/pools-megafilter)
- The new-pools fallback sends only the documented `page` argument and uses
  the `solana` network path. It is reserved for a first-page HTTP 403 or 404.
  [New pools documentation](https://docs.coingecko.com/reference/latest-pools-network)
- Refresh uses only the network and comma-delimited canonical address path
  parameters. Analyst allows up to 50 addresses and may omit missing pools.
  [Multi-pool documentation](https://docs.coingecko.com/reference/pools-addresses)
- With the secret mounted in the API process, repeat the sanitized check with
  `npx --yes tsx apps/api/scripts/check-coingecko.ts`. The script requires
  Megafilter and refreshes at most three sampled pools. A Cloud HTTP proxy
  requires `NODE_USE_ENV_PROXY=1` and the provisioned secret binding.

### Scheduler and outage review

Approved devnet automation should send an authenticated GET every five minutes.
Mongo admits the next UTC five-minute slot and also holds a 65-second minimum
lease. The lease exceeds the route's 60-second runtime limit. Ordinary delivery
jitter therefore preserves consecutive slots. A very late or manual start can
delay one slot to avoid overlapping jobs. Read the endpoint's `ran` field
before interpreting an HTTP 200.

A discovery attempt that crosses midnight UTC defers publication to the next
eligible invocation. A schema failure leaves the day's catalogue absent and
retryable. A structurally valid empty response or fully validated set of
ineligible rows can publish an empty catalogue. A malformed page or an
otherwise empty result containing malformed rows produces `catalogue_schema`.
Subsequent reads keep last-known data. Partial refreshes can omit pools.
Malformed, duplicate or unrelated refresh rows preserve the existing readings
and cursor.

HTTP 429 persists the provider's `Retry-After` and leaves Mongo reconciliation
active. Network failures retry on a later slot. A failed initial Mongo
connection is retried on a later request. An outage does not rewrite published
catalogues or committed habitat assignments. Freshness depends on delivery
delay and tracked-pool count. At more than 50 pools, rotation can exceed five
minutes even when the scheduler runs on time.

## Dependency exposure review

The preceding production dependency audit reported ten high-severity package
entries. Reviews below cover each entry, including transitive ones that npm
classifies as production dependencies.

| Packages | Production exposure and action |
| --- | --- |
| `ws` | Solana's RPC WebSocket client is present in the API and mobile dependency trees. Remote unsolicited frames can reach a connected socket. Updated both installed supported majors within the existing constraints. [Advisory](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) |
| `source-map-js` | Used by CSS build tooling. Public habitat and settlement requests supply no source maps. Updated within the existing range. [Advisory](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) |
| `brace-expansion` | Expo fingerprint and glob tooling consumes project paths and patterns during development and builds. It is outside the API request path. Updated within the existing range. [Advisory](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr) |
| `node-forge` | Expo CLI certificate/signing and local tooling. The production API uses Node TLS for CoinGecko. Updated within the existing range. [Forge advisories](https://github.com/digitalbazaar/forge/security/advisories) |
| `@expo/cli`, `zod` | The bundled CLI's Zod 3 is used in build and development tooling. The audited application dependency tree has no direct API request parsing through that package. Moving that CLI from Zod 3 to 4 requires a compatible Expo release and separate Android toolchain QA. [Advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |
| `bigint-buffer`, `@solana/buffer-layout-utils`, `@solana/spl-token` | SPL decodes program-owned Solana account data in SGT verification and admin payouts, so production reachability through on-chain input exists. Checkout verification used the pure JS fallback. Native binding availability on a particular production host remains unverified. npm's proposed SPL downgrade crosses major API and Token-2022 compatibility boundaries. Habitat address validation now uses a bounded, standalone Base58 decoder. The existing SPL and signing stack stays pinned pending a compatible fix and authorized Solana regression run. [Advisory](https://github.com/advisories/GHSA-3gc7-fjrx-p6mg) |
| `sharp` | The API's NFT route decodes repository-owned PNGs and renders generated SVG from validated genome/identity fields. The public route triggers this work but accepts neither image uploads nor arbitrary SVG or image URLs. The web optimizer uses the patched Next.js image stack. See the NFT compatibility result below. [Advisory](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) |

The patched Sharp 0.35.6 candidate changed rendered NFT PNG bytes in 6 of
10 families compared with 0.34.5 using identical genomes and identity fields.
The API's renderer remains on 0.34.5 to preserve those bytes. The follow-up
production dependency audit reports six high-severity entries, twenty
moderate and zero critical. The remaining high entries are Sharp, the three
SPL decoding packages, Expo CLI and Zod.

## Visual and regression results

Chromium compared the same synthetic specimen at desktop and 390-pixel
widths. The baseline used $10,200 reserve, $1,050 24-hour volume, three
swaps and 0.4% absolute movement. The latest fixture used $1.2 million
reserve, $1 million volume, 9,850 swaps and 88% movement. The creature
kept the same identity and decoded artwork layers. Membrane scale moved
from 1.020 to 1.060, pulse period from 11.25 to 7.01 seconds, sway from
0.25° to 0.88°, and glow opacity from 0.792 to 1. The tested layout had
no horizontal overflow. Reduced motion disabled animation, and both
viewports linked to the canonical GeckoTerminal pool path. The web glow
now uses the same opacity range as mobile.

Nine targeted unit tests and the local Mongo integration test passed.
The Mongo test independently recomputed the catalogue and assignment,
rejected pending and pre-cutover proof requests, and checked same-day
recovery after a malformed response. The API and web built successfully.
Mobile TypeScript and the Android Expo export passed. Physical Seeker and
emulator transactions still require the authorized test setup in the
[rollout guide](SYMBIOSIS.md#devnet-rollout-and-device-walkthrough).
