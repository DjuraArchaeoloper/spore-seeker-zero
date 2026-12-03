# Tidemark

Tidemark is a daily routing puzzle where yesterday’s Solana trades become a tide. Place three vanes to guide three signals home, then send a friend the same waters to see how they solve them.

## Run locally

Node.js 24 or newer. There are no application dependencies to install. From this repository:

```sh
cd apps/genesis
cp .env.example .env
npm start
```

Open `http://localhost:3000`. For Daily mode, set `COINGECKO_API_KEY` in `.env` or the server environment to a CoinGecko Pro or hackathon Analyst key with onchain OHLCV access. With no key and an empty observation cache, the instrument opens the labeled Practice tide. Use `npm run dev` for server reloads. `PORT` and `HOST` configure the listener.

```sh
npm test
npm run build
node --use-env-proxy --env-file-if-exists=.env dist/server.mjs
```

Run either the source server or the built server on a given port. The build checks the entry points and assets and packages a runnable Node server in `dist/`.

## Play and return

1. Open the map. Each letter identifies a signal and its receiver. Dotted paths preview the current layout.
2. Choose **Up** or **Down** and tap a path cell. Every signal entering that cell is steered one extra row in the chosen direction. The chart edges contain the flow. Tap with the same direction to remove the vane or choose the other direction to reverse it. With a keyboard, tab to the chart, navigate with arrow keys and place a vane with Enter or Space.
3. Select **Send signals** to run the layout. Adjust any missed routes and try again. **How to play** offers a one-cell hint.
4. Bringing all three home saves the completed chart. **Copy challenge link** shares the date and the outcome with the vane layout omitted. A new player gets the same currents and receiver positions in a fresh chart.
5. Daily refreshes at 00:00 UTC. A 14-day archive lets players catch up and replay a friend’s tide. The field log keeps the best saved layout for each solved observation in the same browser, so a month of solutions becomes a personal collection. Unfinished layouts also survive reloads. There are no accounts, points, streaks or prize mechanics.

## How CoinGecko API is used

The server reads [hourly OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) for one fixed Orca SOL/USDC pool. The app checks both token addresses, all 24 candle timestamps and the numeric candle values. It ignores the current open UTC day.

The three signals each replay a different eight-hour window. In each window the four largest nonzero open-to-close returns supply signed drift, with gains moving up and losses moving down. The solver keeps those currents fixed and picks distinct receiver positions reachable with no more than three vanes. The source drawer ties each step to its observed return and exposes the source pool.

The API reads are server-side. A single instance coalesces requests for the same date, reuses validated observations from memory or an isolated dated cache, caps uncached upstream requests at one per second, and respects `Retry-After`. Two otherwise identical sessions on the same day get the same chart. A failed or incomplete response is never represented by observed values. Practice uses a separately labeled hand-built chart.

## How Solana is used

The input comes from real swaps in the [Orca SOL/USDC pool on Solana](https://www.geckoterminal.com/solana/pools/7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm), aggregated by CoinGecko’s GeckoTerminal-powered onchain API. These read-only public observations are the Solana integration recognized by the Consumer Apps track. The game opens directly without a wallet, account or transaction.

## Built during the Long Tail window

Tidemark was built as a new, independently runnable app under `apps/genesis/`, starting 3 December 2026 from Symbiosis commit `33709ae`. It has its own HTTP server, browser storage key and observation directory. See the [research and concept decisions](docs/research.md) and the [deployment and demo runbook](docs/demo.md).

## Screenshots

[Desktop daily chart, 1440 × 1000](docs/screenshots/desktop.png) · [Mobile daily chart, 390 px, after a successful run](docs/screenshots/mobile.png)

## Verification

- `npm test` passed eight tests covering path rules, shared vanes, solvability, candle validation, UTC bounds, cache deduplication, provider rate limits and HTTP behavior.
- `npm run build` succeeded. Chromium 156 ran the packaged server and exercised failed and successful sends, keyboard navigation, touch, persistence across reload, saved and archived charts, sharing, 320 px layout and the labeled outage fallback. The browser check is in `test/browser.mjs`.
- A live CoinGecko Pro read returned 24 valid hourly candles for each of 1 and 2 December 2026 UTC. The resulting currents differed and each chart required three vanes. The screenshots use the 2 December observation.
- The shared Chrome check opened the source drawer and showed the real 2 December observation. The managed Sites relay timed out, so Chromium testing used the app’s local Node server.

To run the browser smoke check, start a keyed instance, install Playwright in an isolated test directory, and set `PLAYWRIGHT_MODULE` to its absolute `playwright/index.mjs` path. Set `CHROMIUM_PATH` to an existing Chromium executable or use Playwright’s bundled browser. Run `node test/browser.mjs`. Override `TIDEMARK_TEST_ORIGIN` or `TIDEMARK_SCREENSHOTS` when needed.

## Remaining weaknesses

- The first build has a single pool, a single board size and a three-vane budget. The generator guarantees solvability, but tested observations cannot establish a satisfying difficulty range over months.
- Progress lives in the browser and can be lost with site data. Share links rely on the same app host and a 14-day public lookup window. Personal saved charts can outlive public lookup.
- A key failure or incomplete daily candle window can delay the Daily board. Players can use Practice while this happens.
- Browser verification covered Chromium and touch emulation. Physical phones, Safari, retention, and consumer demand are unverified.
