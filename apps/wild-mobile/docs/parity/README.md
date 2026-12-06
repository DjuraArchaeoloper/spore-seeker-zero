# Creature parity: web and Seeker

The Seeker app has to draw each species exactly as the web game draws it. Neither renderer decides anything itself. Both run the shared creature core in `packages/shared/src/wild`:

`mint → genomeForMint → anatomy → assembly → requiredCutouts → motion → place → draws`

The web Canvas 2D adapter is `apps/wild/creatures/authored/artist.ts`. The React Native Skia adapter is `apps/wild-mobile/src/features/creatures/paint.ts`. Each one runs the same ordered list of image draws, from the same authored WebP cutouts and with the same transforms and source rectangles.

## Evidence

### 1. Frozen baseline (`apps/wild/test/fixtures/authored-draw-calls.json`)

The baseline was recorded from the approved renderer at commit `c561ae5`, before the refactor, and committed on its own in `b5e0de8`. It covers 24 real Solana mints, three per body family, across all eight families. Each mint is captured in 4 poses (still, swimming left, economy tier, portrait tier) with real cutout sizes, and every `setTransform`, `drawImage` and `globalAlpha` call is recorded.

### 2. Parity test (`apps/wild/test/parity.test.mjs`)

It passes four checks:
- For every baseline mint, the shared core produces the same genome, anatomy, assembly and cutout list.
- The refactored web adapter makes the same calls as the approved renderer, in the same order and with the same numbers.
- The native path is `motion()` + `place()` + `draws()`, exactly as `paint.ts` calls it on the UI thread. It produces the same transforms and draws.
- The baseline spans at least 20 mints and all 8 families.

### 3. Web pixels, before and after

The test opened `/creature-atlas` in Chromium (the dev server on :3100) with motion paused. That page has 2 live plates at 540 px and 48 grid plates at 160 px. The test hashed every canvas's PNG with the refactored renderer. It then checked out the pre-refactor renderer files from `b5e0de8`, reloaded and hashed again. **All 50 canvases were byte-identical.** The combined hash of the refactored run was `3fed42cd33bd0fa70beda1e8`.

### 4. Seeker against the web: measured on 2026-12-06

The comparison used a Solana Seeker (model Seeker, 1200×2670, 480 dpi, Android 16) and headless Edge on the web dev page `/parity`. Each species was drawn still on white at 300 dp, which is 900 px on both sides. The script is `scripts/capture-parity.ps1`, and `<symbol>-web.png`, `<symbol>-seeker.png` and `<symbol>-pair.png` are in this folder.

| Species | Family | Mean abs RGB diff (0–255) | Pixels off by more than 24 |
| --- | --- | ---: | ---: |
| STONK | bell (Lanternveil, ribbon-sliced tendrils) | 0.11 | 0.00% |
| SOL | angler (Grin) | 0.12 | 0.00% |
| PYUSD | walker (Kestrel) | 0.09 | 0.00% |
| WETH | chain (Glassback) | 0.02 | 0.00% |
| Pearl | shell (Aureole) | 0.03 | 0.00% |
| ZEC | bloom (Orison) | 0.05 | 0.00% |

The remaining difference is sub-pixel antialiasing, the same filtering difference noted below. Raw numbers are in `diff.json`.

## Expected differences

- Skia samples cutouts with linear filtering. Chromium's default canvas smoothing is close to that but not bit-identical, so edge antialiasing can differ by a pixel. Geometry, layering, timing and art cannot differ, because both adapters run the same draw list.
- The Seeker app bundles only the compact (field-tier) cutouts, 96 files and 1.37 MB. Portrait-tier art on the reveal card will load from the server in Run 2.
