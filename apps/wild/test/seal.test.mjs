import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { ed25519 } from "@noble/curves/ed25519";
import { base58, base64 } from "@scure/base";
import { createSignInMessage } from "@solana/wallet-standard-util";
import { ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";

const home = mkdtempSync(join(tmpdir(), "wild-seal-"));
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

/** A devnet stand-in: records what was sent, confirms on demand. */
const devnet = {
  balanceLamports: 2_000_000_000, sent: [], confirm: true, failSend: false,
  async blockhash() { return { blockhash: base58.encode(crypto.getRandomValues(new Uint8Array(32))), lastValidBlockHeight: 1 }; },
  async balance() { return this.balanceLamports; },
  async send(raw) {
    if (this.failSend) throw new Error("blockhash not found");
    const tx = Transaction.from(raw);
    this.sent.push(tx);
    return base58.encode(tx.signatures[0].signature);
  },
  async confirmed() { return this.confirm; },
  blockhashOk: true,
  async blockhashValid() { return this.blockhashOk; },
};
run3.useSealNetwork(devnet);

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
/** What MWA signTransactions hands back: the same transaction with the wallet's signature filled in. */
function walletSigns(wire, signer) {
  const tx = Transaction.from(Buffer.from(wire, "base64"));
  tx.partialSign(signer.keypair);
  return tx.serialize({ requireAllSignatures: false }).toString("base64");
}
const prepare = async (token, mint) => json(await call(run3.sealPrepare, "seal/prepare", { token, body: { mint } }));
const submit = async (token, mint, transaction) => json(await call(run3.sealSubmit, "seal/submit", { token, body: { mint, transaction } }));

test.before(async () => {
  await (await getStore()).saveSurvey("reef", mints.map((mint) => reading(mint, Date.now())), Date.now());
});
test.after(async () => {
  (await getStore()).close();
  try { rmSync(home, { recursive: true, force: true }); } catch { /* libsql releases Windows file handles lazily */ }
});

test("the memo names the species, a hash of the explorer and a hash of the capture, never the explorer id", () => {
  const memo = seal.sealMemo(mints[0], "explorer-123", 1_765_000_000_000);
  assert.match(memo, /^SPOR-WILD:first:So11111111111111111111111111111111111111112:[0-9a-f]{16}:[0-9a-f]{16}$/);
  assert.ok(!memo.includes("explorer-123"));
  assert.notEqual(seal.sealMemo(mints[0], "explorer-123", 1), seal.sealMemo(mints[0], "explorer-124", 1));
});

test("sealing is devnet only", () => {
  assert.throws(() => seal.sealRpc({ WILD_SEAL_RPC: "https://api.mainnet-beta.solana.com" }));
  assert.equal(seal.sealRpc({}), "https://api.devnet.solana.com");
});

test("a world first is sealed once: prepare, wallet signs, server co-signs and submits; repeats return the same seal", async () => {
  const token = await guest();
  const player = wallet();
  const caught = await catchOne(token, mints[0]);
  assert.equal(caught.worldFirst, true);
  const before = await json(await call(run3.sealStatus, `seal?mint=${mints[0]}`, { method: "GET", token }));
  assert.deepEqual(before.body, { seal: null, sealable: true });

  // Without a saved wallet there is nothing to sign with.
  assert.equal((await prepare(token, mints[0])).body.error.code, "wallet_required");
  await link(token, player);

  const prepared = await prepare(token, mints[0]);
  assert.equal(prepared.status, 201, JSON.stringify(prepared.body));
  assert.equal(prepared.body.cluster, "devnet");
  assert.equal(prepared.body.wallet, player.address);
  const unsigned = Transaction.from(Buffer.from(prepared.body.transaction, "base64"));
  assert.equal(unsigned.feePayer.toBase58(), payer.publicKey.toBase58());
  assert.equal(unsigned.instructions.length, 1);
  assert.equal(unsigned.instructions[0].programId.toBase58(), seal.MEMO_PROGRAM.toBase58());
  assert.equal(Buffer.from(unsigned.instructions[0].data).toString("utf8"), prepared.body.memo);
  assert.ok(unsigned.instructions[0].keys.some((key) => key.isSigner && key.pubkey.toBase58() === player.address));

  const sealed = await submit(token, mints[0], walletSigns(prepared.body.transaction, player));
  assert.equal(sealed.status, 200, JSON.stringify(sealed.body));
  assert.equal(sealed.body.status, "sealed");
  assert.match(sealed.body.seal.explorerUrl, /^https:\/\/explorer\.solana\.com\/tx\/[1-9A-HJ-NP-Za-km-z]+\?cluster=devnet$/);
  assert.equal(devnet.sent.length, 1);
  assert.ok(devnet.sent[0].verifySignatures(true), "both signatures present and valid");

  // Idempotent: prepare and submit again return the same seal and nothing new is sent.
  const again = await prepare(token, mints[0]);
  assert.equal(again.body.seal.signature, sealed.body.seal.signature);
  const resubmit = await submit(token, mints[0], walletSigns(prepared.body.transaction, player));
  assert.equal(resubmit.body.seal.signature, sealed.body.seal.signature);
  assert.equal(devnet.sent.length, 1);
  const status = await json(await call(run3.sealStatus, `seal?mint=${mints[0]}`, { method: "GET" }));
  assert.equal(status.body.seal.signature, sealed.body.seal.signature);
  assert.equal(status.body.sealable, false);
});

test("only the first discoverer can seal, and only the exact message signed by the saved wallet is accepted", async () => {
  const first = await guest();
  const second = await guest();
  const player = wallet();
  const stranger = wallet();
  await catchOne(first, mints[1]);
  await catchOne(second, mints[1]);
  await link(first, player);
  await link(second, stranger);
  assert.equal((await prepare(second, mints[1])).body.error.code, "not_first");

  const prepared = await prepare(first, mints[1]);
  // Signed by another wallet, its signature put in the player's slot.
  const swapped = Transaction.from(Buffer.from(prepared.body.transaction, "base64"));
  swapped.signatures[1].signature = Buffer.from(ed25519.sign(swapped.serializeMessage(), stranger.secret));
  assert.equal((await submit(first, mints[1], swapped.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"))).body.error.code, "seal_invalid");
  // Not signed at all.
  assert.equal((await submit(first, mints[1], prepared.body.transaction)).body.error.code, "seal_invalid");
  // A different memo, correctly signed by the player.
  const forged = new Transaction({ feePayer: payer.publicKey, recentBlockhash: Transaction.from(Buffer.from(prepared.body.transaction, "base64")).recentBlockhash })
    .add(new TransactionInstruction({ programId: seal.MEMO_PROGRAM, keys: [{ pubkey: new PublicKey(player.address), isSigner: true, isWritable: false }],
      data: Buffer.from(`SPOR-WILD:first:${mints[2]}:0000000000000000:0000000000000000`) }));
  forged.partialSign(player.keypair);
  assert.equal((await submit(first, mints[1], forged.serialize({ requireAllSignatures: false }).toString("base64"))).body.error.code, "seal_invalid");
  // A corrupted signature.
  const bad = Transaction.from(Buffer.from(walletSigns(prepared.body.transaction, player), "base64"));
  bad.signatures[1].signature[0] ^= 1;
  assert.equal((await submit(first, mints[1], bad.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"))).body.error.code, "seal_invalid");
  assert.equal((await submit(first, mints[1], "not a transaction")).body.error.code, "seal_invalid");
  // The real one still goes through.
  assert.equal((await submit(first, mints[1], walletSigns(prepared.body.transaction, player))).body.status, "sealed");
});

test("a failed send can be retried; an unfunded fee payer reports unavailable instead of a raw error", async () => {
  const token = await guest();
  const player = wallet();
  await catchOne(token, mints[2]);
  await link(token, player);
  devnet.balanceLamports = 0;
  assert.equal((await prepare(token, mints[2])).body.error.code, "seal_unavailable");
  devnet.balanceLamports = 2_000_000_000;
  const prepared = await prepare(token, mints[2]);
  devnet.failSend = true;
  assert.equal((await submit(token, mints[2], walletSigns(prepared.body.transaction, player))).body.error.code, "seal_failed");
  devnet.failSend = false;
  assert.equal((await submit(token, mints[2], walletSigns(prepared.body.transaction, player))).body.status, "sealed");
});

test("a slow confirmation is reported as submitted and promoted to sealed on a later read", async () => {
  const token = await guest();
  const player = wallet();
  await catchOne(token, mints[3]);
  await link(token, player);
  const prepared = await prepare(token, mints[3]);
  devnet.confirm = false;
  const submitted = await submit(token, mints[3], walletSigns(prepared.body.transaction, player));
  assert.equal(submitted.body.status, "submitted");
  devnet.confirm = true;
  const later = await json(await call(run3.sealStatus, `seal?mint=${mints[3]}`, { method: "GET", token }));
  assert.equal(later.body.seal.status, "sealed");
});

/** What Solflare does: rebuilds the transaction with priority-fee instructions and its own fresh blockhash, then signs. */
function walletRebuilds(wire, signer, { price = 50_000, limit = 200_000, extra = [], blockhash } = {}) {
  const prepared = Transaction.from(Buffer.from(wire, "base64"));
  const tx = new Transaction({ feePayer: prepared.feePayer, recentBlockhash: blockhash ?? base58.encode(crypto.getRandomValues(new Uint8Array(32))) })
    .add(ComputeBudgetProgram.setComputeUnitLimit({ units: limit }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: price }))
    .add(...prepared.instructions, ...extra);
  tx.partialSign(signer.keypair);
  return tx.serialize({ requireAllSignatures: false }).toString("base64");
}

test("wallets that add a capped priority fee and a fresh valid blockhash can seal; anything more is refused", async () => {
  const token = await guest();
  const player = wallet();
  const extraMint = "9V4iZc2VcbbbLAwK8Do9YQXRK5ZJ3DEz4EEgaN4nDuns";
  await (await getStore()).saveSurvey("reef", [...mints, extraMint].map((mint) => reading(mint, Date.now())), Date.now());
  await catchOne(token, extraMint);
  await link(token, player);
  const prepared = await prepare(token, extraMint);
  // An extra instruction (a SOL transfer from the player) is refused.
  const transfer = SystemProgram.transfer({ fromPubkey: new PublicKey(player.address), toPubkey: payer.publicKey, lamports: 1 });
  assert.equal((await submit(token, extraMint, walletRebuilds(prepared.body.transaction, player, { extra: [transfer] }))).body.error.code, "seal_invalid");
  // A priority fee above the cap is refused.
  assert.equal((await submit(token, extraMint, walletRebuilds(prepared.body.transaction, player, { price: 5_000_000 }))).body.error.code, "seal_invalid");
  // A blockhash devnet no longer accepts is refused as expired.
  devnet.blockhashOk = false;
  assert.equal((await submit(token, extraMint, walletRebuilds(prepared.body.transaction, player))).body.error.code, "seal_expired");
  devnet.blockhashOk = true;
  // The Solflare shape goes through, and the submitted transaction carries both signatures.
  const sent = devnet.sent.length;
  const sealed = await submit(token, extraMint, walletRebuilds(prepared.body.transaction, player));
  assert.equal(sealed.status, 200, JSON.stringify(sealed.body));
  assert.equal(sealed.body.status, "sealed");
  assert.equal(devnet.sent.length, sent + 1);
  const tx = devnet.sent.at(-1);
  assert.ok(tx.verifySignatures(true));
  assert.equal(tx.instructions.filter((i) => i.programId.equals(seal.MEMO_PROGRAM)).length, 1);
});
