import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

// The mobile API resolves its store from the environment on first use; point it at a private file before any call.
const home = mkdtempSync(join(tmpdir(), "wild-mobile-"));
const file = join(home, "wild.db");
process.env.TURSO_DATABASE_URL = pathToFileURL(file).href;
delete process.env.COINGECKO_API_KEY;
delete process.env.VERCEL;

const api = await import("../lib/server/mobile-api.ts");
const { getStore, openStore, GRANT_MIN_HOLD } = await import("../lib/server/store.ts");

const mintA = "So11111111111111111111111111111111111111112";
const mintB = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const unknown = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const pool = "6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS";
const base = "https://wild.test/api/mobile/v1/";
let ip = 0;
const nextIp = () => `198.51.100.${++ip}`;

function reading(mint, now) {
  const observedAt = new Date(now).toISOString();
  return {
    species: { mint, pool, name: "Fixture " + mint.slice(0, 4), symbol: "FX", liquidityUsd: 9000, swaps24h: 42, observedAt },
    observation: { observedAt, reserveUsd: 9000, volume24hUsd: 3000, transactions24h: 42, priceMovement24hPct: 3.5, poolAgeDays: 4 },
  };
}

function call(handler, path, { method = "GET", token, body, address = "203.0.113.9", extra } = {}) {
  const headers = { "x-wild-client-ip": address };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const request = new Request(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return extra === undefined ? handler(request) : handler(request, extra);
}
const json = async (response) => ({ status: response.status, body: await response.json() });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function guest(address = nextIp()) {
  const { status, body } = await json(await call(api.guestSession, "session/guest", { method: "POST", address }));
  assert.equal(status, 201);
  assert.match(body.token, /^[A-Za-z0-9_-]{32}$/);
  return body.token;
}

async function open(token, mint = mintA, habitat = "reef") {
  return json(await call(api.grant, "encounter/grant", { method: "POST", token, body: { habitat, mint } }));
}

test.before(async () => {
  const store = await getStore();
  await store.saveSurvey("reef", [reading(mintA, Date.now()), reading(mintB, Date.now())], Date.now());
});

test.after(async () => {
  (await getStore()).close();
  try { rmSync(home, { recursive: true, force: true }); } catch { /* libsql releases Windows file handles lazily */ }
});

test("a guest session plays without a wallet, and the world lists real sightings with attribution", async () => {
  const token = await guest();
  const { status, body } = await json(await call(api.world, "world", { token }));
  assert.equal(status, 200);
  assert.equal(body.habitats.length, 4);
  const reef = body.habitats.find((habitat) => habitat.id === "reef");
  assert.equal(reef.status, "live");
  assert.deepEqual(reef.sightings.map(({ mint }) => mint).sort(), [mintA, mintB].sort());
  assert.equal(reef.sightings[0].catchable, true);
  assert.equal(reef.sightings[0].species.symbol, "FX");
  assert.match(reef.sightings[0].species.genome, /^[0-9a-f]{32}$/);
  assert.equal(body.attribution.text, "Data provided by CoinGecko");
  assert.match(body.notice, /does not buy/);
  assert.equal(body.progress.total, 0);
});

test("the client cannot capture without a valid grant, and unknown or invalid mints are rejected", async () => {
  const token = await guest();
  assert.equal((await call(api.capture, "encounter/capture", { method: "POST", body: { grant: "x".repeat(32) } })).status, 401);
  assert.equal((await json(await call(api.capture, "encounter/capture", { method: "POST", token, body: {} }))).body.error.code, "invalid_request");
  const forged = await json(await call(api.capture, "encounter/capture", { method: "POST", token, body: { grant: "A".repeat(32) } }));
  assert.equal(forged.status, 409);
  assert.equal(forged.body.error.code, "grant_invalid");
  const outside = await open(token, unknown);
  assert.equal(outside.status, 409);
  assert.equal(outside.body.error.code, "unavailable");
  assert.equal((await open(token, mintA, "storm")).body.error.code, "unavailable");
  assert.equal((await open(token, "not-a-mint")).status, 400);
  assert.equal((await json(await call(api.species, `species/${unknown}`, { token, extra: unknown }))).status, 404);
  assert.equal((await json(await call(api.species, "species/nope", { token, extra: "nope" }))).status, 400);
});

test("a grant captures once after the hold; a replayed or another explorer's grant fails", async () => {
  const token = await guest();
  const thief = await guest();
  const opened = await open(token);
  assert.equal(opened.status, 201);
  assert.equal(opened.body.minHoldMs, GRANT_MIN_HOLD);
  assert.equal(opened.body.species.mint, mintA);
  const early = await json(await call(api.capture, "encounter/capture", { method: "POST", token, body: { grant: opened.body.grant } }));
  assert.equal(early.body.error.code, "hold_incomplete");
  await sleep(GRANT_MIN_HOLD + 50);
  const stolen = await json(await call(api.capture, "encounter/capture", { method: "POST", token: thief, body: { grant: opened.body.grant } }));
  assert.equal(stolen.body.error.code, "grant_invalid");
  const caught = await json(await call(api.capture, "encounter/capture", { method: "POST", token, body: { grant: opened.body.grant } }));
  assert.equal(caught.status, 200);
  assert.equal(caught.body.newCollection, true);
  assert.equal(caught.body.species.mint, mintA);
  assert.equal(caught.body.progress.total, 1);
  assert.ok(caught.body.species.fact.text.length > 0);
  const replay = await json(await call(api.capture, "encounter/capture", { method: "POST", token, body: { grant: opened.body.grant } }));
  assert.equal(replay.status, 409);
  assert.equal(replay.body.error.code, "grant_invalid");
  const { body } = await json(await call(api.collection, "collection", { token }));
  assert.deepEqual(body.items.map(({ mint }) => mint), [mintA]);
  assert.equal(body.collected, 1);
  const species = await json(await call(api.species, `species/${mintA}`, { token, extra: mintA }));
  assert.equal(species.body.collected, true);
  assert.equal(species.body.attribution.url, "https://www.coingecko.com/en/api");
  const progress = await json(await call(api.progress, "progress", { token }));
  assert.equal(progress.body.progress.total, 1);
  assert.ok(progress.body.achievements.includes("First specimen"));
});

test("two simultaneous grants for one species make one collection entry; two explorers racing make one world-first", async () => {
  const token = await guest();
  const [first, second] = [await open(token, mintB), await open(token, mintB)];
  await sleep(GRANT_MIN_HOLD + 50);
  // A second, independent store on the same database stands in for a second serverless instance.
  const peer = await openStore(process.env.TURSO_DATABASE_URL);
  const store = await getStore();
  try {
    const results = await Promise.all([
      store.captureGrant(token, first.body.grant, Date.now()),
      peer.captureGrant(token, second.body.grant, Date.now()),
    ]);
    assert.equal(results.filter((result) => result.newCollection).length, 1);
    assert.equal(results[0].progress.total, results[1].progress.total);
    const { body } = await json(await call(api.collection, "collection", { token }));
    assert.equal(body.items.filter(({ mint }) => mint === mintB).length, 1);

    const fresh = "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R";
    await store.saveSurvey("deep", [reading(fresh, Date.now())], Date.now());
    const racers = [await guest(), await guest()];
    const grants = [await open(racers[0], fresh, "deep"), await open(racers[1], fresh, "deep")];
    await sleep(GRANT_MIN_HOLD + 50);
    const race = await Promise.all([
      store.captureGrant(racers[0], grants[0].body.grant, Date.now()),
      peer.captureGrant(racers[1], grants[1].body.grant, Date.now()),
    ]);
    assert.equal(race.filter((result) => result.discovery.first).length, 1);
    assert.ok(race.every((result) => result.newCollection));
  } finally { peer.close(); }
});

test("rate limits are counted in the database and shared across instances", async () => {
  const store = await getStore();
  const peer = await openStore(process.env.TURSO_DATABASE_URL);
  try {
    const now = Date.now();
    assert.equal(await store.allow("shared:bucket", 3, 60_000, now), true);
    assert.equal(await peer.allow("shared:bucket", 3, 60_000, now), true);
    assert.equal(await store.allow("shared:bucket", 3, 60_000, now), true);
    assert.equal(await peer.allow("shared:bucket", 3, 60_000, now), false);
    assert.equal(await store.allow("shared:bucket", 3, 60_000, now + 60_001), true);
    const address = nextIp();
    for (let index = 0; index < api.GUEST_LIMITS.network; index++) {
      assert.equal((await call(api.guestSession, "session/guest", { method: "POST", address })).status, 201);
    }
    const blocked = await call(api.guestSession, "session/guest", { method: "POST", address });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  } finally { peer.close(); }
});

test("guest starts: 40 per network per 10 minutes (a play-test table on one Wi-Fi), at most 5 per install", async () => {
  assert.equal(api.GUEST_LIMITS.network, 40);
  const address = nextIp();
  const install = "install-" + "a".repeat(20);
  const start = (headers) => api.guestSession(new Request(base + "session/guest", { method: "POST", headers: { "x-wild-client-ip": address, ...headers } }));
  for (let index = 0; index < 5; index++) assert.equal((await start({ "x-wild-install": install })).status, 201);
  assert.equal((await start({ "x-wild-install": install })).status, 429, "one install cannot mint explorers");
  // Other players on the same network are unaffected by that install.
  for (let index = 0; index < 10; index++) assert.equal((await start({ "x-wild-install": `install-${index}-${"b".repeat(16)}` })).status, 201);
  // A malformed install id is ignored, not trusted; the network limit still applies.
  assert.equal((await start({ "x-wild-install": "x" })).status, 201);
});

test("bearer tokens are separate from browser sessions and can be revoked", async () => {
  const token = await guest();
  const store = await getStore();
  assert.ok(await store.mobileActor(token, Date.now()));
  assert.equal(await store.actor(token, Date.now()), undefined);
  assert.equal((await call(api.revokeSession, "session/revoke", { method: "POST", token })).status, 200);
  assert.equal((await call(api.collection, "collection", { token })).status, 401);
  assert.equal((await call(api.revokeSession, "session/revoke", { method: "POST", token })).status, 401);
  assert.equal((await json(await call(api.grant, "encounter/grant", { method: "POST", token, body: { habitat: "reef", mint: mintA } }))).status, 401);
});

test("past 24 hours a habitat shows only when it was last seen, never stale CoinGecko data", async () => {
  const store = await getStore();
  const old = Date.now() - 2 * 86_400_000;
  await store.saveSurvey("shoals", [reading(mintA, old)], old);
  const { body } = await json(await call(api.world, "world", { address: nextIp() }));
  const shoals = body.habitats.find((habitat) => habitat.id === "shoals");
  assert.equal(shoals.status, "unavailable");
  assert.equal(shoals.lastSeenAt, new Date(old).toISOString());
  assert.deepEqual(shoals.sightings, []);
});
