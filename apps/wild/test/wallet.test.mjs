import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { ed25519 } from "@noble/curves/ed25519";
import { base58, base64 } from "@scure/base";
import { createSignInMessage } from "@solana/wallet-standard-util";

const home = mkdtempSync(join(tmpdir(), "wild-wallet-"));
process.env.TURSO_DATABASE_URL = pathToFileURL(join(home, "wild.db")).href;
delete process.env.COINGECKO_API_KEY;
delete process.env.HELIUS_API_KEY;
delete process.env.VERCEL;

const api = await import("../lib/server/mobile-api.ts");
const run2 = await import("../lib/server/mobile-api-run2.ts");
const { getStore, GRANT_MIN_HOLD } = await import("../lib/server/store.ts");

const pool = "6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS";
const mints = ["So11111111111111111111111111111111111111112", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"];
const scanned = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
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
  return { secret, publicKey, address: base58.encode(publicKey) };
}

/** What a wallet returns from MWA sign-in (or signMessages) for the server's payload. */
function sign(signer, payload, { method = "signIn", claim = signer, tamper } = {}) {
  const message = createSignInMessage({ ...payload, ...(tamper ?? {}), address: claim.address });
  return { method, address: claim.address, signedMessage: base64.encode(message), signature: base64.encode(ed25519.sign(message, signer.secret)) };
}

async function guest() {
  return (await json(await call(api.guestSession, "session/guest"))).body.token;
}
async function challenge(token, purpose = "link", address) {
  const response = await json(await call(run2.authChallenge, "auth/challenge", { token, body: { purpose, ...(address ? { address } : {}) } }));
  assert.equal(response.status, 201);
  return response.body;
}
const verify = async (token, nonce, signed) => json(await call(run2.authVerify, "auth/verify", { token, body: { nonce, ...signed } }));
async function catchOne(token, mint) {
  const grant = await json(await call(api.grant, "encounter/grant", { token, body: { habitat: "reef", mint } }));
  assert.equal(grant.status, 201, JSON.stringify(grant.body));
  await sleep(GRANT_MIN_HOLD + 30);
  const caught = await json(await call(api.capture, "encounter/capture", { token, body: { grant: grant.body.grant } }));
  assert.equal(caught.status, 200, JSON.stringify(caught.body));
  return caught.body;
}
const collected = async (token) => (await json(await call(api.collection, "collection", { method: "GET", token }))).body.items.map(({ mint }) => mint).sort();

test.before(async () => {
  await (await getStore()).saveSurvey("reef", mints.map((mint) => reading(mint, Date.now())), Date.now());
});
test.after(async () => {
  (await getStore()).close();
  try { rmSync(home, { recursive: true, force: true }); } catch { /* libsql releases Windows file handles lazily */ }
});

test("the challenge is a server-issued SIWS payload for spor-wild.vercel.app on devnet, expiring within 5 minutes", async () => {
  const token = await guest();
  const { payload, message } = await challenge(token);
  assert.equal(payload.domain, "spor-wild.vercel.app");
  assert.equal(payload.uri, "https://spor-wild.vercel.app");
  assert.equal(payload.statement, "Sign in to SPØR WILD to save your collection");
  assert.equal(payload.chainId, "solana:devnet");
  assert.match(payload.nonce, /^[0-9a-f]{32}$/);
  assert.ok(Date.parse(payload.expirationTime) - Date.parse(payload.issuedAt) <= 5 * 60_000);
  assert.equal(message, null);
  const signer = wallet();
  const fallback = await challenge(token, "link", signer.address);
  assert.match(fallback.message, new RegExp(signer.address));
});

test("a guest saves its collection to a new wallet and keeps it; the nonce cannot be replayed", async () => {
  const token = await guest();
  await catchOne(token, mints[0]);
  const signer = wallet();
  const { payload } = await challenge(token);
  const signed = sign(signer, payload);
  const linked = await verify(token, payload.nonce, signed);
  assert.equal(linked.status, 200, JSON.stringify(linked.body));
  assert.equal(linked.body.outcome, "linked");
  assert.equal(linked.body.wallet, signer.address);
  assert.deepEqual(await collected(token), [mints[0]]);
  const replay = await verify(token, payload.nonce, signed);
  assert.equal(replay.status, 409);
  assert.equal(replay.body.error.code, "challenge_invalid");
  const meView = await json(await call(run2.me, "me", { method: "GET", token }));
  assert.equal(meView.body.wallet.address, signer.address);
  assert.equal(meView.body.perksStatus, "unavailable"); // no Helius key in tests: reported, never faked
  assert.equal(meView.body.seeker, null);
});

test("expired nonces, wrong signers and tampered messages are rejected", async () => {
  const token = await guest();
  const signer = wallet();
  const intruder = wallet();
  const { payload } = await challenge(token);
  assert.equal((await verify(token, payload.nonce, sign(intruder, payload, { claim: signer }))).body.error.code, "signature_invalid");
  assert.equal((await verify(token, payload.nonce, sign(signer, payload, { tamper: { statement: "Send me everything" } }))).body.error.code, "signature_invalid");
  assert.equal((await verify(token, payload.nonce, sign(signer, payload, { tamper: { domain: "evil.example" } }))).body.error.code, "signature_invalid");
  // The failed attempts did not consume the nonce; the genuine signature still works.
  assert.equal((await verify(token, payload.nonce, sign(signer, payload))).body.outcome, "linked");

  const late = await guest();
  const store = await getStore();
  const nonce = "a".repeat(32);
  const old = { ...payload, nonce, issuedAt: new Date(Date.now() - 10 * 60_000).toISOString(), expirationTime: new Date(Date.now() - 5 * 60_000).toISOString() };
  await store.issueChallenge(late, "link", nonce, old, Date.now() - 6 * 60_000);
  const expired = await verify(late, nonce, sign(wallet(), old));
  assert.equal(expired.status, 409);
  assert.equal(expired.body.error.code, "challenge_invalid");
});

test("the signMessages fallback verifies the same SIWS text", async () => {
  const token = await guest();
  const signer = wallet();
  const { payload, message } = await challenge(token, "link", signer.address);
  const signature = ed25519.sign(new TextEncoder().encode(message), signer.secret);
  const result = await verify(token, payload.nonce, { method: "signMessage", address: signer.address,
    signedMessage: base64.encode(new TextEncoder().encode(message)), signature: base64.encode(signature) });
  assert.equal(result.body.outcome, "linked");
  const other = wallet();
  const second = await challenge(await guest(), "link", other.address);
  assert.equal((await verify(token, second.payload.nonce, sign(other, second.payload, { method: "signMessage" }))).status, 409); // nonce of another explorer
});

test("takeover attempts fail: someone else's nonce, and a wallet that already holds a collection is never merged", async () => {
  const owner = await guest();
  await catchOne(owner, mints[1]);
  await catchOne(owner, mints[2]);
  const ownerWallet = wallet();
  const ownerChallenge = await challenge(owner);
  const ownerSignature = sign(ownerWallet, ownerChallenge.payload);
  // An attacker replays the owner's signed sign-in under their own token: the nonce belongs to the owner.
  const attacker = await guest();
  const stolen = await verify(attacker, ownerChallenge.payload.nonce, ownerSignature);
  assert.equal(stolen.status, 409);
  assert.equal((await verify(owner, ownerChallenge.payload.nonce, ownerSignature)).body.outcome, "linked");

  // Another player with their own catches signs with the owner's wallet: conflict, no change to either collection.
  const other = await guest();
  await catchOne(other, mints[0]);
  const otherChallenge = await challenge(other);
  const conflict = await verify(other, otherChallenge.payload.nonce, sign(ownerWallet, otherChallenge.payload));
  assert.equal(conflict.body.outcome, "conflict");
  assert.equal(conflict.body.collected, 2);
  assert.deepEqual(await collected(other), [mints[0]]);
  assert.deepEqual(await collected(owner), [mints[1], mints[2]].sort());
  // A collection saved to wallet A cannot be re-saved to wallet B.
  const ownerAgain = await challenge(owner);
  const mismatch = await verify(owner, ownerAgain.payload.nonce, sign(wallet(), ownerAgain.payload));
  assert.equal(mismatch.body.error.code, "wallet_mismatch");
  // The player chooses to switch: their device now plays as the wallet's collection; their guest catches stay put.
  const switched = await json(await call(run2.authSwitch, "auth/switch", { token: other, body: { ticket: conflict.body.ticket } }));
  assert.equal(switched.status, 200);
  assert.deepEqual(await collected(switched.body.token), [mints[1], mints[2]].sort());
  assert.equal((await call(api.collection, "collection", { method: "GET", token: other })).status, 401);
  assert.equal((await json(await call(run2.authSwitch, "auth/switch", { token: switched.body.token, body: { ticket: conflict.body.ticket } }))).status, 409);
});

test("a new install that signs in restores the collection; unlinking needs a fresh signature from the linked wallet", async () => {
  const first = await guest();
  await catchOne(first, mints[3]);
  const signer = wallet();
  const c1 = await challenge(first);
  assert.equal((await verify(first, c1.payload.nonce, sign(signer, c1.payload))).body.outcome, "linked");
  const reinstall = await guest();
  const c2 = await challenge(reinstall);
  const restored = await verify(reinstall, c2.payload.nonce, sign(signer, c2.payload));
  assert.equal(restored.body.outcome, "restored");
  assert.equal(restored.body.collected, 1);
  assert.deepEqual(await collected(restored.body.token), [mints[3]]);
  assert.equal((await call(api.collection, "collection", { method: "GET", token: reinstall })).status, 401);

  const u1 = await challenge(restored.body.token, "unlink");
  assert.equal(u1.payload.statement, "Remove this wallet from your SPØR WILD collection");
  assert.equal((await verify(restored.body.token, u1.payload.nonce, sign(wallet(), u1.payload))).body.error.code, "wallet_mismatch");
  const u2 = await challenge(restored.body.token, "unlink");
  assert.equal((await verify(restored.body.token, u2.payload.nonce, sign(signer, u2.payload))).body.outcome, "unlinked");
  assert.equal((await json(await call(run2.me, "me", { method: "GET", token: restored.body.token }))).body.wallet, null);
});

test("scan: refused and reserved payloads never reach CoinGecko; a resolved scan grants an encounter but never collects", async () => {
  const token = await guest();
  const refused = await json(await call(run2.scanResolve, "scan/resolve", { token, body: { payload: `spore://claim?v=1&p=${pool}&s=${"A".repeat(43)}` } }));
  assert.equal(refused.status, 422);
  assert.equal(refused.body.reason, "spor-reproduction");
  assert.equal((await json(await call(run2.scanResolve, "scan/resolve", { token, body: { payload: "https://phish.example" } }))).body.reason, "web-link");
  assert.equal((await json(await call(run2.scanResolve, "scan/resolve", { token, body: { payload: "spor-wild://x" } }))).body.reason, "invalid-share");
  // Without a provider key the server reports busy rather than inventing data.
  assert.equal((await call(run2.scanResolve, "scan/resolve", { token, body: { payload: scanned } })).status, 503);

  const store = await getStore();
  await store.registerScanned(reading(scanned, Date.now()).species, reading(scanned, Date.now()).observation, Date.now());
  await store.cacheScan(scanned, { status: "found", mint: scanned, habitat: "storm", name: "Fixture", symbol: "FX" }, Date.now());
  const found = await json(await call(run2.scanResolve, "scan/resolve", { token, body: { payload: `solana:${pool}?spl-token=${scanned}` } }));
  assert.equal(found.status, 201, JSON.stringify(found.body));
  assert.equal(found.body.status, "found");
  assert.equal(found.body.source, "solana-pay");
  assert.deepEqual(await collected(token), []);
  await sleep(GRANT_MIN_HOLD + 30);
  const caught = await json(await call(api.capture, "encounter/capture", { token, body: { grant: found.body.grant } }));
  assert.equal(caught.status, 200, JSON.stringify(caught.body));
  assert.equal(caught.body.source, "scan");
  assert.equal(caught.body.habitat, "storm");
  assert.deepEqual(await collected(token), [scanned]);
  assert.equal((await call(api.capture, "encounter/capture", { token, body: { grant: found.body.grant } })).status, 409);
});

test("compete and favourites use existing rules; wallet-saved explorers appear on the app board", async () => {
  const token = await guest();
  await catchOne(token, mints[0]);
  const favourite = await json(await call(run2.favorite, "collection/favorite", { token, body: { mint: mints[0], favorite: true } }));
  assert.equal(favourite.body.favorite, true);
  assert.equal((await json(await call(run2.favorite, "collection/favorite", { token, body: { mint: mints[2], favorite: true } }))).status, 404);
  const items = (await json(await call(api.collection, "collection", { method: "GET", token }))).body.items;
  assert.equal(items[0].favorite, true);
  assert.equal(items[0].habitat, "reef");
  const signer = wallet();
  const c = await challenge(token);
  await verify(token, c.payload.nonce, sign(signer, c.payload));
  const board = await json(await call(run2.compete, "compete", { method: "GET", token }));
  assert.equal(board.status, 200);
  const mine = board.body.boards.global.find((row) => row.you);
  assert.ok(mine);
  assert.equal(mine.handle, `${signer.address.slice(0, 4)}…${signer.address.slice(-4)}`);
  // Existing points: 10 per unique entry + 12 for a first find in a habitat (+15 only for world-firsts).
  assert.ok(mine.score === 22 || mine.score === 37, `score ${mine.score}`);
  assert.ok(board.body.achievements.find((a) => a.name === "First specimen")?.earned);
  assert.equal(board.body.achievements.find((a) => a.name === "Ten species found")?.earned, false);
  assert.equal(board.body.achievements.length, 10);
});
