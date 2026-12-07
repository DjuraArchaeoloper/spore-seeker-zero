# Design variants: Run 1 review

> **Decision (Run 2): Variant A "Sticker Album" everywhere.** Variant B's code, fonts and capture script were removed; only its scalloped stamp shape survives, for Compete badges and achievements. The captures below are kept as the Run 1 record.

Locked direction: Pokémon GO energy with Neko Atsume charm. A bright, sunlit world where the catch is the hero and collecting feels like filling a sticker album.

Both variants are real native screens. They use real authored creatures drawn by the shared rig in Skia, and live CoinGecko data from the WILD server (the Turso database shared with the Vercel preview). The captures come from the actual first minute: a fresh guest, a server-granted encounter, hold-to-catch, the reveal, then the album.

| | A: Sticker Album | B: Field Trip |
| --- | --- | --- |
| Welcome | `A/welcome-emulator.png` | `B/welcome-emulator.png` |
| Reveal | `A/reveal-emulator.png` ($SOL) | `B/reveal-emulator.png` ($CRCLx, world first) |
| Collection | `A/collection-emulator.png` (3 / 91) | `B/collection-emulator.png` (4 / 91) |

These are **emulator captures** (Pixel 8 AVD, 1080×2400) because no Seeker was connected.

## A: Sticker Album
- Baloo 2 ExtraBold display type with Nunito text. Warm chocolate ink (no navy or purple), cream paper, a flat sky with a cut-paper sun, and hills in the habitat's colour.
- Each catch becomes a die-cut sticker: a white dilated outline plus a soft shadow on a habitat-coloured tile, with holographic foil for Elusive and Uncommon. The reveal is a taped card that slaps onto the page.
- The album shows owned stickers, plus dashed empty slots holding silhouettes of species out in the wild right now.

## B: Field Trip
- Titan One poster type with a thick ink outline, and Rubik text. A toy diorama: outlined clouds, rolling grass, round bushes.
- Each catch is a scalloped postage stamp, and the creature pops out over the rim. The album is a "Field Journal" of stamps and silhouette stamps.

## Recommendation: A, with one idea borrowed from B
A is the stronger product.
1. **It frames the art.** The authored creatures are ornate and painterly, and a few are a little grim (anglerfish teeth). A's white die-cut edge makes each one read as a desirable object, a sticker you own. B's cartoon diorama puts painterly creatures next to flat toy bushes, and the two styles fight.
2. **It shares better.** A's reveal card (tape, tilt, sticker, chips) is the frame most worth a screenshot. B's poster headline is loud, but the stamp crops long-bodied families (the ribbon colony on the CRCLx reveal).
3. **It's easier to read.** A's text sits on white cards. B's outlined display type is heavy at small sizes.

Borrow from B: the **stamp** shape works as the daily-expedition and achievement badge in Compete. It gives Compete its own identity without a second art direction.

## Known issues (both variants), fixed in Run 2 after the pick
- The reveal uses the compact (field) cutouts. Portrait cutouts should load on reveal for a crisper sticker.
- Long families (ribbon colony, glider) need per-family framing on cards and stamps.
- The Welcome "live" scene sits in the sky. Run 2 should ground creatures in the habitat, peeking from props, which is where B's "pop out" idea belongs.

## Performance on the Seeker (measured 2026-12-06)
These numbers come from the release APK on a Solana Seeker (display up to 120 Hz) using the UI-thread frame probe on `spor-wild://catch?fps=N`. Each 5 s window was logged after the creatures loaded.

| Creatures | FPS per 5 s window | Slowest frame |
| --- | --- | --- |
| 12 | 116.4 (includes loading), then 120.2 ×5, 120.0 | 58 ms while loading; 8 ms when warm (one window 17 ms) |
| 1 | 117.6 (includes loading), then 120.2, 120.4, 120.4, 120.2, 120.2 | 50 ms while loading; 8 ms when warm |

With 12 animated authored creatures, the Seeker holds the full 120 Hz of the display. The probe counts UI-thread frame callbacks, the thread where each creature picture is rebuilt. It does not measure GPU composition separately. Screenshot: `perf/catch-12-seeker.png`.

## Performance on the emulator (earlier)
These numbers are UI-thread frames reported by `useUiFps` (`?fps=N` on the Catch screen) in the release APK on the **emulator**. The emulator itself manages only ~27 FPS with 1 creature (OpenGL ES translator), so they are **not Seeker numbers**.

| Creatures | Emulator FPS (5 s windows) |
| --- | --- |
| 1 | 21, 27.6, 27.4 |
| 12 | 23.8, 17, 16.6, 14.4, 17.4 |

Next step: measure on the Seeker (`adb shell am start -d "spor-wild://catch?fps=12" com.spor.wild.dev`, then `adb logcat -s ReactNativeJS | findstr wild-fps`). If it falls short of 60, reuse matrices and rects across frames instead of allocating them per draw, and batch the rotation-only parts through Skia's `drawAtlas`.

## Run 3: lit scenes on the Seeker

Release APK `com.spor.wild` 1.0.0 on a Solana Seeker, 2026-12-07. Storm Belt scene: painted plate with drift, three light shafts, motes, vignette, storm flicker. UI-thread probe `spor-wild://catch?fps=12[&lit=…]`, cold start (the probe's frame callback only starts at mount). Each value is one 5 s window, the first including load.

| Field lighting | Creatures | FPS per 5 s window | Slowest frame (warm) |
| --- | --- | --- | --- |
| Shadow + colour bounce (shipped) | 12 + SPØR companion | 120.4, 120.4, 120.0, 120.2, 120.2, 119.8, 120.4 | 8 ms (17 ms twice) |
| Shadow + colour bounce (shipped) | 12 | 115.2 (load), 120.2, 119.6, 120.4, 120.0, 120.0, 119.8 | 8 ms |
| + rim-light pass | 12 | 108.2, 104.2, 104.6, 105.0, 104.8 | 17 ms |
| Run 3 first cut (rim in the field, dev build) | 12 + companion | 103.4 (load), 90.6, 91.6, 92.0, 92.2 | 17 ms |

The rim light draws every creature a second time, doubling the per-frame recording on the UI thread, so the 12-creature field keeps the contact shadow and the colour bounce (a colour filter on the same draw, effectively free). The rim stays on the single hero creature in the encounter and reveal. Evidence: `perf/catch-12-companion-run3-seeker.png`.
