import assert from "node:assert/strict";
import test from "node:test";
import { BODY_FAMILY_SLOTS } from "../src/genome.ts";
import { organismPhysiology } from "../src/organismPhysiology.ts";

const observedAt = "2026-01-01T12:00:00.000Z";
const now = Date.parse(observedAt);
const reading = {
  observedAt, reserveUsd: 12_000, volume24hUsd: 1_000, transactions24h: 18,
  priceMovement24hPct: 1, poolAgeDays: 4,
};
const pose = (family, observation = reading, clock = now) =>
  organismPhysiology({ family, genomePeriodMs: 3200, observation, now: clock });

test("all ten families have distinct motion signatures and four responsive tissues", () => {
  const signatures = new Set();
  const tissues = new Set();
  for (const family of BODY_FAMILY_SLOTS) {
    const plan = pose(family);
    signatures.add(JSON.stringify([plan.periodMs, plan.breathX, plan.breathY, plan.rollDegrees, plan.lag]));
    tissues.add(plan.tissue);
  }
  assert.equal(signatures.size, 10);
  assert.deepEqual([...tissues].sort(), ["core", "fins", "surface", "tendrils"]);
});

test("observation extremes stay bounded and stress changes tension without shifting identity", () => {
  for (const family of BODY_FAMILY_SLOTS) {
    const low = pose(family, { ...reading, reserveUsd: 0, volume24hUsd: 0, transactions24h: 0 });
    const high = pose(family, {
      ...reading, reserveUsd: 1e20, volume24hUsd: 1e20, transactions24h: 1e20, priceMovement24hPct: 1e20,
    });
    assert.ok(low.expandX >= 0.88 && high.expandX <= 1.08);
    assert.ok(low.expandY >= 0.91 && high.expandY <= 1.06);
    assert.ok(high.periodMs >= 2500 && low.periodMs <= 13500 && high.periodMs < low.periodMs);
    assert.ok(high.light > low.light && high.tension > low.tension && high.coreExposure > low.coreExposure);
    assert.equal(high.tissue, low.tissue);
    assert.equal(high.lag, low.lag);
  }
});

test("unknown data stays neutral and stale data preserves the last expression", () => {
  const unknown = pose("silk-ray", null);
  assert.equal(unknown.active, false);
  assert.equal(unknown.expandX, 1);
  assert.equal(unknown.expandY, 1);
  assert.equal(unknown.light, 1);
  assert.equal(unknown.tissueOpacity, 0);
  const current = pose("silk-ray");
  const stale = pose("silk-ray", reading, now + 600_000);
  assert.deepEqual(stale, { ...current, state: "stale" });
});
