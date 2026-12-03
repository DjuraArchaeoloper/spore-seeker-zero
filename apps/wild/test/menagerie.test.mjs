import assert from "node:assert/strict";
import test from "node:test";
import { anatomy } from "../app/dive/anatomy.ts";
import { atlasSubjects } from "../creatures/atlas-data.ts";
import { blueprint, contours, MENAGERIE_VERSION } from "../creatures/model.ts";
import { genomeForMint } from "../lib/species.ts";

const profiles = atlasSubjects.map(({ mint }) => anatomy(mint));

function partsOf(nodes) {
  return nodes.flatMap((part) => [part, ...partsOf(part.children)]);
}

function geometry(nodes) {
  return nodes.map(({ shape, x, y, w, h, angle, children }) => ({
    shape, x, y, w, h, angle, children: geometry(children),
  }));
}

test("Menagerie keeps the atlas's 58 canonical genomes and body families", () => {
  assert.equal(profiles.length, 58);
  assert.equal(new Set(profiles.map(({ genome }) => genome)).size, profiles.length);
  assert.equal(new Set(profiles.map(({ kind }) => kind)).size, 8);
  for (const [index, profile] of profiles.entries()) {
    const model = blueprint(profile);
    assert.equal(profile.genome, genomeForMint(atlasSubjects[index].mint));
    assert.equal(model.genome, profile.genome);
    assert.equal(model.kind, profile.kind);
    assert.equal(model.version, MENAGERIE_VERSION);
    assert.deepEqual(model, blueprint(anatomy(atlasSubjects[index].mint)));
  }
});

test("every atlas specimen has distinct geometry and bounded articulated parts", () => {
  const shapes = new Set();
  const structures = new Set();
  const motion = new Set();
  const materials = new Set();
  for (const profile of profiles) {
    const model = blueprint(profile);
    structures.add(JSON.stringify(geometry(model.parts)));
    const parts = partsOf(model.parts);
    assert.ok(parts.length >= 8 && parts.length < 64);
    assert.ok(parts.some(({ motion }) => motion !== "fixed"));
    for (const part of parts) {
      assert.ok(contours[part.shape]);
      assert.ok(part.w > 0 && part.w < 145);
      assert.ok(part.h > 0 && part.h < 145);
      assert.ok([part.w, part.h, part.x, part.y, part.angle, part.phase, part.travel].every(Number.isFinite));
      shapes.add(part.shape);
      motion.add(part.motion);
      materials.add(part.surface);
    }
  }
  assert.equal(structures.size, profiles.length);
  assert.ok(shapes.has("ring") && shapes.has("lattice"));
  assert.ok(shapes.size >= 15);
  assert.ok(motion.has("stride") && motion.has("fin") && motion.has("curl"));
  assert.equal(materials.size, 8);
});
