import assert from "node:assert/strict";
import test from "node:test";
import { anatomy, ANATOMY_VERSION } from "../app/dive/anatomy.ts";
import { habitatPosition, trackCapture } from "../app/dive/current.ts";
import { expeditionDay, expeditionHabitat, observationNote, UTC_DAY } from "../lib/play.ts";
import { openStore } from "../lib/server/store.ts";
import { genomeForMint } from "../lib/species.ts";

const mint = "So11111111111111111111111111111111111111112";
const otherMint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const pool = "6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS";
const now = Date.parse("2026-12-03T12:00:00Z");
const observedAt = new Date(now).toISOString();
const observation = { observedAt, reserveUsd: 10000, volume24hUsd: 32000, transactions24h: 61, priceMovement24hPct: -16, poolAgeDays: 1 };
const reading = (address) => ({
  species: { mint: address, pool, name: "Fixture", symbol: "TEST", liquidityUsd: 10000, swaps24h: 61, observedAt },
  observation,
});

test("WILD anatomy retains known genomes and derives eight structures and iridescent morphs", async () => {
  assert.equal(anatomy(mint).version, ANATOMY_VERSION);
  assert.equal(anatomy(mint).genome, genomeForMint(mint));
  assert.deepEqual(anatomy(mint), anatomy(mint));
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const forms = new Set();
  let iridescent = 0;
  for (let i = 1; i < alphabet.length; i++) {
    const profile = anatomy("1".repeat(31) + alphabet[i]);
    forms.add(profile.kind);
    if (profile.iridescent) iridescent++;
  }
  assert.equal(forms.size, 8);
  assert.ok(iridescent > 0 && iridescent < 12);
});

test("species move independently and each water has its own current; reduced motion parks wildlife", async () => {
  const signal = { mint, ageDays: 5, movement: null, swaps: null };
  const a = anatomy(mint);
  const b = anatomy(otherMint);
  assert.notDeepEqual(habitatPosition("shoals", a, signal, 0, 0), habitatPosition("shoals", a, signal, 0, 5));
  assert.notDeepEqual(habitatPosition("storm", a, signal, 0, 5), habitatPosition("deep", a, signal, 0, 5));
  assert.notDeepEqual(habitatPosition("reef", a, signal, 0, 5), habitatPosition("reef", b, signal, 1, 5));
  assert.deepEqual(habitatPosition("reef", a, signal, 0, 1, true), habitatPosition("reef", a, signal, 0, 30, true));
});

test("the capture ring advances while aligned and decays outside the creature’s range", async () => {
  let progress = 0;
  for (let i = 0; i < 10; i++) progress = trackCapture(progress, 15, 85, .049);
  assert.equal(progress, 1);
  assert.ok(trackCapture(progress, 95, 85, .04) < progress);
  assert.equal(trackCapture(0, 90, 85, .05), 0);
  assert.equal(trackCapture(0, 3, 85, 60), trackCapture(0, 3, 85, .055));
});

test("a capture awards the first claim and journal entry together, and the pinned daily persists through a survey refresh", async () => {
  const store = await openStore(":memory:");
  try {
    const habitat = expeditionHabitat(now);
    await store.saveSurvey(habitat, [reading(mint), reading(otherMint)], now);
    const snapshot = await store.ensureDaily(await store.survey(habitat, now), now);
    assert.equal(snapshot.day, expeditionDay(now));
    assert.equal(snapshot.signals.length, 2);
    await assert.rejects(() => store.capture(undefined, "deep" === habitat ? "reef" : "deep", mint, undefined, now), /unavailable/);
    const result = await store.capture(undefined, habitat, mint, undefined, now + 1);
    assert.equal(result.finding.collected, true);
    assert.equal(result.finding.newCollection, true);
    assert.equal(result.finding.discovery.first, true);
    assert.equal(result.finding.progress.habitats[habitat], 1);
    assert.deepEqual(result.finding.progress.daily.seen, [mint]);
    const repeat = await store.capture(result.token, habitat, mint, undefined, now + 2);
    assert.equal(repeat.finding.newCollection, false);
    assert.equal(repeat.finding.progress.habitats[habitat], 1);
    assert.deepEqual(repeat.finding.progress.daily.seen, [mint]);
    await store.saveSurvey(habitat, [], now + 1000);
    assert.deepEqual(await store.ensureDaily(await store.survey(habitat, now + 1000), now + 1000), snapshot);
    const finished = await store.capture(result.token, habitat, otherMint, undefined, now + 2000);
    assert.equal(finished.finding.progress.daily.seen.length, 2);
    assert.equal(finished.finding.progress.expeditions, 1);
    const tomorrow = await store.progress((await store.actor(result.token, now + UTC_DAY)).id, now + UTC_DAY);
    assert.equal(tomorrow.daily.seen.length, 0);
    assert.equal(tomorrow.total, 2);
    assert.equal(tomorrow.expeditions, 1);
    await assert.rejects(() => store.capture(result.token, habitat, mint, undefined, now + UTC_DAY), /unavailable/);
  } finally { store.close(); }
});

test("field notes describe the observed pool and preserve the sign and missing-data state", async () => {
  assert.match(observationNote("reef", observation), /1 day old/);
  assert.match(observationNote("storm", observation), /-16%/);
  assert.match(observationNote("deep", observation), /61 swaps/);
  assert.equal(observationNote("deep", null), null);
});
