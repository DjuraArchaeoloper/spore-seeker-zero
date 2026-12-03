# Symbiosis visual refinement

## What changed

The first habitat renderer squeezed the whole creature on one axis, gave
every family the same drift and changed the intensity of a broad aura.
The observatory gave numerical readings about equal visual weight to the
creature. The review compared that treatment with articulated anatomy,
using the same genome, synthetic volatile reading and fixed body phase.

The retained treatment lets membranes flex, tendrils lag, cores contract
and surface filaments brighten under different motions. The comparison
sheet shows the medusa's inner bell opening, the ray's membrane stretching
and the ribbon's tail carrying a delayed motion. The stills record shape
and light. The lab's live view shows the timing differences. Colour in the
web portrait also follows the specimen's pigment gene.

| Family | Dominant response |
| --- | --- |
| Silk Ray | Lateral membrane stroke with shallow rise |
| Celestial Queen | Broad, slower mantle with a longer phase lag |
| Void Drifter | Slow rise and trailing tendrils |
| Nebula Spine | Quicker longitudinal drift |
| Ribbon Leviathan | Delayed tail motion with a wider roll |
| Pearl Medusa | Compact bell contraction and vertical lift |
| Nova Urchin | Short radial pulse with a brighter centre |
| Astral Chrysalis | Long, restrained inner contraction |
| Crystal Bloom | Slow surface perfusion and a steady body |
| Prism Spine | Shorter surface pulses with restrained roll |

Reserve and activity change extension, pace and light on bounded scales.
Absolute movement adds tension without assigning a good or bad colour.
The dim condition preserves the base artwork. An outage preserves the
last known reading, while missing observations use a neutral pose.

The observatory places the creature in a wide, dark viewing aperture.
Habitat readings and the GeckoTerminal link sit inside a single details
control. The baseline/latest controls, observation time and CoinGecko
attribution remain visible. The public view includes a pause control and
honours system reduced motion.

Mobile keeps the existing flattened, genome-keyed image and applies one
existing anatomy texture in the live pass. Its opacity is driven on the
UI thread by the existing breath phase. The existing art assets, shared
resting render plan and NFT renderer supply genetic identity and the
birth certificate. Device frame-time profiling remains outstanding.

## Development-only comparison lab

Start the web workspace with `npm run dev -w @spore/web`. Open
`/symbiosis/lab` on that local server. The lab loads no pool data from the
network. It uses one fixed representative genome per family and explicitly
labels observations as synthetic. The six states are Calm, Growing, Highly
active, Volatile, Depleted and Recovering.

- **Live specimen** selects family, observation and treatment, and supports
  pausing motion.
- **Six-condition atlas** shows all 60 family/condition combinations.
  Use `/symbiosis/lab?sheet=conditions` to open it directly.
- **Treatment comparison** uses four families with the same synthetic
  volatile reading in both columns. Use `/symbiosis/lab?sheet=treatments`
  to open it directly. The original treatment lives in this dev view.

Capture the atlas and treatment sheets with a desktop-width full-page
screenshot. Reduced motion applies to both treatments. The local
observatory QA captures also use a pool explicitly labeled as a synthetic
fixture.

## Isolated lifecycle

Run the Mongo regression with a loopback MongoDB, isolated from application
data:

```sh
SPORE_TEST_MONGO_PORT=27027 npx --yes tsx --test apps/api/test/symbiosis.mongo.test.mjs
```

The test starts with a finalized fixture birth. Maintenance publishes a
catalogue from a synthetic discovery response and assigns the previously
pending birth. A refresh creates the latest reading. A synthetic provider
503 preserves that reading, which the freshness policy classifies as last
known after the threshold. Recovery advances the observation while preserving
the assignment, its timestamp, baseline and catalogue hash.

## Progress

- [x] Audit the original rendering and compare two treatments in the lab.
- [x] Capture all 60 conditions and four side-by-side treatment pairs.
- [x] Integrate articulated motion into mobile and the observatory.
- [x] Exercise the full isolated habitat lifecycle.
- [x] Verify Chromium at desktop and 390-pixel widths, mobile bundling,
  reduced motion, fixed-genome render tests and habitat regressions.
- [x] Confirm the production build omits the lab route and synthetic browser
  assets. The same URL returns HTTP 404 under `next start`.
- [x] Compare the canonical NFT fixture against its pre-refinement digest.
  The PNG was byte-for-byte identical.
