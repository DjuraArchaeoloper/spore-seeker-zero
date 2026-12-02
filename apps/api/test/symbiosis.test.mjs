import assert from "node:assert/strict";
import test from "node:test";
import { Keypair } from "@solana/web3.js";
import { createCoinGeckoClient, isEligible, parsePool } from "../src/symbiosis/coingecko.ts";
import { buildCatalogue, selectPool } from "../src/symbiosis/catalogue.ts";
import { habitatExpression } from "../../../packages/shared/src/habitat.ts";

// Synthetic response fixtures. No live pool claims or credentials.
const address = (seed) => Keypair.fromSeed(new Uint8Array(32).fill(seed)).publicKey.toBase58();
const at = new Date("2026-12-02T12:00:00.000Z");
function fixture(seed = 1) {
  return {
    id: `solana_${address(seed)}`,
    type: "pool",
    attributes: {
      address: address(seed),
      name: "Fixture / SOL",
      pool_created_at: "2026-12-01T12:00:00Z",
      reserve_in_usd: "10000.0",
      volume_usd: { h24: "1000" },
      transactions: { h24: { buys: 2, sells: 3 } },
      price_change_percentage: { h24: "-3.5" },
    },
    relationships: {
      base_token: { data: { id: `solana_${address(20)}`, type: "token" } },
      quote_token: { data: { id: "solana_So11111111111111111111111111111111111111112", type: "token" } },
    },
  };
}

test("validates canonical addresses, quote mints, dates and normalized amounts", () => {
  const row = fixture();
  const reading = parsePool(row, at);
  assert.equal(isEligible(reading), true);
  assert.equal(reading.observation.transactions24h, 5);
  assert.equal(reading.observation.priceMovement24hPct, 3.5);
  assert.equal(parsePool({ ...row, id: "ethereum_wrong" }, at), null);
  row.attributes.reserve_in_usd = "Infinity";
  assert.equal(isEligible(parsePool(row, at)), false);
  row.attributes.pool_created_at = "2026-11-31T12:00:00Z";
  assert.equal(parsePool(row, at), null);
  row.attributes.pool_created_at = "2026-12-03T12:00:00Z";
  assert.equal(parsePool(row, at), null);
  row.attributes.pool_created_at = "2026-12-01T12:00:00Z";
  row.relationships.quote_token.data.id = `solana_${address(9)}`;
  assert.equal(parsePool(row, at), null);
});

test("catalogue order, deduplication and selection converge on retries", () => {
  const older = parsePool(fixture(), at);
  const newer = parsePool(fixture(), new Date(at.getTime() + 1));
  const other = parsePool(fixture(2), at);
  const left = buildCatalogue("fixture", at, "megafilter", [older, newer, other]);
  const right = buildCatalogue("fixture", at, "megafilter", [other, older, newer]);
  assert.deepEqual(left, right);
  assert.equal(left.pools.length, 2);
  assert.equal(left.pools.find(({ pool }) => pool.id === newer.pool.id).observation.observedAt, newer.observation.observedAt);
  assert.deepEqual(selectPool(left, address(3), "10"), selectPool(right, address(3), "10"));
  assert.equal(selectPool(buildCatalogue("fixture", at, "new_pools", []), address(3), "10"), null);
});

test("provider denial falls back once and 429 does not fan out", async () => {
  const paths = [];
  const client = createCoinGeckoClient("fixture-key", async (url, options) => {
    const { pathname } = new URL(url);
    paths.push(pathname);
    assert.equal(options.redirect, "error");
    return paths.length === 1 ? new Response(null, { status: 403 }) : Response.json({ data: [] });
  });
  assert.equal((await client.discover()).source, "new_pools");
  assert.deepEqual(paths, [
    "/api/v3/onchain/pools/megafilter", "/api/v3/onchain/networks/solana/new_pools",
  ]);
  let calls = 0;
  const throttled = createCoinGeckoClient("fixture-key", async () => {
    calls++;
    return new Response(null, { status: 429 });
  });
  await assert.rejects(throttled.discover());
  assert.equal(calls, 1);
  const recovered = createCoinGeckoClient("fixture-key", async () => Response.json({ data: [] }));
  assert.equal((await recovered.discover()).source, "megafilter");
  await assert.rejects(recovered.observe(["https://example.com"]), /Invalid tracked/);
});

test("expression distinguishes unknown, stale, zero and capped readings", () => {
  const now = at.getTime();
  const observed = parsePool(fixture(), at).observation;
  assert.equal(habitatExpression(null, now).membrane, 0.5);
  assert.equal(habitatExpression(observed, now - 1).state, "unavailable");
  assert.equal(habitatExpression(observed, now + 300_001).state, "stale");
  assert.equal(habitatExpression({ ...observed, reserveUsd: 0 }, now).membrane, 0);
  assert.equal(habitatExpression({ ...observed, reserveUsd: 1e100 }, now).membrane, 1);
  assert.equal(habitatExpression({ ...observed, reserveUsd: NaN }, now).membrane, 0.5);
});

test("discovery bounds pagination and rejects oversized responses", async () => {
  let pages = 0;
  const full = createCoinGeckoClient("fixture-key", async (url) => {
    pages++;
    const query = new URL(url).searchParams;
    assert.equal(query.get("page"), String(pages));
    assert.equal(query.get("networks"), "solana");
    assert.equal(query.get("pool_created_hour_min"), "24");
    return Response.json({ data: Array.from({ length: 20 }, () => fixture()) });
  });
  await full.discover();
  assert.equal(pages, 3);

  const oversized = createCoinGeckoClient("fixture-key", async () =>
    new Response("x".repeat(512_001)),
  );
  await assert.rejects(oversized.discover(), /response exceeded limit/);
});
