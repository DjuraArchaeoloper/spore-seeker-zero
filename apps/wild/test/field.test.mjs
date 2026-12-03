import assert from "node:assert/strict";
import test from "node:test";
import { parseHabitat, parseHistorical, parsePoolObservations } from "../lib/field.ts";
import { rarity } from "../lib/ecosystem.ts";
import { genomeForMint, readCollection } from "../lib/species.ts";

const mint = "So11111111111111111111111111111111111111112";
const otherMint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const pool = "6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS";
const otherPool = "7K52aYQW9rWGjwZmQ7o2d1P6E7bji6hSMsqaLy5EcxLh";
const now = "2026-12-03T12:00:00.000Z";

// Synthetic provider fixtures. The running server has no fixture fallback.
function payload() {
  const row = (address, reserve, created) => ({
    id: `solana_${address}`, type: "pool",
    attributes: {
      address, reserve_in_usd: reserve, pool_created_at: created,
      transactions: { h24: { buys: 5, sells: 2 } },
      volume_usd: { h24: "35000.0" }, price_change_percentage: { h24: "-34.4" },
    },
    relationships: { base_token: { data: { id: `solana_${mint}`, type: "token" } } },
  });
  return {
    data: [row(pool, "12000", "2026-12-02T00:00:00Z"), row(otherPool, "29000", "2025-05-01T00:00:00Z")],
    included: [{ id: `solana_${mint}`, type: "token", attributes: { address: mint, name: "Fixture", symbol: "TEST" } }],
  };
}

test("version one genetics remain byte-for-byte stable", () => {
  assert.equal(genomeForMint(mint), "45cdf9c8f38dcf32910246689a372748");
  assert.notEqual(genomeForMint(mint), genomeForMint(otherMint));
  assert.throws(() => genomeForMint("solana_fake"), TypeError);
});

test("habitat criteria match real fields and a survey contains each mint once", () => {
  assert.equal(parseHabitat(payload(), "shoals", now)[0].species.pool, pool);
  for (const habitat of ["reef", "storm", "deep"]) {
    const [reading, duplicate] = parseHabitat(payload(), habitat, now);
    assert.equal(duplicate, undefined);
    assert.equal(reading.species.pool, otherPool);
    assert.equal(reading.observation.priceMovement24hPct, -34.4);
  }
  const invalid = payload();
  invalid.included[0].id = `ethereum_${mint}`;
  assert.throws(() => parseHabitat(invalid, "storm", now), /No valid Solana/);
});

test("tracked readings bind to the monitored mint and retain missing measurements", () => {
  const input = payload();
  input.data = [input.data[0]];
  delete input.data[0].attributes.volume_usd;
  const observations = parsePoolObservations(input, new Map([[pool, mint]]), now);
  assert.equal(observations.get(mint).volume24hUsd, null);
  assert.equal(observations.get(mint).transactions24h, 7);
  assert.throws(() => parsePoolObservations(input, new Map([[pool, otherMint]]), now), /Invalid monitored/);
});

test("history compares a full completed window and does not zero-fill gaps", () => {
  const start = Date.parse(now) / 1000 - 48 * 3600;
  const ohlcv = Array.from({ length: 24 }, (_, i) => [start + i * 3600, 10, 30, 5, i + 10, 100]);
  const input = { data: { type: "ohlcv_request_response", attributes: { ohlcv_list: ohlcv } } };
  const result = parseHistorical(input, now);
  assert.equal(result.volumeUsd, 2400);
  assert.ok(Math.abs(result.movementPct - 230) < 1e-9);
  assert.equal(result.bars, 24);
  ohlcv.splice(5, 1);
  assert.equal(parseHistorical(input, now), null);
});

test("rarity and legacy collection follow their published semantics", () => {
  assert.deepEqual([null, 0, 99, 100, 999, 1000].map(rarity), ["Unclassified", "Elusive", "Elusive", "Uncommon", "Uncommon", "Common"]);
  const [{ species }] = parseHabitat(payload(), "shoals", now);
  const entry = { species, discoveredAt: now };
  assert.deepEqual(readCollection(JSON.stringify([null, entry, entry])), [entry]);
});
