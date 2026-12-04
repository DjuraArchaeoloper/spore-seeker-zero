import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { anatomy } from "../app/dive/anatomy.ts";
import { authoredSubjects } from "../creatures/authored/subjects.ts";
import { assembly, families, familyInfo } from "../creatures/authored/plan.ts";
import { requiredCutouts } from "../creatures/authored/artist.ts";
import { components } from "../creatures/authored/components.ts";
import { genomeForMint } from "../lib/species.ts";

test("the authored Menagerie covers six distinct torso designs per family and keeps each mint genome", () => {
  assert.equal(authoredSubjects.length, 48);
  assert.equal(new Set(authoredSubjects.map(({ mint }) => mint)).size, 48);
  const used = new Set();
  for (const family of families) {
    const profiles = authoredSubjects.map((subject) => ({ ...subject, profile: anatomy(subject.mint) }))
      .filter(({ profile }) => profile.kind === family);
    assert.equal(profiles.length, 6);
    assert.equal(new Set(profiles.map(({ profile }) => assembly(profile).core)).size, 6);
    for (const { mint, profile, reference } of profiles) {
      const model = assembly(profile);
      assert.equal(model.genome, genomeForMint(mint));
      assert.equal(model.family, family);
      assert.deepEqual(model, assembly(anatomy(mint)));
      for (const name of requiredCutouts(model)) used.add(name);
      if (reference) {
        assert.equal(reference, familyInfo[family].title);
        assert.equal(model.slot, 0);
      }
    }
  }
  assert.deepEqual([...used].filter((name) => !components[name]), []);
  assert.equal(used.size >= 90, true, "the atlas assembles most of the reusable library");
});

test("the production registry ships both sizes of every content-addressed cutout", () => {
  assert.equal(Object.keys(components).length, 96);
  for (const [compact, portrait, width, height] of Object.values(components)) {
    assert.ok(width > 0 && height > 0);
    assert.notEqual(compact, portrait);
    for (const file of [compact, portrait]) {
      const bytes = readFileSync(new URL("../public/menagerie/" + file, import.meta.url));
      const fingerprint = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
      assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
      assert.ok(file.endsWith("." + fingerprint + ".webp"));
    }
  }
});
