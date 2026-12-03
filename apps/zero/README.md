# Payfold

Payfold shows freelancers whether a token offer would have covered their bills on payday. Enter the fee, payment delay and minimum you need, then copy a counteroffer with fixed amounts of tokens and USDC.

**Trading & Financial Markets** · [Download the portable demo](https://github.com/DjuraArchaeoloper/spore-seeker-zero/raw/refs/heads/feat/project-zero/apps/zero/demo/payfold.html) · [Captioned walkthrough](demo/payfold-walkthrough.mp4) · [Research and alternatives](RESEARCH.md) · [Submission plan](SUBMISSION.md)

![Payfold replaying a token offer on desktop](docs/screenshots/desktop.png)

## Try it

Download the portable HTML above and open it in a browser. All five recorded markets, the simulator and the terms editor are inside the file. Each market carries its retrieval timestamp. For live prices, custom mints and current routing, run the application.

Python 3.10+ runs the server with its standard library. Node 20+ and npm run the build and tests. No package installation or wallet is required.

```sh
git clone --branch feat/project-zero --single-branch https://github.com/DjuraArchaeoloper/spore-seeker-zero.git
cd spore-seeker-zero/apps/zero
python3 server.py
```

Open [the local studio](http://localhost:3000). For live data, set the server's `COINGECKO_API_KEY` environment variable to a CoinGecko Pro key with token OHLCV access before starting the server. The [environment example](.env.example) lists available settings. Python reads the process environment. The saved markets remain available when the key or upstream service is unavailable, and the interface changes its source label.

Start with the $2,500 JUP offer. Change the payment delay or USDC share. **Draft terms** shows the proposed split and compares its lowest replayed payday with the original. **Copy terms** produces a plain-language proposal, including the mint, fixed quantities, payment timing, price timestamp and assumptions. **Save offer** keeps a dated copy in the current browser.

## How CoinGecko API is used

The server calls two Solana token-address endpoints on `pro-api.coingecko.com/api/v3/onchain/networks/solana`. Token metadata supplies identity, decimals and the USD reference price. Daily OHLCV supplies up to 120 completed UTC trading days. The replay uses the closing price from each valid pair of dates. The current partial day is excluded. A five-minute server cache limits repeated market requests. [Token OHLCV specification](https://docs.coingecko.com/reference/token-ohlcv-token-address)

For a fee F, stable share s, and matching daily closes A and B, the modeled payday is **F × s + F × (1 − s) × B/A**. The solver finds the smallest whole percentage of USDC that covered the specified minimum in the sampled periods. The proposal keeps any larger share already selected. The minimum may exceed the fee, in which case the studio flags the fee for renegotiation.

## How Solana is used

Each token is identified by its mainnet SPL mint. The interface accepts five presets and arbitrary Solana mint addresses with compatible price history. A draft requests a read-only Jupiter ExactIn route for its fixed token quantity into mainnet USDC. The server checks the quote's input mint, output mint and raw input quantity before displaying its output and Solana slot. Live routed proceeds are displayed separately from historical closing values. [Jupiter quote documentation](https://dev.jup.ag/docs/swap/get-quote)

## What was built during the hackathon

Payfold is a new, independent application built on December 3, 2026, in this directory. The branch starts at `33709ae` from `feat/symbiosis`. New work includes the market adapters, historical replay, whole-percent solver, offer studio, fixed-quantity proposal, conversion check, local archive, portable demo and verification. The standalone server can run without starting the previous projects.

## Verification

```sh
npm run build
npm test
```

The build checks JavaScript syntax, compiles the Python modules and regenerates [the single-file browser demo](demo/payfold.html). Twelve automated checks cover date pairing, missing data, monetary math, raw token precision, route identity, fallback labeling, validation and the HTTP entry points.

For the optional browser suite, install the Python `playwright` package and a Chromium browser. Start the server first, then run `python3 scripts/browser_check.py`. Use `--capture` to refresh the screenshots. Set `CHROMIUM_EXECUTABLE` for a nonstandard Chromium installation. A working live key is required to exercise the full custom-mint workflow against live data.

On December 3 the live CoinGecko integration returned 120 completed JUP closes. Four of 106 exact 14-day periods missed the $2,000 target on a $2,500 token-only offer. The weakest period produced $1,913.81. A 15% stable share lifted that period to $2,001.74. At 09:54 UTC the browser also received a Jupiter quote of 2,121.610171 USDC for the proposal's token portion at slot 476927884. That quote has expired.

Chromium checks exercised currency and mint selection, delays, the split slider, an impossible target, invalid input, draft generation, clipboard copy, save/reload and text download. The 1440px desktop and 320px, 390px, 768px and 1024px layouts rendered without horizontal overflow. The portable HTML also ran with network access disabled in a fresh browser context.

![Payfold on a 390px mobile viewport](docs/screenshots/mobile.png)

![A proposed token and USDC payment split](docs/screenshots/proposal.png)

## Limits

Historical windows overlap. Their frequency cannot establish the probability of a future shortfall. Sparse or new markets can have too few observations. The model assumes timely payment and USDC at $1. Taxes, depegging, swap price impact and off-ramp costs can change realized proceeds. The Jupiter quote samples a current route and expires as markets move. No consumer study has established that counterparties will accept the proposed terms.

The server and bounded in-memory caches are intended for a local or controlled demonstration. A continuously hosted multi-user service would need quota enforcement, monitoring and a maintained market-data subscription. The private Cloud preview depends on the environment's available ports. The portable HTML is included for reviewers without that access.
