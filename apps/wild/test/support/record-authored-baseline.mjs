// Run once against the approved renderer to freeze its exact draw calls:
//   node --experimental-strip-types test/support/record-authored-baseline.mjs
// Output: test/fixtures/authored-draw-calls.json. The parity test replays the refactored renderer against it.
import { writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { anatomy } from "../../app/dive/anatomy.ts";
import { authoredSubjects } from "../../creatures/authored/subjects.ts";
import { assembly } from "../../creatures/authored/plan.ts";
import { paint, requiredCutouts } from "../../creatures/authored/artist.ts";
import { components } from "../../creatures/authored/components.ts";
import { fakeTextures, parityMints, POSES, record } from "./draw-recorder.mjs";

const mints = parityMints(authoredSubjects, anatomy);
const fixture = {
  source: execSync("git rev-parse HEAD").toString().trim(),
  note: "Draw calls of creatures/authored/artist.ts paint() before the shared-core refactor.",
  species: mints.map((mint) => {
    const profile = anatomy(mint);
    const rig = assembly(profile);
    const cutouts = requiredCutouts(rig);
    return {
      mint, genome: profile.genome, anatomy: profile, assembly: rig, cutouts,
      poses: POSES.map((pose) => ({ ...pose, calls: record(paint, { ...rig, textures: fakeTextures(components, cutouts, pose.tier) }, pose) })),
    };
  }),
};
mkdirSync(new URL("../fixtures/", import.meta.url), { recursive: true });
writeFileSync(new URL("../fixtures/authored-draw-calls.json", import.meta.url), JSON.stringify(fixture));
console.log(`recorded ${mints.length} species x ${POSES.length} poses at ${fixture.source.slice(0, 7)}`);
