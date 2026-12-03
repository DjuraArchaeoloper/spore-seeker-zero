# Authored Menagerie pilot

Run `npm ci` and `npm run dev --workspace @spore/wild` from the repository root. Open [the Creature Atlas](http://localhost:3000/creature-atlas). Compare an approved Extraordinary Life plate with the earlier generated renderer and the new assembly in the same stage. Choose **Explore with Menagerie** to see the pilot in the existing game. The tab retains this selection through exploration, capture, Journal, and species pages. Choose **Explore with original art** to return to the default game renderer.

## Art correction

The approved plates carry detail inside a readable silhouette. Grin's teeth sit under a sculpted, alert brow. Lanternveil has layered, lit volume in its bell. Kestrel's ivory shielding and glazed joints look like different tissues of one animal. The prior 58-species atlas preserved broad categories, but its relief shapes repeated silhouettes and produced flatter junctions, simpler eyes, and shallow surface detail. The three matched-mint comparisons are available in the atlas.

This pilot keeps the finish in the source art. It uses image-generated, art-directed raster cutouts that were reviewed, cropped, and rigged as separate anatomical pieces. The inventory has 18 authored cores and 18 reusable parts. Each family has six representative Solana mints from archived CoinGecko surveys. The approved plate and first specimen of each family share a mint.

| Family | Core variation | Reusable anatomy and movement |
| --- | --- | --- |
| Veil medusa | Scalloped rose, narrow amber, flattened sapphire, mineral crown, violet crescent, layered coral | Four tissue ribbons and two collars. Anchored strips bend along the length with delayed motion. |
| Lantern swimmer | Cobalt tusk, porcelain armor, long reptilian jaw, garnet wedge, pebbled puffer, skeletal seahorse | Two fins, two tails, and two lures pivot independently at authored sockets. |
| Glass walker | Porcelain and lacquer, indigo crest, jade visor, spiral carapace, dark spines, long porous shield | Two upper limb sets, two distal claw sets, and two feelers. Each leg uses a hip and knee with alternating phases. |

The existing mint genome selects the core slot and modulates the rig's proportions, tempo, and articulation. Guide positions, core finish, and reusable secondary anatomy are authored. Other mints in a pilot family can share cores and assemble their own motion and proportions. Five body families continue using the existing game renderer in the preview. The cutouts are view-specific and projected in 2D. Material lighting comes from the art.

## Asset workflow

Keep the three cores in the first three cells of each square-quartered transparent sheet. The fourth cell holds a detachable accessory. Dedicated part sheets hold four separate cutouts. The authored positions in `artist.ts` are fractions of the trimmed texture or offsets in a normalized rig. Check the clear alpha gutter, socket orientation, attachment point, and neutral pose before tuning motion.

With Pillow installed, run `python3 apps/wild/creatures/authored/pack_parts.py /path/to/reviewed-sheets`. The nine files use the names in `SHEETS`. The packer trims alpha, adds a sampling margin, compresses WebP textures and rewrites the static import manifest. The versioned pack lives with the development code.

## Renderer continuity

The browser tab makes a single renderer decision. It waits for all cutouts to decode before publishing the authored renderer and reuses that ready snapshot on later routes. Exploration can still move the camera during a cold load. Renderer readiness updates the canvas density inside the active dive loop, keeping the camera and capture state. The Journal and species portrait draw their first frame from the selected renderer. The new assets and renderer are excluded from production builds.

## Browser checks and measurements

Four-second samples after warm-up used the same nine-candidate Fossil Reef survey in headless Chromium 156. Three species belonged to the pilot families. The same in-game visibility culling applied to both renderers. Desktop used a 1440 × 940 viewport at DPR 1. Mobile emulation used 390 × 844 at DPR 2. The pilot capped that mobile canvas at 1.35 DPR, compared with 1.55 for the original game renderer.

| Test | Original game FPS | Authored pilot FPS | Original p95 frame interval | Authored p95 frame interval |
| --- | ---: | ---: | ---: | ---: |
| Desktop | 60.0 | 60.0 | 16.7 ms | 16.7 ms |
| Mobile emulation | 60.0 | 60.0 | 16.8 ms | 16.7 ms |
| Mobile emulation at 4× CPU throttling | 58.8 | 59.8 | 16.7 ms | 16.7 ms |

The 36 cutouts total 2.50 MB compressed and about 31 MB of source RGBA pixels once decoded. The measurements describe warm gameplay with the three-family pilot. They do not cover a full authored biome or physical phones.

Browser testing used a separate copy of archived CoinGecko data. It checked all 18 distinct atlas specimens, delayed a cold cutout request during exploration, then captured Kestrel by mouse and touch. Drawing instrumentation found no legacy sprite in the supported capture, Journal, or species portrait during the transitions. The species page replayed two observations for the same mint. The camera retained its position when the pack became ready.
