# Extraordinary Life

This development lab studies three art directions for SPØR WILD. Start it from the repository root.

```sh
npm ci
npm run dev --workspace @spore/wild
```

Open [localhost:3000/visual-lab](http://localhost:3000/visual-lab). Choose a specimen once to see the same mint across all three studies. Switch between Habitat and Collection, choose any of the four WILD environments, or focus on one direction for a larger portrait. **Play all eight** rotates the shared specimen selection. **Pause motion** holds the current pose. The lab honors the browser's reduced-motion preference.

The lab reads the existing WILD mint-to-genome function and shares the four WILD habitat backdrops and local fonts. Its eight reference mints and CoinGecko token labels are fixed for repeatable comparisons. Each art name is a lab working name. The artwork has 24 authored plates, three per specimen. It makes no live provider requests and opens no accounts, discovery records, or collections.

## Treatments

| Treatment | Anatomy and presentation | Implementation trade-off |
| --- | --- | --- |
| Abyssal | Wet cartilage, translucent filaments and marine silhouettes in photographic water. A field archive gives the specimens room for fine detail. | Canvas deforms 24 strips horizontally or vertically and sweeps a caustic over their alpha. A single plate per organism preserves texture detail and supports many browsers. Views are fixed to one camera plane. Large bends reveal strip boundaries. |
| Menagerie | Collectible maquettes with strong outer shapes, prominent features and playful independent motion. Warm light and a compact cabinet keep the silhouettes readable in a set. | Articulated DOM cutouts use body-specific masks, pivots and phase offsets. They are simple to tune and work without WebGL. The source plates are flat, and stronger articulation would benefit from separate limb layers with material underneath each joint. |
| Parallax | Doubled and perforated glass forms, nested chambers and hollow bodies. Oblique storm light and violet shadows bring the transparent structures forward. | A 32 × 32 WebGL mesh waves, pinches and twists a material plate. A fragment shader disperses the plate's color and follows its edges with spectral light. The image animates with a small positional sway when WebGL is unavailable or its context is lost. Refraction operates within the image texture. |

The full habitat view animates one selected portrait per visible direction. Collection comparison uses still plates. A focused collection animates its featured portrait beside the eight still plates. The browser stops portrait animation offscreen and caps canvas density at 1.5.

## Performance

These four-second samples show Morrow in Fossil Reef after the plates loaded. The development server ran on a two-CPU Cloud quota with headless Chromium 156 and SwiftShader software graphics. Desktop used a 1440 × 950 viewport at DPR 1. Mobile used a 390 × 844 touch viewport at DPR 2 with 4× CPU throttling. Focused portraits measured 550 × 550 CSS pixels on desktop and 314 × 314 on mobile.

| Treatment | Desktop FPS / p95 frame / p95 draw | Emulated mobile FPS / p95 frame / p95 draw |
| --- | --- | --- |
| Abyssal | 18.3 / 83.3 ms / 0.20 ms | 11.2 / 116.7 ms / 2.80 ms |
| Menagerie | 24.0 / 66.7 ms / 0.10 ms | 15.1 / 100.0 ms / 1.40 ms |
| Parallax | 14.3 / 100.1 ms / 0.20 ms | 9.2 / 150.0 ms / 3.20 ms |

Desktop comparison rendered three 418 × 418 CSS-pixel portraits together at 10.4 FPS and 116.7 ms p95 frame interval. Draw time measures CPU submission. Frame intervals include scheduling and compositing. This software-rendered environment and mobile emulation leave hardware GPU and physical phone performance unmeasured. The 24 WebP plates total 2.33 MB on disk. The lab loads plates when their previews need them.

The lab verifies these approaches with eight subjects. A catalogue-wide treatment would need an asset pipeline that retains each mint's established anatomy or a procedural model capable of the same silhouettes and materials.

## Production isolation

Next registers the lab route only in development. Its assets are bundled from the lab directory. A production build excludes the route and art, and `/visual-lab` returns 404 from `next start`. The WILD game, data models and production renderer retain their existing entry points.
