# Hackathon demo and deployment plan

## Judge demo

Target 2 minutes 30 seconds.

1. **0:00–0:20 · Establish the job.** Open the Daily chart in a clean browser profile. Point to Jade, Amber and Iris and the unmatched receivers. Say “yesterday’s trades set the tide. We get three vanes.”
2. **0:20–1:05 · Make a decision.** Send the unmodified signals, show a miss, then place a vane and watch the whole downstream path change. Finish the layout and send again. Show all three receivers light up. Rehearse using the latest date or a dated archive chart. For the verified 2 December 2026 observation, use Down at column 4 row 2, column 5 row 3, and column 7 row 4. Rows count down from the top.
3. **1:05–1:40 · Show where the rules came from.** Open the Solana source drawer. Connect the arrow on the map to an observed hourly return and show the underlying Orca pool link. Open the preceding date via the field log to show a different chart.
4. **1:40–2:15 · Show why the second visit exists.** Reload the completed chart, open the field log, then open the challenge link in a fresh session or phone viewport. Explain the daily UTC reset and the spoiler-free share.
5. **2:15–2:30 · Close.** Return to the three lit receivers. Show the repository and setup instructions.

Warm the daily observation and the selected archived observation before recording. Keep `/?practice` available as a labeled backup if provider access is interrupted. The fixed Practice solution is **Down** at column 1 row 2 and **Up** at column 1 row 6. When presenting a fallback, show the previously captured real observation separately and name the mode on screen.

## Proposed judge environment

1. Use a separate preview app and hostname pinned to the final Genesis commit. Use Node 24 or newer with `apps/genesis` as the application root. Build with `npm run build` and start with `node --use-env-proxy dist/server.mjs`. The preview may use any Node-capable host with HTTPS and a persistent disk.
2. Set `COINGECKO_API_KEY` in the host’s secret store and point `TIDEMARK_CACHE_DIR` at a dedicated writable disk path. Start with one instance so a single cache and rate limiter cover all viewers. Platform-level request throttling is available if hosted traffic warrants it.
3. From an anonymous browser, check the Daily map, source attribution, share URL, archive and mobile layout. Reopen a warmed date after a restart to verify the disk cache. Recheck the next published tide after the UTC transition.
4. Confirm repository and video visibility from a signed-out browser. Prepare the public preview link, the repository link and a recording under three minutes. Submit once to Consumer Apps during the 1–15 December build window and verify the exact cutoff in the submission UI. The [track listing](https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/) specifies submission materials and the [event page](https://superteam.fun/earn/hackathon/long-tail) lists the build dates.
5. Before 31 December, replace the hackathon Analyst credential with an appropriately licensed key if the preview will remain available.

This runbook describes a future judge preview. The implementation was exercised locally and pushed to the dedicated GitHub branch.
