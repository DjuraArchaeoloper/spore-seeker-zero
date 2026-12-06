import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { ed25519 } from "@noble/curves/ed25519";
import { base58, base64 } from "@scure/base";
import { createSignInMessage } from "@solana/wallet-standard-util";
import { Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

const home = mkdtempSync(join(tmpdir(), "wild-share-"));
process.env.TURSO_DATABASE_URL = pathToFileURL(join(home, "wild.db")).href;
delete process.env.COINGECKO_API_KEY;
delete process.env.HELIUS_API_KEY;
delete process.env.VERCEL;
const payer = Keypair.generate();
process.env.WILD_SEAL_FEE_PAYER = base58.encode(payer.secretKey);

const api = await import("../lib/server/mobile-api.ts");
const run2 = await import("../lib/server/mobile-api-run2.ts");
const run3 = await import("../lib/server/mobile-api-run3.ts");
const seal = await import("../lib/server/seal.ts");
const { getStore, GRANT_MIN_HOLD } = await import("../lib/server/store.ts");

const pool = "6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS";
const mints = ["So11111111111111111111111111111111111111112", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"];
let ip = 0;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function call(handler, path, { method = "POST", token, body } = {}) {
  const headers = { "x-wild-client-ip": `198.51.100.${++ip % 250}` };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  return handler(new Request("https://wild.test/api/mobile/v1/" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
}
const json = async (response) => ({ status: response.status, body: await response.json() });
const reading = (mint, now) => {
  const observedAt = new Date(now).toISOString();
  return { species: { mint, pool, name: "Fixture " + mint.slice(0, 4), symbol: "FX", liquidityUsd: 9000, swaps24h: 42, observedAt },
    observation: { observedAt, reserveUsd: 9000, volume24hUsd: 3000, transactions24h: 42, priceMovement24hPct: 3, poolAgeDays: 40 } };
};
function wallet() {
  const secret = ed25519.utils.randomPrivateKey();
  const publicKey = ed25519.getPublicKey(secret);
  return { secret, publicKey, address: base58.encode(publicKey), keypair: Keypair.fromSeed(secret) };
}
const guest = async () => (await json(await call(api.guestSession, "session/guest"))).body.token;
async function link(token, signer) {
  const challenge = (await json(await call(run2.authChallenge, "auth/challenge", { token, body: { purpose: "link" } }))).body;
  const message = createSignInMessage({ ...challenge.payload, address: signer.address });
  const verified = await json(await call(run2.authVerify, "auth/verify", { token, body: {
    nonce: challenge.payload.nonce, method: "signIn", address: signer.address,
    signedMessage: base64.encode(message), signature: base64.encode(ed25519.sign(message, signer.secret)),
  } }));
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
}
async function catchOne(token, mint) {
  const grant = await json(await call(api.grant, "encounter/grant", { token, body: { habitat: "reef", mint } }));
  assert.equal(grant.status, 201, JSON.stringify(grant.body));
  await sleep(GRANT_MIN_HOLD + 30);
  const caught = await json(await call(api.capture, "encounter/capture", { token, body: { grant: grant.body.grant } }));
  assert.equal(caught.status, 200, JSON.stringify(caught.body));
  return caught.body;
}

const share = async (token, mint) => json(await call(run3.creatureShare, "share/creature", { token, body: { mint } }));
const scan = async (token, payload) => json(await call(run2.scanResolve, "scan/resolve", { token, body: { payload } }));

test.before(async () => {
  await (await getStore()).saveSurvey("reef", mints.map((mint) => reading(mint, Date.now())), Date.now());
});
test.after(async () => {
  (await getStore()).close();
  try { rmSync(home, { recursive: true, force: true }); } catch { /* libsql releases Windows file handles lazily */ }
});

test("show to a friend: a short-lived signed code for a caught species; the friend's scan opens a normal encounter, never a catch", async () => {
  const me = await guest();
  const friend = await guest();
  assert.equal((await share(me, mints[0])).body.error.code, "not_collected");
  await catchOne(me, mints[0]);
  const shown = await share(me, mints[0]);
  assert.equal(shown.status, 201, JSON.stringify(shown.body));
  assert.match(shown.body.payload, /^spor-wild:c1\.So11111111111111111111111111111111111111112\.\d{10}\.[A-Za-z0-9_-]{22}$/);
  assert.ok(Date.parse(shown.body.expiresAt) - Date.now() <= 10 * 60_000 + 1000);
  // Species only: nothing about the sharer is in the code.
  assert.ok(!shown.body.payload.includes(me));

  const before = (await json(await call(api.collection, "collection", { method: "GET", token: friend }))).body.items.length;
  const found = await scan(friend, shown.body.payload);
  assert.equal(found.status, 201, JSON.stringify(found.body));
  assert.equal(found.body.status, "found");
  assert.equal(found.body.source, "friend");
  assert.equal(found.body.mint, mints[0]);
  assert.equal((await json(await call(api.collection, "collection", { method: "GET", token: friend }))).body.items.length, before, "a scan never collects");
  // The grant is a normal one: hold, capture.
  await sleep(GRANT_MIN_HOLD + 30);
  const caught = await json(await call(api.capture, "encounter/capture", { token: friend, body: { grant: found.body.grant } }));
  assert.equal(caught.status, 200, JSON.stringify(caught.body));
  assert.equal(caught.body.worldFirst, false);
});

test("forged, altered and expired creature codes are refused in plain words", async () => {
  const me = await guest();
  const friend = await guest();
  await catchOne(me, mints[1]);
  const { payload } = (await share(me, mints[1])).body;
  const parts = payload.split(".");
  const swapped = [parts[0], mints[2], parts[2], parts[3]].join(".");
  const swappedResult = await scan(friend, swapped);
  assert.equal(swappedResult.body.reason, "invalid-share", JSON.stringify(swappedResult));
  const later = [parts[0], parts[1], String(Number(parts[2]) + 60), parts[3]].join(".");
  assert.equal((await scan(friend, later)).body.reason, "invalid-share");
  assert.equal((await scan(friend, [parts[0], parts[1], "1999999999", parts[3]].join("."))).body.reason, "invalid-share", "a far-future expiry is forged");
  const forged = [parts[0], parts[1], parts[2], "B".repeat(22)].join(".");
  assert.equal((await scan(friend, forged)).body.reason, "invalid-share");
  const security = await import("../lib/server/security.ts");
  const old = security.issueCreatureShare(mints[1], Date.now() - 11 * 60_000).payload;
  const expired = await scan(friend, old);
  assert.equal(expired.status, 422);
  assert.equal(expired.body.reason, "share-expired");
});

test("friend scans are rate limited per explorer", async () => {
  const me = await guest();
  const friend = await guest();
  await catchOne(me, mints[2]);
  const { payload } = (await share(me, mints[2])).body;
  const statuses = [];
  for (let i = 0; i < 12; i++) statuses.push((await scan(friend, payload)).status);
  assert.deepEqual(statuses.slice(0, 10), Array(10).fill(201));
  assert.equal(statuses[11], 429);
});
