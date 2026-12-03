import assert from "node:assert/strict";
import test from "node:test";
import { CoinGeckoRateLimit } from "@spore/shared/coingecko";
import { createFieldService, parseTrendingPools } from "../lib/field.ts";
import { genomeForMint, readCollection } from "../lib/species.ts";

const mint = "So11111111111111111111111111111111111111112";
const otherMint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const pool = "6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS";
const otherPool = "7K52aYQW9rWGjwZmQ7o2d1P6E7bji6hSMsqaLy5EcxLh";
const observedAt = "2026-12-03T12:00:00.000Z";

// Synthetic transport fixture. No fixture is available to the running app.
function payload() {
  const row = (address, reserve) => ({
    id: `solana_${address}`,
    type: "pool",
    attributes: { address, reserve_in_usd: reserve, transactions: { h24: { buys: 5, sells: 2 } } },
    relationships: { base_token: { data: { id: `solana_${mint}`, type: "token" } } },
  });
  return {
    data: [row(pool, "1200.00"), row(otherPool, "2900")],
    included: [{
      id: `solana_${mint}`,
      type: "token",
      attributes: { address: mint, name: "Fixture", symbol: "TEST" },
    }],
  };
}

test("canonical Solana mint has a fixed versioned genome", () => {
  assert.equal(genomeForMint(mint), "45cdf9c8f38dcf32910246689a372748");
  assert.notEqual(genomeForMint(mint), genomeForMint(otherMint));
  assert.throws(() => genomeForMint("solana_fake"), TypeError);
});

test("keeps one species per mint and takes readings from the deeper duplicate pool", () => {
  assert.deepEqual(parseTrendingPools(payload(), observedAt), [
    { mint, name: "Fixture", symbol: "TEST", pool: otherPool, liquidityUsd: 2900, swaps24h: 7, observedAt },
  ]);
  const invalid = payload();
  invalid.included[0].id = `ethereum_${mint}`;
  assert.throws(() => parseTrendingPools(invalid, observedAt), /No eligible/);
});

test("fresh reads share one request, upstream failure returns a dated cache, and an expired or cold cache stays empty", async () => {
  let now = Date.parse(observedAt);
  let requests = 0;
  let fail = false;
  const get = createFieldService(async () => {
    requests++;
    if (fail) throw new CoinGeckoRateLimit("3600", now);
    return payload();
  }, () => now);

  const [first, second] = await Promise.all([get(), get()]);
  assert.equal(first, second);
  assert.equal(first.status, "live");
  assert.equal(requests, 1);
  fail = true;
  now += 121_000;
  const cached = await get();
  assert.equal(cached.status, "cached");
  assert.equal(cached.observedAt, first.observedAt);
  assert.deepEqual(cached.species, first.species);
  assert.equal(await get().then((field) => field.status), "cached");
  assert.equal(requests, 2);
  now += 86_400_000;
  assert.equal(await get(), undefined);
  const cold = createFieldService(() => { throw new Error("offline"); }, () => now);
  assert.equal(await cold(), undefined);
});

test("the local field log skips invalid and duplicate records", () => {
  const [species] = parseTrendingPools(payload(), observedAt);
  const good = { species, discoveredAt: observedAt };
  assert.deepEqual(readCollection(JSON.stringify([null, good, good, { ...good, discoveredAt: "" }])), [good]);
  assert.deepEqual(readCollection("broken{"), []);
});
