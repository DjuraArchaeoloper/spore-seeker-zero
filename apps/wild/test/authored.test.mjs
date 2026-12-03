import assert from "node:assert/strict";
import test from "node:test";
import { anatomy } from "../app/dive/anatomy.ts";
import { authoredSubjects } from "../creatures/authored/subjects.ts";
import { assembly, families, familyInfo } from "../creatures/authored/plan.ts";
import { genomeForMint } from "../lib/species.ts";

test("the authored pilot covers six distinct torso designs per family and keeps each mint genome", () => {
  assert.equal(authoredSubjects.length, 18);
  assert.equal(new Set(authoredSubjects.map(({ mint }) => mint)).size, 18);
  for (const family of families) {
    const profiles = authoredSubjects
      .map((subject) => ({ ...subject, profile: anatomy(subject.mint) }))
      .filter(({ profile }) => profile.kind === family);
    assert.equal(profiles.length, 6);
    const plans = profiles.map(({ profile }) => assembly(profile));
    assert.equal(new Set(plans.map(({ core }) => core)).size, 6);
    for (const { mint, profile, reference } of profiles) {
      const model = assembly(profile);
      assert.equal(model.genome, genomeForMint(mint));
      assert.equal(model.family, family);
      assert.deepEqual(model, assembly(anatomy(mint)));
      if (reference) {
        assert.equal(reference, familyInfo[family].title);
        assert.equal(model.slot, 0);
      }
    }
  }
});

test("families outside the authored pilot keep the existing game renderer", () => {
  const profile = anatomy("kQ7vLoHAyf8PMdBY92uZMdnHyioD9kHPj66hJGz9CBD");
  assert.equal(profile.kind, "ray");
  assert.equal(assembly(profile), null);
});
