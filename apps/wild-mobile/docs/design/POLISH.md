# Polish pass: blunt critique (Run 3, 2026-12-07)

> **Result:** every row below was addressed. Before/after pairs from the Seeker release build are in `docs/design/after/` (one sheet per screen, plus `icon.jpg`). The Catch scenes hold 120 FPS with 12 creatures + the companion (`docs/design/README.md`, Run 3 table). One deviation: the rim light is kept for the hero creature only, because in the 12-creature field it cost ~15 FPS on the Seeker.

Captures of the Run 2 build on the Seeker are in `docs/design/before/`. Owner verdict: *"way better than before, but it still needs polishing to look winning and killer… The background isn't good: it doesn't go with the creatures."* He is right. This is why.

## The core problem: two art styles on one screen

The creatures are **painterly authored art**: soft volumetric lighting, iridescent scales, rim light, subsurface glow, a dark-to-mid value range. Everything around them is **flat vector cut-paper**: a #7FD8FF→cream gradient sky, a flat yellow sun disc with a transparent halo, two solid bézier hills and a cream ground. Nothing in the world has a light source, texture, depth or atmosphere. So the creatures read as stickers pasted on a children's-book page, not animals in a place.

Top collectors never do this. Pokémon GO keeps creatures and world in one stylized vocabulary, and when it switches to AR it grounds the creature with a contact shadow. Monster Hunter Now puts painterly monsters in painterly, colour-graded environments with fog and light. Marvel Snap's reveals are 80% lighting and particles: the card is lit by the effect. Neko Atsume is flat, but so are its cats; the style is consistent.

## Screen by screen

| Screen | Element | What's wrong | Fix |
| --- | --- | --- | --- |
| Welcome | Sky gradient + sun disc + hills | Flat vector behind painterly creatures; the sun is a UI sticker, not a light source; creatures float in a blank sky with no ground or depth. | A real painted underwater habitat (the prototype's `habitats/*.webp`), layered with parallax, light shafts from the upper left, particles and a vignette. Creatures swim *in* it. |
| Welcome | Headline card | A cream card tilted −1.5° is fine as the album identity, but it sits on nothing and casts a hard ink shadow at a light angle the scene doesn't have. | Keep the sticker card, give it the scene's light (soft shadow down and right, matching the shafts) and let the habitat accent tint the CTA's glow. |
| Catch (all four) | Background | The four habitats are the same screen with a different hill colour. Nothing says "brand-new tokens" vs "rarely traded". | Per-habitat plates and colour grade: Hatchery bright and warm (turquoise shallows, sunlit), Fossil Reef golden and ancient (re-grade the crimson reef to amber/gold), Storm Belt electric and moody (violet, lightning flicker), Quiet Deep cool and hushed (blue, slow motes, low light). |
| Catch | Creatures | No contact shadow, no rim light, no colour bounce: they hover in front of the hill instead of swimming above a seabed. 12 identical-weight creatures, no depth sorting. | Soft drop shadow on the seabed under each creature, rim light from the habitat light direction, a slight environment tint, and a depth cue (creatures lower on screen are larger and sharper). |
| Catch | Habitat tiles, objective card, tray | Plain white rounded rectangles with 3 px ink borders: generic app chrome on top of the world. | Tiles become "porthole" chips tinted with each habitat's accent over a glassy dark backing; the active habitat's accent flows into the objective card edge and the tray. |
| Catch | Header text | Chocolate text directly on a light sky; on a darker painted scene it will vanish. | Light type with a soft dark drop for scene screens; chocolate ink stays for paper screens. |
| Encounter | Background | The same flat hills; the creature is centred in empty sky with no sense of place or threat. | The habitat scene, dimmed and blurred behind a spotlight on the creature (a radial light pool), so the creature is the lit subject. |
| Encounter | HOLD ring | Cream ring on cream ground: low contrast, reads as a form control. | A glowing ring in the habitat accent, charging with particles that converge on the creature while held. |
| Reveal | Choreography | The card slides up and a corner flattens. No anticipation and no burst; the stats are just there. | Anticipation (creature shakes and glows) → burst (light flash + particles) → the sticker drops with weight (overshoot + thud haptic + sound) → stats tick in → CTA. World-first: foil sweep, a gold "WORLD FIRST" stamp slammed on, confetti, a bigger sound. |
| Reveal | Background | Flat sky and hills again. | Habitat scene, brightened, with god-rays behind the card. |
| Album | Page | Cream paper and dashed white slots: OK as a journal, but it has no texture or lighting, so it feels like a list screen. | Keep the album identity; add a subtle paper grain and a soft top light, and tint the header with the habitat of the last catch. Silhouettes get a faint inner shadow (pressed into the page). |
| Compete / Me | Cards | Generic white cards. | Same paper treatment; the stamps already carry identity. Keep them restrained. |
| All | Loading | Default `ActivityIndicator` on the species page, Compete and save sheet. | Creature-shaped shimmer (a silhouette with a moving highlight). |
| App | Icon + splash | Still the template's Expo icon and a blue (#208AEF) splash. | A real creature on a habitat plate, with the SPØR WILD wordmark on the splash; adaptive foreground/background plus monochrome. |
| All | Sound | Silent. | Short synthesized SFX (generated in-repo, no third-party licences) for hold, catch, reveal, world-first, scan lock and taps, plus a mute toggle in Me. |

## Can the existing art reach the bar?

Yes for the backgrounds. `apps/wild/public/habitats/` has four painted plates (`*-mobile.webp`, 720×960) with matching transparent **foreground layers** (`*-mobile-front.webp`), plus desktop versions at 1600×900. They are the same painterly family as the creatures. Limits:

- Resolution: on the Seeker (1200×2670) the plate is upscaled ~2.8×. Acceptable for a far layer that is softened anyway, but not for a sharp foreground. The foreground cutouts are small, so they stay at the screen edges where softness reads as depth of field.
- Fossil Reef is crimson, not golden: fixed with a colour matrix (hue toward amber, warmer highlights).
- Aspect: plates are 3:4; the Seeker is ~9:20. The plates are cover-cropped and extended upward with the scene's own fog gradient.

If higher-resolution plates are wanted later, the exact spec is in "Plates to generate" below. Nothing is faked in the meantime: the shipped scenes use only these four plates, their foreground layers and procedural light.

## Plates to generate (optional, for a sharper far layer)

Four portrait plates, **1440×3200**, painterly underwater, no creatures, no text, light from the upper left. Each as two layers: a far plate (opaque) and a foreground ledge/rock cutout (PNG with alpha, bottom 30%).

1. **Hatchery Shoals**: sunlit turquoise shallows, cream sand ripples, warm caustics. Palette #6FD3C3 / #F4D9A6 / #FFF3D0.
2. **Fossil Reef**: ancient amber reef with fossil ribs and ammonite shapes, golden haze. Palette #C8913A / #7A4A1E / #F2D08A.
3. **Storm Belt**: electric violet water, dark storm clouds above the surface, lightning-lit particles. Palette #3B1E5E / #8C4FD8 / #E9D2FF.
4. **Quiet Deep**: cool blue abyss, faint god-rays, dark rock shelves, sparse plankton. Palette #061A33 / #1F5FA8 / #9FD4FF.
