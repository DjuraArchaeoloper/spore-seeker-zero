# Prior procedural Menagerie study

The 58-species study is retained as a comparison. The active development atlas now opens the [authored anatomical pilot](authored/README.md). The instructions and measurements below describe the earlier study.

Run the WILD development server from the repository root.

```sh
npm ci
npm run dev --workspace @spore/wild
```

Open [the Creature Atlas](http://localhost:3000/creature-atlas). The atlas contains 58 real Solana mints drawn from archived CoinGecko surveys. All eight body families are represented. Select a tile for the animated specimen, its mint genome, and a comparison with the original game renderer. The eight working names from Extraordinary Life identify the same mints as the studies.

**Explore with Menagerie** opens the existing game at [/?creatures=menagerie](http://localhost:3000/?creatures=menagerie). The preview persists within that browser tab through capture, Journal, Field Guide, and species pages. **Explore with original art** resets the preview. A fresh tab can also open either URL directly. Live sightings use the existing WILD data configuration and cache. Run the atlas itself without a provider key.

## Generation

- The versioned blueprint reads the canonical mint genome and preserves the existing body family. Genes drive the arrangement, proportions, stiffness, cadence, and placements of organs, wings, tendrils, joints, and negative spaces. The atlas has 58 distinct geometries with color removed from the comparison.
- Shading comes from distance fields rasterized from modular contours. A relief surface supplies normals for directional light, beveled edges, changing sheen, and translucent membranes. Material families cover chitin, skin, opal, vesicles, porcelain, eyes, recesses, and bioluminescent organs. Hollow morphs use perforated lattices and glass rings inspired by Parallax.
- Appendages attach to a hierarchy of joints. Fin stroke, leg gait, bladder expansion, curling, and blinks run at different phases. Evolution uses the existing observations and preserves the rig through changes in motion, glow, and coloration. Reduced-motion users see a resting pose.
- A small reusable contour cache avoids repeated shape rasterization. Texture detail uses 32 px for thumbnails, 56 px during exploration, and 112 px for portraits. Texture and rig LRUs have 28 MiB and 24 MiB pixel budgets respectively, with shared references commonly counted in both. The still cache retains up to 96 plates, normally at 160 × 160. The game culls offscreen creatures, and composed joint matrices replace per-part canvas save and restore.

The renderer uses 2.5D relief and articulated layers. It supports thousands of mint identities through bounded, on-demand generation. Each body family still needs its reusable contours and joint recipe. Materials use baked directions of light and approximate translucency. They do not model light transmission through a 3D body or render a free camera orbit.

## Isolation

The new module is loaded only when explicitly requested on a development server. The atlas route is development-only. The production build keeps the established renderer. No database migration or changes to NFT artwork are required.

## Performance comparison

Chromium 156 ran four-second samples after renderer warm-up in Fossil Reef with nine candidates and the normal viewport culling. The desktop viewport was 1440 × 940 at DPR 1. Phone emulation used a 390 × 844 touch viewport at DPR 2. The mobile Menagerie canvas capped backing density at 1.35, compared with 1.55 for the original. The browser ran in the Cloud development environment. These results do not cover physical phones, other browser engines, or maximum population stress.

| Test | Original FPS | Menagerie FPS | Original p95 frame interval | Menagerie p95 frame interval |
| --- | ---: | ---: | ---: | ---: |
| Desktop | 59.8 | 60.0 | 16.8 ms | 16.7 ms |
| Mobile emulation | 60.0 | 60.0 | 16.7 ms | 16.8 ms |
| Mobile emulation with 4× CPU throttling | 57.8 | 54.0 | 16.8 ms | 33.3 ms |

Visible creatures retained articulated movement in all three tests. The throttled run shows the cost of drawing the richer rig on slower hardware. It had seven intervals above 33.4 ms, compared with one for the original.

Browser verification covered 58 distinct, unclipped atlas plates, camera navigation, mouse and touch holds, capture confirmation, persisted Journal entries, and replaying two observations of the captured PayPal USD mint. The captures used a separate test copy of recorded CoinGecko data and existing discovery records.
