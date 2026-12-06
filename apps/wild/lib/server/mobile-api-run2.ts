import { isCanonicalSolanaAddress } from "@spore/shared/habitat";
import { parseScan } from "@spore/shared/wild/scan";
import { HABITAT_IDS } from "../ecosystem.ts";
import { WEEK } from "../living.ts";
import { ACHIEVEMENTS } from "../play.ts";
import { findCompanion, CompanionUnavailableError, type Companion } from "./companion.ts";
import { log } from "./log.ts";
import {
  ATTRIBUTION, authenticated, failure, habitatInfo, limited, networkOf, problem, readJson, reply, speciesView, unauthorized, within,
} from "./mobile.ts";
import { resolveScannedMint } from "./provider.ts";
import { verifySeekerGenesisToken, SgtVerificationUnavailableError } from "./sgt.ts";
import { createPayload, messageFor, newNonce, parseSignatureBody, verifyWalletSignature, type SignInPayload } from "./siws.ts";
import { CHALLENGE_LIFETIME, PERK_TTL, StoreError, type WildStore } from "./store.ts";

/**
 * Run 2 native endpoints: Scan to Discover, Save your collection (SIWS), Seeker perks, Compete, favourites.
 * Same conventions as mobile-api.ts: bearer tokens, DB-counted limits, plain-words errors.
 */

// ---- Scan -----------------------------------------------------------------------------------------------------------

/** POST scan/resolve { payload } — re-parses the raw QR text server-side and returns a grant or a plain reason. */
export async function scanResolve(request: Request) {
  const now = Date.now();
  try {
    const { store, token, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    const body = await readJson(request);
    if (!body || typeof body.payload !== "string") return problem("invalid_request", "Send { payload } with the scanned text.", 400);
    const parsed = parseScan(body.payload);
    if (parsed.kind === "refused") return reply({ status: "refused", reason: parsed.reason, message: parsed.message }, 422);
    if (parsed.kind === "share") return reply({ status: "coming-soon", message: "Shared creatures arrive soon. Scan a token QR instead." });
    if (!await within(store, [[`mobile:scan:${actor.id}`, 20, 10 * 60_000], [`mobile:scan:network:${networkOf(request)}`, 60, 10 * 60_000]], now)) {
      return limited();
    }
    const resolution = await resolveScannedMint(parsed.mint);
    if (resolution.status === "busy") return problem("busy", "The wild is busy right now. Try that scan again in a minute.", 503);
    if (resolution.status === "unsupported") return reply({ status: "unsupported", mint: resolution.mint, message: resolution.message });
    const grant = await store.issueScanGrant(token, resolution.habitat, resolution.mint, Date.now());
    const detail = await store.species(resolution.mint);
    return reply({ status: "found", source: parsed.source, ...grant, habitatInfo: habitatInfo(resolution.habitat),
      species: detail ? speciesView(detail, resolution.habitat) : null, attribution: ATTRIBUTION }, 201);
  } catch (error) { return failure(error); }
}

// ---- Save your collection -------------------------------------------------------------------------------------------

/** POST auth/challenge { purpose: "link" | "unlink", address? } — a fresh SIWS payload, stored server-side. */
export async function authChallenge(request: Request) {
  const now = Date.now();
  try {
    const { store, token, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    if (!await within(store, [[`mobile:auth:${actor.id}`, 20, 10 * 60_000], [`mobile:auth:network:${networkOf(request)}`, 60, 10 * 60_000]], now)) {
      return limited();
    }
    const body = await readJson(request);
    const purpose = body?.purpose === "unlink" ? "unlink" : "link";
    const address = typeof body?.address === "string" && isCanonicalSolanaAddress(body.address) ? body.address : undefined;
    const nonce = newNonce();
    const payload = createPayload(purpose, nonce, now, CHALLENGE_LIFETIME, address);
    await store.issueChallenge(token, purpose, nonce, payload, now);
    return reply({ purpose, payload, message: address ? messageFor(payload, address) : null }, 201);
  } catch (error) { return failure(error); }
}

async function perksFor(store: WildStore, wallet: string, now: number, refresh: boolean) {
  const cached = await store.perks(wallet);
  let seeker = cached?.sgt_checked_at && now - cached.sgt_checked_at < PERK_TTL ? { sgtMint: cached.sgt_mint } : null;
  let companion = cached?.companion_checked_at && now - cached.companion_checked_at < PERK_TTL
    ? { value: cached.companion ? JSON.parse(cached.companion) as Companion : null } : null;
  let status: "ok" | "unavailable" = "ok";
  if (refresh && !seeker) {
    try {
      const sgt = await verifySeekerGenesisToken(wallet);
      seeker = { sgtMint: sgt?.mintAddress ?? null };
      await store.savePerks(wallet, { sgtMint: seeker.sgtMint }, now);
    } catch (error) {
      status = "unavailable";
      log("warn", "mobile.sgt_unavailable", { reason: error instanceof SgtVerificationUnavailableError ? "helius" : "error" });
    }
  }
  if (refresh && !companion) {
    try {
      companion = { value: await findCompanion(wallet) };
      await store.savePerks(wallet, { companion: companion.value }, now);
    } catch (error) {
      status = "unavailable";
      log("warn", "mobile.companion_unavailable", { reason: error instanceof CompanionUnavailableError ? "lookup" : "error" });
    }
  }
  return {
    status,
    seeker: seeker ? { verified: Boolean(seeker.sgtMint), sgtMint: seeker.sgtMint } : null,
    companion: companion?.value ?? null,
  };
}

/**
 * POST auth/verify { nonce, method, address, signedMessage, signature } — verifies the signature against the stored
 * payload and applies the linking rules (linked / restored / conflict / unlinked). See store.applySignature.
 */
export async function authVerify(request: Request) {
  const now = Date.now();
  try {
    const { store, token, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    if (!await within(store, [[`mobile:auth:${actor.id}`, 20, 10 * 60_000], [`mobile:auth:network:${networkOf(request)}`, 60, 10 * 60_000]], now)) {
      return limited();
    }
    const body = await readJson(request);
    const signature = parseSignatureBody(body);
    if (!signature || typeof body?.nonce !== "string") return problem("invalid_request", "Send the wallet's signature for this sign-in.", 400);
    const stored = await store.challenge(token, body.nonce, now);
    const wallet = verifyWalletSignature(stored.payload as SignInPayload, signature);
    if (!wallet) return problem("signature_invalid", "That signature doesn't match this sign-in. Try again from the start.", 401);
    const outcome = await store.applySignature(token, body.nonce, wallet, now);
    if (outcome.outcome === "linked" || outcome.outcome === "restored") void perksFor(store, wallet, now, true).catch(() => undefined);
    return reply(outcome);
  } catch (error) {
    if (error instanceof StoreError && error.code === "challenge") {
      return problem("challenge_invalid", "This sign-in request expired or was already used. Start again.", 409);
    }
    if (error instanceof StoreError && error.code === "wallet") {
      return problem("wallet_mismatch", "This collection is saved to a different wallet. Use that wallet, or unlink it first.", 409);
    }
    return failure(error);
  }
}

/** POST auth/switch { ticket } — after a conflict, the player chose to play as the wallet's saved collection. */
export async function authSwitch(request: Request) {
  const now = Date.now();
  try {
    const { store, token, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    const body = await readJson(request);
    return reply(await store.redeemSwitch(token, body?.ticket, now));
  } catch (error) {
    if (error instanceof StoreError && error.code === "challenge") return problem("ticket_invalid", "That switch expired. Sign in again.", 409);
    return failure(error);
  }
}

/** GET me — explorer, saved wallet, Verified Seeker badge, SPØR companion (cached 24 h). */
export async function me(request: Request) {
  const now = Date.now();
  try {
    const { store, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    if (!await within(store, [[`mobile:me:${actor.id}`, 30, 60_000]], now)) return limited();
    const wallet = await store.walletOf(actor.id);
    const perks = wallet ? await perksFor(store, wallet.wallet, now, true) : null;
    const progress = await store.progress(actor.id, now);
    return reply({
      explorer: { handle: actor.handle, collected: progress.total, firsts: progress.firsts },
      wallet: wallet ? { address: wallet.wallet, linkedAt: new Date(wallet.linked_at).toISOString() } : null,
      seeker: perks?.seeker ?? null, companion: perks?.companion ?? null, perksStatus: perks?.status ?? null,
    });
  } catch (error) { return failure(error); }
}

// ---- Compete --------------------------------------------------------------------------------------------------------

/** GET compete — daily goal, weekly route, standings (global + this week) and achievements, all from existing rules. */
export async function compete(request: Request) {
  const now = Date.now();
  try {
    const { store, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    if (!await within(store, [[`mobile:read:${actor.id}`, 120, 60_000]], now)) return limited();
    const progress = await store.progress(actor.id, now);
    const daily = await store.daily(now);
    const weekly = await store.weekly(now);
    const mints = [...(daily?.signals.map(({ mint }) => mint) ?? []), ...(weekly?.targets.map(({ signal }) => signal.mint) ?? [])];
    const details = await store.speciesMany([...new Set(mints)]);
    const name = (mint: string) => { const d = details.get(mint)?.species; return d ? { name: d.name, symbol: d.symbol } : null; };
    const [global, week] = await Promise.all([store.mobileBoard(now, "global", actor.id), store.mobileBoard(now, "weekly", actor.id)]);
    const board = (rows: typeof global) => rows.map((row) => ({ ...row, you: Boolean(row.you) }));
    return reply({
      progress,
      daily: { habitat: habitatInfo(progress.daily.habitat), goal: progress.daily.goal, seen: progress.daily.seen,
        targets: (daily?.signals ?? []).map(({ mint }) => ({ mint, ...name(mint), caught: progress.daily.seen.includes(mint) })) },
      weekly: { week: progress.weekly.week, endsAt: new Date(Date.parse(progress.weekly.week + "T00:00:00Z") + WEEK).toISOString(),
        goal: progress.weekly.goal, completed: progress.weekly.completed,
        targets: (weekly?.targets ?? []).map(({ habitat, signal }) => ({ habitat: habitatInfo(habitat), mint: signal.mint, ...name(signal.mint),
          caught: progress.weekly.seen.includes(signal.mint) })) },
      boards: { global: board(global), weekly: board(week) },
      achievements: ACHIEVEMENTS.map(({ name, detail, earned }) => ({ name, detail, earned: earned(progress) })),
      catalogue: HABITAT_IDS.map((habitat) => ({ habitat: habitatInfo(habitat), caught: progress.habitats[habitat] })),
      saved: Boolean(await store.walletOf(actor.id)),
      attribution: ATTRIBUTION,
    });
  } catch (error) { return failure(error); }
}

// ---- Favourites -----------------------------------------------------------------------------------------------------

/** POST collection/favorite { mint, favorite } */
export async function favorite(request: Request) {
  const now = Date.now();
  try {
    const { store, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    const body = await readJson(request);
    if (!body || !isCanonicalSolanaAddress(body.mint) || typeof body.favorite !== "boolean") {
      return problem("invalid_request", "Send { mint, favorite }.", 400);
    }
    if (!await within(store, [[`mobile:favorite:${actor.id}`, 60, 60_000]], now)) return limited();
    return reply({ mint: body.mint, favorite: await store.setFavorite(actor.id, body.mint, body.favorite, now) });
  } catch (error) { return failure(error); }
}
