# Authored Menagerie v2

The game uses this renderer for every token. The development [Creature Atlas](http://localhost:3000/creature-atlas) shows 48 representative Solana mints, six per family, with the approved concepts and earlier generated art available for comparison. It runs without a CoinGecko key. Start it from the repository root with `npm ci` and `npm run dev --workspace @spore/wild`.

| Family | Authored anatomy and motion |
| --- | --- |
| Veil medusa | Six sculpted bells combine collars and layered tissue ribbons. Anchored slices bend with delayed motion. |
| Lantern swimmer | Six heads run independently hinged fins and tails with hanging lures. |
| Glass walker | Six distinct shells walk on two interchangeable hip and knee sets. Feelers respond separately. |
| Sail ray | Six masks range from a narrow copper keel to a spiked amethyst crown. Paired fins fold over the root while the trailing leaf bends. |
| Ribbon colony | Six heads attach through ring sockets to interchangeable amber, opal, blue and garnet chambers. Curved chains turn progressively from head to tail. |
| Spiral crawler | Six shells cradle either of two mantle designs. Four authored arms curl from the mantle lip with different phases. |
| Crown polyp | Six fleshy hubs extend wet, sculpted petals and sensory tufts around a pulsing ring. |
| Twin-tail glider | Six narrow keels carry individually moving translucent sails and one of two forked streamers. |

The 36 approved pilot cutouts are preserved byte-for-byte at their full resolution. The five new families add 30 bodies and 30 reusable appendages or organ groups. The existing genome and family still come from the canonical mint. The genome picks a deterministic core slot and drives reach, span, secondary anatomy, and motion. New mints assemble from the same library. The renderer does not write discovery, observation, or collection records.

## Cutout pipeline

The art was generated as reviewed transparent raster sheets and assembled into 2D rigs. To recreate the WebP inventory, use Pillow and run `python3 apps/wild/creatures/authored/pack_parts.py /path/to/reviewed-sheets`. The original nine pilot sheets use a 2×2 layout. The ten newer sheets use 3×2, with three torso cores across the top and three reusable parts across the bottom. File names and cell assignments are in the packer. The production public assets are content-addressed.

Each component ships a compact version for exploration and Journal tiles and a full version for portraits. Compact cores cap the long edge at 240 px. Compact appendages cap it at 184 px. The browser fetches the pieces on each creature's plan, loads nearby creatures first, and limits concurrent requests and decodes to six. A shared cache deduplicates requests, retains active cutouts, and trims idle RGBA textures to a 16 MiB budget. Journal tiles draw once and release their cutouts. Offscreen portraits suspend animation and release their cutouts. Authored creatures appear after their complete set is ready. The world and camera can move while art loads. On narrow screens, sustained frame pressure selects a 1× backing canvas and fewer tissue-bend slices for the rest of that dive. Body layers and capture timing stay the same.

The packaged inventory is 1.40 MB for all compact cutouts and 5.67 MB for all full cutouts. Habitat requests use a subset. Full portrait assets are requested separately as needed. Live rigs are view-specific, use baked material lighting, and share the same modular artwork beyond the 48 gallery examples.

## Release verification

Tested the production build in Chromium 156 with a 1440 × 940 desktop viewport and a 390 × 844 touch viewport at DPR 2. Each habitat used a local test copy of real archived Solana observations. Each was populated with all eight families. Storm Belt had two extra creatures from the fixture's preserved daily expedition. The browser swept the camera across each habitat and loaded all 24–26 creatures before taking a 3.5-second warm frame sample. It never painted a legacy creature stamp.

| Habitat | Candidates | Desktop FPS | Mobile FPS | Mobile at 4× CPU FPS | Mobile at 4× CPU p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fossil Reef | 24 | 59.7 | 59.4 | 59.7 | 16.7 ms |
| Hatchery Shoals | 24 | 59.1 | 60.0 | 53.2 | 33.4 ms |
| Storm Belt | 26 | 60.0 | 60.0 | 58.3 | 16.8 ms |
| The Quiet Deep | 24 | 59.7 | 59.4 | 51.8 | 33.4 ms |

A separate cold Fossil Reef run used a disabled browser cache, 4× CPU throttling, 120 ms network latency, and 1.6 Mb/s download. The first creature appeared in 4.0 seconds from navigation. All 16 creatures in the initial view were ready at 7.2 seconds. The browser requested 54 compact WebPs and transferred 664 kB of encoded cutouts. The cold run peaked at 5.7 MiB of decoded cutouts. Across the warm sweeps, the largest recorded peak was 8.1 MiB. Those figures estimate texture pixels from decoded dimensions and exclude Canvas backing stores and browser overhead.

The old renderer-selection query is ignored in production. The atlas remains a development route. Manual-input browser tests followed a moving creature with mouse and touch, confirmed its Journal entry after reload, and opened the authored species portrait. Performance is measured on a Cloud browser with mobile emulation. Physical phones and other browser engines remain unmeasured.
