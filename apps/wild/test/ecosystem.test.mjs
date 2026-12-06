import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { hashPassword, verifyPassword } from "../lib/server/auth.ts";
import { openStore, SURVEY_TTL, SURVEY_MAX_AGE } from "../lib/server/store.ts";
import { genomeForMint } from "../lib/species.ts";

const now = Date.parse("2026-12-03T12:00:00Z");
const mint = "So11111111111111111111111111111111111111112";
const pool = "6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS";
const observedAt = new Date(now).toISOString();
const observation = { observedAt, reserveUsd: 5000, volume24hUsd: 1000, transactions24h: 120, priceMovement24hPct: 20, poolAgeDays: 1 };
const reading = { species: { mint, pool, name: "Test species", symbol: "DEMO", observedAt, liquidityUsd: 5000, swaps24h: 120 }, observation };

if (!isMainThread) {
  const store = await openStore(workerData.path);
  parentPort.postMessage("ready");
  const gate = new Int32Array(workerData.gate);
  Atomics.wait(gate, 0, 0);
  parentPort.postMessage(await store.capture(undefined, "shoals", mint, undefined, now));
  store.close();
} else {
  test("independent SQLite connections award one first contact under simultaneous claims", async () => {
    const directory = mkdtempSync(join(tmpdir(), "wild-race-"));
    const path = join(directory, "field.sqlite");
    const store = await openStore(path);
    try {
      await store.saveSurvey("shoals", [reading], now);
      const shared = new SharedArrayBuffer(4);
      const workers = Array.from({ length: 2 }, () => new Worker(new URL(import.meta.url), { workerData: { path, gate: shared } }));
      await Promise.all(workers.map((worker) => once(worker, "message")));
      const results = Promise.all(workers.map((worker) => once(worker, "message").then(([message]) => message)));
      const exits = Promise.all(workers.map((worker) => once(worker, "exit")));
      Atomics.store(new Int32Array(shared), 0, 1);
      Atomics.notify(new Int32Array(shared), 0, workers.length);
      const [a, b] = await results;
      await exits;
      assert.notEqual(a.token, b.token);
      assert.equal(a.finding.collected, true);
      assert.equal(b.finding.collected, true);
      assert.equal(Number(a.finding.discovery.first) + Number(b.finding.discovery.first), 1);
      assert.equal((await store.history(mint, 5, 0)).length, 2);
      const winner = a.finding.discovery.first ? a : b;
      const retry = await store.discover(winner.token, "shoals", mint, undefined, now + 1);
      assert.equal(retry.finding.first.discoveredAt, observedAt);
      assert.equal(winner.finding.newDiscovery, true);
      assert.equal(retry.finding.newDiscovery, false);
      assert.equal((await store.history(mint, 5, 0)).length, 2);
    } finally {
      store.close();
      try { rmSync(directory, { recursive: true, force: true }); } catch { // libsql releases Windows file handles lazily
      }
    }
  });

  test("guest upgrade retains claims, and invited explorers extend the public trail", async () => {
    const directory = mkdtempSync(join(tmpdir(), "wild-lineage-"));
    const path = join(directory, "field.sqlite");
    let store = await openStore(path);
    try {
      await store.saveSurvey("shoals", [reading], now);
      const guest = await store.discover(undefined, "shoals", mint, undefined, now);
      assert.equal((await store.collect(guest.token, mint, now)).collected, true);
      const password = await hashPassword("a test-only passphrase");
      assert.equal(await verifyPassword("a test-only passphrase", password), true);
      assert.equal(await verifyPassword("incorrect test phrase", password), false);
      const account = await store.register(guest.token, "first-explorer", password, undefined, now);
      assert.equal(await store.actor(guest.token, now), undefined);
      const explorer = await store.actor(account, now);
      assert.equal((await store.collection(explorer.id))[0].first, true);
      assert.deepEqual(await store.guideProgress(explorer.id, [mint]), { total: 1, collected: 1, marked: [mint] });
      assert.equal((await store.browse(10, 0, "dem"))[0].species.mint, mint);
      assert.deepEqual(await store.browse(10, 0, "missing"), []);
      assert.equal(await store.inviter(explorer.invite), "first-explorer");
      assert.equal((await store.first(mint)).handle, "first-explorer");
      const invited = await store.discover(undefined, "shoals", mint, explorer.invite, now + 1);
      assert.equal(invited.finding.discovery.first, false);
      const second = await store.register(invited.token, "second-explorer", password, explorer.invite, now + 2);
      await store.collect(second, mint, now + 2);
      store.close();
      store = await openStore(path);
      assert.equal((await store.profile("first-explorer", 10, 0)).trail[0].handle, "second-explorer");
      assert.equal((await store.profile("second-explorer", 10, 0)).collection[0].first, false);
      assert.equal((await store.first(mint)).handle, "first-explorer");
      assert.equal((await store.actor(second, now + 3)).handle, "second-explorer");
    } finally {
      store.close();
      try { rmSync(directory, { recursive: true, force: true }); } catch { // libsql releases Windows file handles lazily
      }
    }
  });

  test("survey cache persists with explicit expiry, and later measurements leave the genome stable", async () => {
    const store = await openStore(":memory:");
    try {
      await store.saveSurvey("shoals", [reading], now);
      assert.equal((await store.survey("shoals", now)).status, "live");
      assert.equal((await store.survey("shoals", now + SURVEY_TTL)).status, "cached");
      assert.equal((await store.survey("shoals", now + SURVEY_MAX_AGE)).status, "unavailable");
      const initial = genomeForMint((await store.species(mint)).species.mint);
      const then = now + SURVEY_TTL + 1;
      const updated = { ...observation, transactions24h: 1800, priceMovement24hPct: -45, observedAt: new Date(then).toISOString() };
      await store.saveObservations(new Map([[mint, updated]]), then);
      assert.deepEqual((await store.evolution(mint, then)).earlier, observation);
      assert.deepEqual((await store.evolution(mint, then)).current, updated);
      await store.saveObservations(new Map(), then + 1000);
      assert.deepEqual((await store.evolution(mint, then + 1000)).current, updated);
      assert.equal(genomeForMint((await store.species(mint)).species.mint), initial);
      // CoinGecko API Terms s.6.1: past 24 h no market reading is served.
      assert.equal((await store.evolution(mint, then + 86_400_000)).current, null);
      assert.equal((await store.evolution(mint, then + 86_400_000)).earlier, null);
    } finally { store.close(); }
  });

  test("provider leases and limits prevent duplicate or unbounded upstream work", async () => {
    const store = await openStore(":memory:");
    try {
      assert.equal(await store.reserveProvider("one", now), true);
      assert.equal(await store.reserveProvider("one", now), false);
      for (let index = 0; index < 11; index++) assert.equal(await store.reserveProvider("other:" + index, now), true);
      for (let index = 0; index < 350; index++) assert.equal(await store.reserveProvider("overflow:" + index, now), false);
      assert.equal(await store.reserveProvider("next", now + 60_000), true);
      await store.finishProvider("next", now + 90_000, now + 360_000);
      assert.equal(await store.reserveProvider("rate-limited", now + 120_000), false);
    } finally { store.close(); }
  });
}
