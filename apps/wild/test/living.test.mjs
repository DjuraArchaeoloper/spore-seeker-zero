import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { HABITAT_IDS } from "../lib/ecosystem.ts";
import { DAY, FRESH_FOR, explorerRank, readingStatus, significantChange, WEEK, weekKey, weekStart } from "../lib/living.ts";
import { achievements } from "../lib/play.ts";
import { openStore } from "../lib/server/store.ts";

const monday = Date.parse("2026-11-30T00:00:00Z");
const now = monday + 3 * DAY;
const mint = (index) => "1".repeat(31) + "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[index];
const pool = "6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS";
const observed = (at, patch = {}) => ({
  observedAt: new Date(at).toISOString(), poolAgeDays: 14, reserveUsd: 18000,
  volume24hUsd: 8000, transactions24h: 52, priceMovement24hPct: -4,
  ...patch,
});
const verified = (index, at = now) => ({
  species: { mint: mint(index), pool, name: "Specimen " + index, symbol: "TEST",
    observedAt: new Date(at).toISOString(), liquidityUsd: 18000, swaps24h: 52 },
  observation: observed(at),
});

test("the weekly route pins genuine current-week surveys once, requires four different mints, and remains playable through an outage", async () => {
  assert.equal(weekStart(monday + 6 * DAY), monday);
  assert.equal(weekKey(monday - 1), "2026-11-23");
  assert.equal(weekKey(monday + WEEK), "2026-12-07");
  const home = mkdtempSync(join(tmpdir(), "wild-weekly-"));
  const file = join(home, "records.sqlite");
  const store = await openStore(file);
  const peer = await openStore(file);
  try {
    for (const [index, id] of HABITAT_IDS.entries()) await store.saveSurvey(id, [verified(index, index === 3 ? monday - 1 : now)], index === 3 ? monday - 1 : now);
    assert.equal(await store.ensureWeekly(now), null);
    await store.saveSurvey("deep", [verified(0)], now);
    assert.equal(await store.ensureWeekly(now), null);
    await store.saveSurvey("shoals", [verified(0), verified(3)], now);
    const route = await store.ensureWeekly(now);
    assert.equal(route.week, "2026-11-30");
    assert.equal(route.targets.length, 4);
    assert.deepEqual(await peer.ensureWeekly(now), route);
    assert.equal(new Set(route.targets.map(({ signal }) => signal.mint)).size, 4);
    assert.equal(route.targets.find((target) => target.habitat === "deep").signal.mint, mint(0));

    const when = now + 2 * DAY;
    for (const { habitat, signal } of route.targets) {
      assert.equal((await peer.survey(habitat, when)).status, "unavailable");
      const a = await peer.capture(undefined, habitat, signal.mint, undefined, when);
      assert.equal(a.finding.progress.weekly.seen.length, 1);
      assert.equal(a.finding.progress.weekly.goal, 4);
      await assert.rejects(() => store.capture(a.token, HABITAT_IDS.find((id) => id !== habitat), signal.mint, undefined, when), /unavailable/);
    }
    assert.deepEqual(await peer.weekly(when), route);
    assert.equal(await peer.weekly(monday + WEEK), null);
    assert.equal(await peer.ensureWeekly(monday + WEEK), null);
  } finally {
    peer.close();
    store.close();
    try { rmSync(home, { recursive: true, force: true }); } catch { // libsql releases Windows file handles lazily
    }
  }
});

test("weekly and global standings credit each new collected mint and first claim once, restrict public scores to named explorers, and share tied places", async () => {
  const store = await openStore(":memory:");
  try {
    for (const [index, id] of HABITAT_IDS.entries()) await store.saveSurvey(id, [verified(index)], now);
    await store.ensureWeekly(now);
    const first = await store.capture(undefined, "shoals", mint(0), undefined, now);
    assert.equal((await store.leaders(now, "global")).length, 0);
    const leader = await store.register(first.token, "reed", "password-hash", undefined, now + 1);
    const second = await store.register(undefined, "silt", "password-hash", undefined, now + 1);
    const third = await store.register(undefined, "shelf", "password-hash", undefined, now + 1);

    for (const [index, habitat] of HABITAT_IDS.entries()) {
      for (const token of [leader, second, third]) await store.capture(token, habitat, mint(index), undefined, now + 5 + index);
    }
    const retries = (await store.capture(leader, "shoals", mint(0), undefined, now + 20)).finding;
    assert.equal(retries.newCollection, false);
    assert.equal(retries.progress.weekly.completed, 1);
    assert.equal(retries.progress.weekly.seen.length, 4);
    assert.equal(explorerRank(retries.progress).name, "Trailfinder");
    assert.ok(achievements(retries.progress).includes("Weekly pathfinder"));
    const table = await store.leaders(now + 22, "weekly");
    assert.deepEqual(table.map(({ score, place }) => [score, place]), [[183, 1], [123, 2], [123, 2]]);
    assert.equal(table.find(({ handle }) => handle === "reed").firsts, 4);

    const next = monday + WEEK;
    for (const [index, id] of HABITAT_IDS.entries()) await store.saveSurvey(id, [verified(index, next)], next);
    await store.ensureWeekly(next);
    assert.equal((await store.leaders(next, "weekly")).length, 0);
    assert.equal((await store.leaders(next, "global"))[0].score, 183);
    for (const [index, habitat] of HABITAT_IDS.entries()) await store.capture(leader, habitat, mint(index), undefined, next + index + 1);
    assert.deepEqual((await store.leaders(next + 5, "weekly")).map(({ score, finds, habitats, routes }) => [score, finds, habitats, routes]),
      [[35, 0, 0, 1]]);
    assert.equal((await store.leaders(next + 5, "global"))[0].score, 218);
  } finally { store.close(); }
});

test("sanctuary privacy and ownership are enforced atomically and survive guest upgrade", async () => {
  const store = await openStore(":memory:");
  try {
    await store.saveSurvey("reef", [verified(0), verified(1)], now);
    const guest = await store.capture(undefined, "reef", mint(0), undefined, now);
    const actor = await store.actor(guest.token, now);
    const outsider = await store.register(undefined, "visitor", "hash", undefined, now);
    await assert.rejects(() => store.saveSanctuary(outsider, "deep", [mint(0)], true, now), /sanctuary/);
    await assert.rejects(() => store.saveSanctuary(guest.token, "deep", [mint(0)], true, now), /sanctuary/);
    assert.equal((await store.saveSanctuary(guest.token, "deep", [mint(0)], false, now)).residents.length, 1);
    await assert.rejects(() => store.saveSanctuary(guest.token, "deep", [mint(0), mint(0)], false, now), /sanctuary/);
    assert.equal((await store.sanctuary(actor.id)).residents[0].species.mint, mint(0));
    assert.equal(await store.publicSanctuary("warden"), null);
    const named = await store.register(guest.token, "warden", "hash", undefined, now);
    assert.equal((await store.sanctuary((await store.actor(named, now)).id)).residents.length, 1);
    await store.saveSanctuary(named, "storm", [mint(0)], true, now);
    assert.equal((await store.publicSanctuary("warden")).habitat, "storm");
    await store.saveSanctuary(named, "deep", [mint(0)], false, now);
    assert.equal(await store.publicSanctuary("warden"), null);
    assert.deepEqual((await store.browse(10, 0, "", actor.id)).map(({ species }) => species.mint), [mint(1)]);
  } finally { store.close(); }
});

test("collection observations surface significant changes and preserve known readings during failures", async () => {
  const store = await openStore(":memory:");
  try {
    await store.saveSurvey("reef", [verified(0), verified(1)], now);
    const guest = await store.capture(undefined, "reef", mint(0), undefined, now);
    const id = (await store.actor(guest.token, now)).id;
    const then = now + FRESH_FOR;
    const updated = observed(then, { transactions24h: 306 });
    await store.saveObservations(new Map([[mint(0), updated]]), then);
    assert.equal((await store.collectionWatch(id, then)).status, "fresh");
    assert.equal((await store.collectionWatch(id, then)).changes[0].label, "More restless");
    assert.equal((await store.collectionWatch(id, then + FRESH_FOR)).status, "cached");
    assert.equal((await store.collectionWatch(id, then + DAY)).status, "unavailable");
    assert.deepEqual((await store.collectionWatch(id, then + DAY)).changes, []);
    assert.deepEqual((await store.evolution(mint(0), then)).current, updated);
    assert.equal(significantChange(observed(then, { transactions24h: null }), observed(now)), null);
    assert.equal(significantChange(observed(now, { transactions24h: 300 }), observed(now)), null);
    assert.equal(readingStatus(updated.observedAt, then - 1), "unavailable");
  } finally { store.close(); }
});
