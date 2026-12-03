# Symbiosis implementation progress

The writable checkout is `/workspace/symbiosis`, tracking
`origin/feat/symbiosis`. The original checkout's Git metadata is read-only.

- [x] Read the mission and doctrine, inspect both birth paths and verify the
  Long Tail rules and CoinGecko endpoint documentation. The single
  authenticated CoinGecko ping returned HTTP 200 on 2 Dec 2026.
- [x] Implement bounded discovery, immutable daily catalogues, separate
  observations, post-finalization assignment and protected reconciliation.
- [x] Connect mobile Specimen, Birth Reveal, Bloodline and Spread. Shape
  presentation using the existing creature art and flattened render cache.
- [x] Implement the read-only `/symbiosis` observatory with selectable
  finalized specimens, bloodlines, baseline/current and source timestamps.
- [x] Run provider fixtures, local Mongo concurrency and outage recovery,
  shared genome/render tests, API and web builds, mobile typecheck and an
  Android Expo export. Built API smoke covered pending exclusion,
  unauthenticated confirm, Outbreak and deterministic NFT PNG output. Headless
  Chromium exercised the desktop and 390px layouts, decoded creature assets,
  baseline/latest toggle, parent navigation and reduced motion.
- [x] Update Next.js and Mongoose and refresh two transitive tooling
  dependencies. The final npm audit returned zero critical advisories and
  retained ten high and twenty moderate advisories in existing dependencies.
  The API still uses its existing Sharp version for stable NFT output.
- [ ] Verify a live eligible catalogue and a genuine devnet birth on an
  authorized environment. Physical Seeker QA and public submission remain
  rollout steps. See [the runbook](SYMBIOSIS.md).

Resume with `git status --short --branch` and the runbook verification commands.
The local fixture MongoDB has no chain credentials or funds.


## Independent review hardening

- [x] Exercise authenticated Megafilter and multi-pool refresh. Preserve
  quote-mint validation locally and leave broken empty results retryable.
- [x] Harden UTC scheduler slots, outage recovery and catalogue proof.
- [x] Add validated GeckoTerminal links, review high-severity advisories
  and document the authorized devnet device flow.
- [ ] Enable the approved devnet scheduler, validate its delivery, and
  complete real Seeker and emulator births with authorized wallets.

See [measured hardening results](SYMBIOSIS_HARDENING.md) and
[the rollout/device walkthrough](SYMBIOSIS.md#devnet-rollout-and-device-walkthrough).

## Visual refinement

- [x] Compare uniform drift and articulated anatomy with a development-only
  lab and fixed genomes across all ten families.
- [x] Refine the public observatory, preserve mobile's flattened render cache
  and exercise the full habitat lifecycle against isolated synthetic inputs.

See the [visual review and reproduction steps](SYMBIOSIS_VISUAL_REFINEMENT.md).
