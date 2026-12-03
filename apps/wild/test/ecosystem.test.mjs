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
  const store = openStore(workerData.path);
  parentPort.postMessage("ready");
  const gate = new Int32Array(workerData.gate);
  Atomics.wait(gate, 0, 0);
  parentPort.postMessage(store.capture(undefined, "shoals", mint, undefined, now));
  store.close();
} else {
  test("independent SQLite connections award one first contact under simultaneous claims", async () => {
    const directory = mkdtempSync(join(tmpdir(), "wild-race-"));
    const path = join(directory, "field.sqlite");
    const store = openStore(path);
    try {
      store.saveSurvey("shoals", [reading], now);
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
      assert.equal(store.history(mint, 5, 0).length, 2);
      const winner = a.finding.discovery.first ? a : b;
      const retry = store.discover(winner.token, "shoals", mint, undefined, now + 1);
      assert.equal(retry.finding.first.discoveredAt, observedAt);
      assert.equal(winner.finding.newDiscovery, true);
      assert.equal(retry.finding.newDiscovery, false);
      assert.equal(store.history(mint, 5, 0).length, 2);
    } finally {
      store.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("guest upgrade retains claims, and invited explorers extend the public trail", async () => {
    const directory = mkdtempSync(join(tmpdir(), "wild-lineage-"));
    const path = join(directory, "field.sqlite");
    let store = openStore(path);
    try {
      store.saveSurvey("shoals", [reading], now);
      const guest = store.discover(undefined, "shoals", mint, undefined, now);
      assert.equal(store.collect(guest.token, mint, now).collected, true);
      const password = await hashPassword("a test-only passphrase");
      assert.equal(await verifyPassword("a test-only passphrase", password), true);
      assert.equal(await verifyPassword("incorrect test phrase", password), false);
      const account = store.register(guest.token, "first-explorer", password, undefined, now);
      assert.equal(store.actor(guest.token, now), undefined);
      const explorer = store.actor(account, now);
      assert.equal(store.collection(explorer.id)[0].first, true);
      assert.deepEqual(store.guideProgress(explorer.id, [mint]), { total: 1, collected: 1, marked: [mint] });
      assert.equal(store.browse(10, 0, "dem")[0].species.mint, mint);
      assert.deepEqual(store.browse(10, 0, "missing"), []);
      assert.equal(store.inviter(explorer.invite), "first-explorer");
      assert.equal(store.first(mint).handle, "first-explorer");
      const invited = store.discover(undefined, "shoals", mint, explorer.invite, now + 1);
      assert.equal(invited.finding.discovery.first, false);
      const second = store.register(invited.token, "second-explorer", password, explorer.invite, now + 2);
      store.collect(second, mint, now + 2);
      store.close();
      store = openStore(path);
      assert.equal(store.profile("first-explorer", 10, 0).trail[0].handle, "second-explorer");
      assert.equal(store.profile("second-explorer", 10, 0).collection[0].first, false);
      assert.equal(store.first(mint).handle, "first-explorer");
      assert.equal(store.actor(second, now + 3).handle, "second-explorer");
    } finally {
      store.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("survey cache persists with explicit expiry, and later measurements leave the genome stable", () => {
    const store = openStore(":memory:");
    try {
      store.saveSurvey("shoals", [reading], now);
      assert.equal(store.survey("shoals", now).status, "live");
      assert.equal(store.survey("shoals", now + SURVEY_TTL).status, "cached");
      assert.equal(store.survey("shoals", now + SURVEY_MAX_AGE).status, "unavailable");
      const initial = genomeForMint(store.species(mint).species.mint);
      const then = now + SURVEY_TTL + 1;
      const updated = { ...observation, transactions24h: 1800, priceMovement24hPct: -45, observedAt: new Date(then).toISOString() };
      store.saveObservations(new Map([[mint, updated]]), then);
      assert.deepEqual(store.evolution(mint).earlier, observation);
      assert.deepEqual(store.evolution(mint).current, updated);
      store.saveObservations(new Map(), then + 1000);
      assert.deepEqual(store.evolution(mint).current, updated);
      assert.equal(genomeForMint(store.species(mint).species.mint), initial);
    } finally { store.close(); }
  });

  test("provider leases and limits prevent duplicate or unbounded upstream work", () => {
    const store = openStore(":memory:");
    try {
      assert.equal(store.reserveProvider("one", now), true);
      assert.equal(store.reserveProvider("one", now), false);
      for (let index = 0; index < 11; index++) assert.equal(store.reserveProvider("other:" + index, now), true);
      for (let index = 0; index < 350; index++) assert.equal(store.reserveProvider("overflow:" + index, now), false);
      assert.equal(store.reserveProvider("next", now + 60_000), true);
      store.finishProvider("next", now + 90_000, now + 360_000);
      assert.equal(store.reserveProvider("rate-limited", now + 120_000), false);
    } finally { store.close(); }
  });
}
