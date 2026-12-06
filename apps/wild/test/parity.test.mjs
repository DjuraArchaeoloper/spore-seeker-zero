import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { anatomy as sharedAnatomy } from "@spore/shared/wild/anatomy";
import { assembly as sharedAssembly } from "@spore/shared/wild/plan";
import { draws, motion, place, requiredCutouts } from "@spore/shared/wild/rig";
import { anatomy } from "../app/dive/anatomy.ts";
import { paint } from "../creatures/authored/artist.ts";
import { components } from "../creatures/authored/components.ts";
import { fakeTextures, record } from "./support/draw-recorder.mjs";

// Frozen from the approved renderer before the shared-core refactor (see test/support/record-authored-baseline.mjs).
const baseline = JSON.parse(readFileSync(new URL("./fixtures/authored-draw-calls.json", import.meta.url), "utf8"));
const round = (value) => Number(value.toPrecision(15));

test("the baseline covers at least 20 real mints across all eight families", () => {
  assert.ok(baseline.species.length >= 20);
  assert.equal(new Set(baseline.species.map(({ anatomy: profile }) => profile.kind)).size, 8);
});

test("the shared core derives the same genome, anatomy, assembly and cutouts as the approved renderer", () => {
  for (const species of baseline.species) {
    const profile = sharedAnatomy(species.mint);
    assert.equal(profile.genome, species.genome);
    assert.deepEqual(profile, species.anatomy);
    assert.deepEqual(anatomy(species.mint), species.anatomy);
    assert.deepEqual(sharedAssembly(profile), species.assembly);
    assert.deepEqual(requiredCutouts(sharedAssembly(profile)), species.cutouts);
  }
});

test("the refactored web Canvas adapter issues the approved renderer's draw calls exactly", () => {
  let calls = 0;
  for (const species of baseline.species) {
    for (const pose of species.poses) {
      const rig = { ...species.assembly, textures: fakeTextures(components, species.cutouts, pose.tier) };
      const actual = record(paint, rig, pose);
      assert.deepEqual(actual, pose.calls, `${species.mint} at t=${pose.time} (${pose.tier})`);
      calls += actual.length;
    }
  }
  assert.ok(calls > 2000);
});

test("the native path (motion + place + draws, as the Skia adapter runs them) reproduces the same draws", () => {
  for (const species of baseline.species) {
    const rig = sharedAssembly(sharedAnatomy(species.mint));
    for (const pose of species.poses) {
      const textures = fakeTextures(components, species.cutouts, pose.tier);
      const sizes = Object.fromEntries([...textures].map(([key, image]) => [key, [image.width, image.height]]));
      const frame = motion(rig, 96, pose.heading, pose.time, pose.effort);
      // The recorder draws at 2x device scale, at point (180, 140).
      const base = place({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }, 180, 140 + frame.lift, frame.rotation, frame.scaleX, frame.scale);
      const expected = pose.calls.filter(([kind]) => kind !== "alpha");
      const actual = draws(rig, sizes, frame.phase, frame.active, pose.tier, base).flatMap((draw) => [
        ["transform", ...draw.m.map(round)],
        ["image", draw.key, ...(draw.src ?? []), ...draw.dst].map((value) => typeof value === "number" ? round(value) : value),
      ]);
      assert.deepEqual(actual, expected, `${species.mint} at t=${pose.time} (${pose.tier})`);
    }
  }
});
