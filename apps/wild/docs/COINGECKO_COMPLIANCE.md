# CoinGecko API terms: how WILD complies

Reviewed 2026-12-07 against these documents:
- CoinGecko **API Terms of Service**, "Latest Version: 5 Sept 2025", https://www.coingecko.com/en/api_terms
- **Website Terms**, 12 Aug 2025
- **Attribution Guide**, https://brand.coingecko.com/resources/attribution-guide

The plan is **Analyst**: 500 calls/min and 500k credits/month (pricing page read 2026-12-06). This is an engineering reading, not legal advice. Open questions for CoinGecko are at the end.

## What the terms say and what WILD does

| Topic | Terms (short quotes) | WILD implementation |
| --- | --- | --- |
| Caching | s.6.1: "We do not encourage caching or storage of Data." 6.1.1: "refresh the cache at least every 24 hours." | Surveys refresh on demand after 30 min, and a daily cron refreshes every habitat plus every collected species. **No market reading older than 24 h is ever served**: `MARKET_DATA_MAX_AGE` in `lib/server/store.ts`, applied in `evolution()`, `speciesView()` and `sightingView()`. Past 24 h a habitat shows only "last seen <time>" and no data (`/api/mobile/v1/world`). |
| Storage / retention | s.6.2: you may not "store, derive from or translate any Data" except as permitted. s.6.1.4: delete all Data on termination. | Raw readings are kept only for the 7-day comparison window behind "changes since you caught it" (`OBSERVATION_RETENTION`). The daily prewarm purges anything older (`purgeExpired`). Pinned daily and weekly routes keep mints, but their market numbers are dropped once older than 24 h. Termination runbook: drop the `observations`, `surveys` and `registry.current_observation/historical` columns' data. Game records (who caught which mint, when) are WILD's own data. |
| Security | s.6.1.2: encryption and security measures. | Turso stores data encrypted at rest. The API key lives only in server env (Vercel encrypted env), never in the web bundle or APK. The APK bundle was verified to contain no `CG-` key. |
| Attribution | s.4.3: display "prominently" in a legible font "no smaller than font size 10". The Guide offers "Data provided by CoinGecko" (or "Powered by CoinGecko API"), hyperlinked to `https://www.coingecko.com/en/api`, "close to where the data is displayed". Don't alter logos or imply endorsement. | Text **"Data provided by CoinGecko"** linking to `https://www.coingecko.com/en/api`, at 12 px or more, wherever market data appears: web shell footer, habitat, species and `/policies`; app Welcome, Catch, reveal, species page, album and share card. API responses carry an `attribution` object. No CoinGecko logo is used, so there is no logo-alteration risk. |
| Redistribution | s.4.1.6: may not "re-distribute or syndicate access to the Coingecko API or part thereof." | `/api/mobile/v1` exists only for the WILD app. It needs a bearer token, is rate-limited per token and IP, sends no CORS headers, and returns game-shaped views (a fact sentence, rarity, a few readings), not a data feed. There are no bulk or historical endpoints. |
| User agreement | s.7.1: users must be told the API is CoinGecko's property, CoinGecko is not liable, and the operator is responsible. | Web `/policies` has this, and the app links to it from Me → "Data & terms". |
| Ads / gambling | s.4.1.7.2: no use "to promote gambling". s.4.1.7.3: no Data "in any advertisements". | WILD has no ads, wagering, prizes, purchases or price predictions. Catching never buys or sells a token, and the app says so on every reveal. |
| Not advice | s.12.1: "for general informational purposes only". | Rarity is explained as observed activity, "never a recommendation". Policies say observations may be delayed or wrong. |

## Changes made in this review
1. Market data older than 24 h is no longer served anywhere: evolution, species, sightings and world. Before, the world showed the last survey indefinitely and kept 96 readings per token with no age limit.
2. Raw observations older than 7 days are purged daily.
3. The daily prewarm refreshes **all** collected species (up to 12 batches of 20 pools), not just 20.
4. Attribution wording is unified as "Data provided by CoinGecko", linking to `/en/api`.

## Open questions to confirm with CoinGecko (email the API team)
- **Derived game mechanics.** s.6.2 restricts "derive from" Data. The terms don't say whether using 24 h swaps, liquidity and price movement to choose a creature's rarity, habitat and mood counts as permitted use under the s.3.1 grant ("to develop… any software application"). We read it as permitted product use with attribution, but **written confirmation is recommended before a public launch**.
- **7-day comparison window.** Is keeping prior readings for up to 7 days, only to show "changes since you caught it", acceptable under s.6.1? If not, set `OBSERVATION_RETENTION` to 24 h. The change feature then compares within a single day.
- **Token identity.** Mint, name and symbol are kept indefinitely for players' albums. They are also public on-chain metadata. Confirm this doesn't count as cached Data.
- **Attribution string.** s.4.3 names "Powered by Coingecko" while the Guide allows "Data provided by CoinGecko". If CoinGecko prefers the s.4.3 wording, it's a one-line change in `ATTRIBUTION` (`lib/server/mobile.ts`), `COINGECKO_ATTRIBUTION_URL` call sites, and `apps/wild-mobile`.
