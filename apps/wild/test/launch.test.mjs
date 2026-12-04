import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { providerText } from "../lib/field.ts";
import { reservedHandle, verifyPassword } from "../lib/server/auth.ts";
import { DATABASE_APPLICATION_ID, SCHEMA_VERSION, openStore } from "../lib/server/store.ts";
import { issueSighting, metricsAllowed, mutationOrigin, networkBucket, verifySighting } from "../lib/server/security.ts";

const now = Date.parse("2026-12-04T13:00:00Z");
const mint = "So11111111111111111111111111111111111111112";
const pool = "6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS";
const date = new Date(now).toISOString();

test("a public sighting is tied to the browser, habitat, specimen, and its expiry", () => {
  const browser = "A".repeat(32);
  const proof = issueSighting(browser, "reef", mint, now);
  assert.equal(verifySighting(proof, browser, "reef", mint, now + 1), true);
  assert.equal(verifySighting(proof, null, "reef", mint, now + 1), false);
  assert.equal(verifySighting(proof, "B".repeat(32), "reef", mint, now + 1), false);
  assert.equal(verifySighting(proof, browser, "deep", mint, now + 1), false);
  assert.equal(verifySighting(proof, browser, "reef", pool, now + 1), false);
  assert.equal(verifySighting(proof, browser, "reef", mint, now - 1), false);
  assert.equal(verifySighting(proof, browser, "reef", mint, now + 900_000), false);
  assert.equal(verifySighting({}, browser, "reef", mint, now + 1), false);
});

test("origin validation, network prefix grouping, and metadata-safe public names", () => {
  const request = (origin, host, site) => ({ headers: new Headers({ origin, host, "sec-fetch-site": site }) });
  assert.equal(mutationOrigin(request("http://localhost:3000", "localhost:3000", "same-origin")), "http://localhost:3000");
  assert.equal(mutationOrigin(request("http://localhost:3000", "localhost:3000", "cross-site")), null);
  assert.equal(mutationOrigin(request("http://localhost:3001", "localhost:3000", "same-site")), null);
  assert.equal(networkBucket("2001:db8:abcd:8::1"), networkBucket("2001:0db8:abcd:0008:0000:0000:0000:0009"));
  assert.notEqual(networkBucket("2001:db8:abcd:8::1"), networkBucket("2001:db8:abcd:9::1"));
  assert.equal(networkBucket("192.0.2.1"), networkBucket("::ffff:192.0.2.1"));
  assert.equal(networkBucket("192.0.2.1, 192.0.2.8"), "unknown");
  assert.equal(providerText(" \u202Etest\u0000\n ", 10), "test");
  assert.equal(reservedHandle("administrator"), true);
});

test("malformed persisted credentials fail closed", async () => {
  assert.equal(await verifyPassword("possible passphrase", "not a valid value"), false);
});

test("WILD initializes idempotently and refuses unrelated or newer SQLite files", () => {
  const folder = mkdtempSync(join(tmpdir(), "wild-launch-"));
  const path = join(folder, "wild.sqlite");
  try {
    const first = openStore(path);
    assert.equal(first.ready(), SCHEMA_VERSION);
    first.close();
    const reopened = openStore(path);
    assert.equal(reopened.ready(), SCHEMA_VERSION);
    reopened.close();
    const raw = new DatabaseSync(path);
    assert.equal(raw.prepare("PRAGMA application_id").get().application_id, DATABASE_APPLICATION_ID);
    raw.exec("PRAGMA user_version=200");
    raw.close();
    assert.throws(() => openStore(path), /not compatible/);
    const foreign = join(folder, "not-wild.sqlite");
    const other = new DatabaseSync(foreign);
    other.exec("CREATE TABLE unrelated(x INTEGER)");
    other.close();
    assert.throws(() => openStore(foreign), /unrelated database/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("measurement counts one first catch and one return per day and accepts privacy signals", () => {
  const store = openStore(":memory:");
  try {
    const input = { species: { mint, pool, name: "Fixture", symbol: "RC", liquidityUsd: 1000, swaps24h: 3, observedAt: date },
      observation: { observedAt: date, reserveUsd: 1000, volume24hUsd: 50, transactions24h: 3, priceMovement24hPct: null, poolAgeDays: 2 } };
    store.saveSurvey("reef", [input], now);
    const first = store.capture(undefined, "reef", mint, undefined, now, true);
    store.capture(first.token, "reef", mint, undefined, now + 1, true);
    const id = store.actor(first.token, now).id;
    store.recordMetric(id, "returning_explorers", now);
    assert.deepEqual(store.metrics(now + 1).events.map(({ event, count }) => [event, count]), [["first_captures", 1]]);
    const later = now + 86_400_000;
    store.recordMetric(id, "returning_explorers", later);
    store.recordMetric(id, "returning_explorers", later + 1);
    store.recordMetric(id, "species_shares", later);
    store.recordMetric(id, "species_shares", later + 1);
    assert.deepEqual(store.metrics(later + 2).events.map(({ event, count }) => [event, count]), [
      ["returning_explorers", 1], ["species_shares", 1], ["first_captures", 1],
    ]);
    const old = process.env.WILD_METRICS_ENABLED;
    process.env.WILD_METRICS_ENABLED = "1";
    try {
      assert.equal(metricsAllowed(new Headers()), true);
      assert.equal(metricsAllowed(new Headers({ "sec-gpc": "1" })), false);
      assert.equal(metricsAllowed(new Headers({ dnt: "1" })), false);
    } finally {
      if (old === undefined) delete process.env.WILD_METRICS_ENABLED;
      else process.env.WILD_METRICS_ENABLED = old;
    }
  } finally { store.close(); }
});
