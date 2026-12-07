import { isCanonicalSolanaAddress } from "@spore/shared/habitat";
import { PublicKey } from "@solana/web3.js";
import { base58 } from "@scure/base";
import { log } from "./log.ts";
import { ATTRIBUTION, authenticated, failure, habitatInfo, limited, networkOf, problem, readJson, reply, speciesView, unauthorized, within } from "./mobile.ts";
import { issueCreatureShare, verifyCreatureShare } from "./security.ts";
import {
  buildSeal, devnet, explorerUrl, feePayer, SEAL_CLUSTER, SEAL_MIN_LAMPORTS, SEAL_WINDOW, sealMemo, verifySigned, type SealNetwork,
} from "./seal.ts";
import type { SealRow, WildStore } from "./store.ts";

/**
 * Run 3 native endpoints: the devnet world-first seal. Same conventions as mobile-api.ts.
 * Flow: POST seal/prepare { mint } -> unsigned transaction; the player signs it with MWA signTransactions;
 * POST seal/submit { mint, transaction } -> the server verifies, co-signs as fee payer, submits and confirms.
 * One seal per world first, idempotent: once submitted or sealed, every call returns the same signature.
 */

let network: SealNetwork | null = null;
/** Tests swap the devnet connection for a fake. */
export function useSealNetwork(fake: SealNetwork | null) { network = fake; }
const net = () => network ??= devnet();

export function sealView(row: SealRow | null) {
  if (!row || row.status === "prepared" || !row.signature) return null;
  return {
    status: row.status, cluster: SEAL_CLUSTER, signature: row.signature, memo: row.memo, explorerUrl: explorerUrl(row.signature),
    sealedAt: row.sealed_at ? new Date(row.sealed_at).toISOString() : null,
  };
}

/** A submitted seal that devnet has since confirmed is promoted on read, so a slow confirmation is never lost. */
async function settled(store: WildStore, row: SealRow | null, now: number) {
  if (row?.status !== "submitted" || !row.signature) return row;
  try {
    if (await net().confirmed(row.signature, 0)) {
      await store.confirmSeal(row.mint, now);
      return await store.sealOf(row.mint);
    }
  } catch { /* devnet unreachable: report it as submitted */ }
  return row;
}

async function owned(store: WildStore, actorId: string, mint: unknown) {
  if (typeof mint !== "string" || !isCanonicalSolanaAddress(mint)) return { error: problem("invalid_request", "Send { mint } of your world first.", 400) };
  const first = await store.firstRecord(mint);
  if (!first || first.explorer_id !== actorId) {
    return { error: problem("not_first", "Only the explorer who found this species first can seal it.", 403) };
  }
  return { mint, first };
}

/** GET seal?mint= — the seal of a world first, if it has one (public: the memo is public on devnet anyway). */
export async function sealStatus(request: Request) {
  const now = Date.now();
  try {
    const mint = new URL(request.url).searchParams.get("mint");
    if (!mint || !isCanonicalSolanaAddress(mint)) return problem("invalid_mint", "That is not a Solana mint address.", 400);
    const { store, actor } = await authenticated(request, now);
    if (!await within(store, [[`mobile:seal:read:${actor?.id ?? networkOf(request)}`, 60, 60_000]], now)) return limited();
    const first = await store.firstRecord(mint);
    const row = await settled(store, await store.sealOf(mint), now);
    return reply({ seal: sealView(row), sealable: Boolean(actor && first?.explorer_id === actor.id && !sealView(row)) });
  } catch (error) { return failure(error); }
}

/** POST seal/prepare { mint } — the unsigned devnet Memo transaction for the player's saved wallet to sign. */
export async function sealPrepare(request: Request) {
  const now = Date.now();
  try {
    const { store, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    if (!await within(store, [[`mobile:seal:${actor.id}`, 12, 10 * 60_000], [`mobile:seal:network:${networkOf(request)}`, 60, 10 * 60_000]], now)) {
      return limited();
    }
    const body = await readJson(request);
    const check = await owned(store, actor.id, body?.mint);
    if ("error" in check) return check.error;
    const existing = await settled(store, await store.sealOf(check.mint), now);
    if (sealView(existing)) return reply({ status: existing!.status, seal: sealView(existing) });
    const wallet = await store.walletOf(actor.id);
    if (!wallet) return problem("wallet_required", "Save your collection to a wallet first. The seal is signed by that wallet.", 409);
    const payer = feePayer();
    if (!payer) return problem("seal_unavailable", "Sealing on Solana is resting right now. Your world first is safe; try later.", 503);
    const rpc = net();
    if (await rpc.balance(payer.publicKey) < SEAL_MIN_LAMPORTS) {
      log("error", "seal.fee_payer_low", { cluster: SEAL_CLUSTER });
      return problem("seal_unavailable", "Sealing on Solana is resting right now. Your world first is safe; try later.", 503);
    }
    const memo = sealMemo(check.mint, actor.id, check.first.discovered_at);
    const { blockhash } = await rpc.blockhash();
    const built = buildSeal(payer.publicKey, new PublicKey(wallet.wallet), memo, blockhash);
    const row = await store.prepareSeal({
      mint: check.mint, explorer_id: actor.id, wallet: wallet.wallet, memo, message: built.message, prepared_at: now, expires_at: now + SEAL_WINDOW,
    });
    if (row.status !== "prepared") return reply({ status: row.status, seal: sealView(row) });
    return reply({
      status: "prepared", cluster: SEAL_CLUSTER, wallet: wallet.wallet, memo, transaction: built.transaction,
      expiresAt: new Date(row.expires_at).toISOString(),
    }, 201);
  } catch (error) { return failure(error); }
}

/** POST seal/submit { mint, transaction } — verifies the player's signature over the stored message, co-signs, submits. */
export async function sealSubmit(request: Request) {
  const now = Date.now();
  try {
    const { store, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    if (!await within(store, [[`mobile:seal:${actor.id}`, 12, 10 * 60_000], [`mobile:seal:network:${networkOf(request)}`, 60, 10 * 60_000]], now)) {
      return limited();
    }
    const body = await readJson(request);
    const check = await owned(store, actor.id, body?.mint);
    if ("error" in check) return check.error;
    const row = await settled(store, await store.sealOf(check.mint), now);
    if (sealView(row)) return reply({ status: row!.status, seal: sealView(row) });
    if (!row || row.expires_at <= now) return problem("seal_expired", "That took a little too long. Seal it again.", 409);
    if (typeof body?.transaction !== "string") return problem("invalid_request", "Send { mint, transaction } signed by your wallet.", 400);
    const signed = verifySigned(body.transaction, row);
    if ("refused" in signed) {
      log("warn", "seal.refused", { reason: signed.refused });
      return problem("seal_invalid", "The wallet signed something else. Seal it again.", 422);
    }
    if (signed.blockhashChanged && !await net().blockhashValid(signed.transaction.recentBlockhash!).catch(() => false)) {
      log("warn", "seal.refused", { reason: "wallet blockhash not valid on devnet" });
      return problem("seal_expired", "That took a little too long. Seal it again.", 409);
    }
    const payer = feePayer();
    if (!payer) return problem("seal_unavailable", "Sealing on Solana is resting right now. Your world first is safe; try later.", 503);
    signed.transaction.partialSign(payer);
    const signature = signed.transaction.signatures[0]?.signature;
    if (!signature || !signed.transaction.verifySignatures(true)) return problem("seal_invalid", "The wallet signed something else. Seal it again.", 422);
    const id = base58.encode(signature);
    // The transaction id is the fee payer's signature; claiming the row first makes a double submit a no-op.
    if (!await store.claimSeal(check.mint, row.message, id, now)) {
      const latest = await store.sealOf(check.mint);
      return sealView(latest) ? reply({ status: latest!.status, seal: sealView(latest) })
        : problem("seal_expired", "That took a little too long. Seal it again.", 409);
    }
    const rpc = net();
    try {
      await rpc.send(signed.transaction.serialize());
    } catch (error) {
      await store.releaseSeal(check.mint);
      log("error", "seal.send_failed", { reason: error instanceof Error ? error.message.slice(0, 120) : "unknown" });
      return problem("seal_failed", "Solana didn't take the seal this time. Try again in a moment.", 502);
    }
    if (await rpc.confirmed(id, 20_000).catch(() => false)) await store.confirmSeal(check.mint, Date.now());
    const latest = await store.sealOf(check.mint);
    return reply({ status: latest!.status, seal: sealView(latest) });
  } catch (error) { return failure(error); }
}

// ---- Show to a friend -----------------------------------------------------------------------------------------------

/**
 * POST share/creature { mint } — a short-lived, server-signed `spor-wild:` code for a species you have caught. It names
 * the species and an expiry, nothing about you. A friend scanning it gets a normal encounter (grant + hold + capture);
 * nothing is added to anyone's album by the scan itself.
 */
export async function creatureShare(request: Request) {
  const now = Date.now();
  try {
    const { store, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    if (!await within(store, [[`mobile:share:${actor.id}`, 30, 10 * 60_000], [`mobile:share:network:${networkOf(request)}`, 120, 10 * 60_000]], now)) {
      return limited();
    }
    const body = await readJson(request);
    const mint = body?.mint;
    if (typeof mint !== "string" || !isCanonicalSolanaAddress(mint)) return problem("invalid_request", "Send { mint } of a creature you caught.", 400);
    if ((await store.collectedMints(actor.id, [mint])).length !== 1) return problem("not_collected", "Catch this creature first, then show it to a friend.", 403);
    const issued = issueCreatureShare(mint, now);
    return reply({ payload: issued.payload, expiresAt: new Date(issued.expires * 1000).toISOString() }, 201);
  } catch (error) { return failure(error); }
}

/** scan/resolve for a friend's creature code: verify the server's signature and expiry, then a normal scan encounter. */
export async function friendScan(store: WildStore, token: string | undefined, actorId: string, share: { mint: string; expires: number; signature: string }, now: number) {
  if (!await within(store, [[`mobile:friend-scan:${actorId}`, 10, 10 * 60_000]], now)) return limited();
  const check = verifyCreatureShare(share, now);
  if (check === "expired") return reply({ status: "refused", reason: "share-expired", message: "That creature code has expired. Ask your friend to show it again." }, 422);
  if (check === "invalid") return reply({ status: "refused", reason: "invalid-share", message: "That WILD creature code isn't valid. Ask your friend to show it again." }, 422);
  const first = await store.first(share.mint);
  const detail = await store.species(share.mint);
  if (!first || !detail) return reply({ status: "refused", reason: "invalid-share", message: "That creature isn't in the wild anymore." }, 422);
  const grant = await store.issueScanGrant(token, first.habitat, share.mint, now);
  return reply({ status: "found", source: "friend", ...grant, habitatInfo: habitatInfo(first.habitat),
    species: speciesView(detail, first.habitat), attribution: ATTRIBUTION }, 201);
}
