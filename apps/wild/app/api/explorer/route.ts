import { NextRequest, NextResponse } from "next/server";
import { isCanonicalSolanaAddress } from "@spore/shared/habitat";
import { isHabitat } from "../../../lib/ecosystem";
import { SANCTUARY_LIMIT } from "../../../lib/living";
import { refreshCollection } from "../../../lib/server/provider";
import { asRecord } from "../../../lib/species";
import { getStore, StoreError, SESSION_SECONDS } from "../../../lib/server/store";
import { AuthBusy, handleOf, hashPassword, reservedHandle, validPassword, verifyPassword } from "../../../lib/server/auth";

import { clientBucket, fieldBinding, metricsAllowed, mutationOrigin, publicMode,
  sessionCookie, setSession, verifySighting } from "../../../lib/server/security";
import { POLICY_VERSION } from "../../../lib/policy";
import { log } from "../../../lib/server/log";

export const dynamic = "force-dynamic";

const LIMIT = 48;
const MINUTE = 60_000;
const MAX_BODY = 4096;
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const message = (error: string, status: number) => json({ error }, status);

const limited = (error: string, delay = 60) => NextResponse.json({ error }, { status: 429,
  headers: { "Cache-Control": "no-store", "Retry-After": String(delay) } });

async function readBody(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let total = 0;
  let raw = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      total += chunk.value.byteLength;
      if (total > MAX_BODY) return;
      raw += decoder.decode(chunk.value, { stream: true });
    }
    return asRecord(JSON.parse(raw + decoder.decode()));
  } catch {
    return;
  } finally {
    await reader.cancel();
  }
}

export async function GET(request: NextRequest) {
  const store = await getStore();
  const now = Date.now();
  const actor = await store.actor(sessionCookie(request.cookies), now);
  const view = request.nextUrl.searchParams.get("view");
  if (view === "changes") {
    if (!actor) return json(await store.collectionWatch("", now));
    return json(await store.allow(`watch:${actor.id}`, 6, MINUTE, now) ? await refreshCollection(actor.id) : await store.collectionWatch(actor.id, now));
  }
  const raw = request.nextUrl.searchParams.get("page") ?? "1";
  const page = /^\d{1,5}$/.test(raw) ? Math.max(1, Number(raw)) : 1;
  const size = view === "sanctuary" ? 18 : LIMIT;
  const search = view === "sanctuary" ? (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80) : "";
  const collection = actor ? await store.collection(actor.id, size + 1, (page - 1) * size, search) : [];
  return json({
    explorer: actor ? { handle: actor.handle, invite: actor.handle ? actor.invite : null } : null,
    collection: collection.slice(0, size), more: collection.length > size, firstCatchRequired: publicMode(), progress: await store.progress(actor?.id, now),
    ...(view === "sanctuary" ? { sanctuary: actor ? await store.sanctuary(actor.id) : null } : {}),
  });
}

export async function POST(request: NextRequest) {
  const origin = mutationOrigin(request);
  if (!origin) return message("The field log accepts requests from this site.", 403);
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") return message("Expected JSON.", 415);
  const body = await readBody(request);
  if (!body) return message("Invalid field log request.", 400);
  const store = await getStore();
  const now = Date.now();
  const session = sessionCookie(request.cookies);
  const invite = typeof body.invite === "string" ? body.invite : undefined;
  const actor = await store.actor(session, now);
  const network = clientBucket(request);
  try {
    if ((body.action === "discover" || body.action === "capture") && isHabitat(body.habitat) && isCanonicalSolanaAddress(body.mint)) {
      if (publicMode() && !verifySighting(body.sighting, fieldBinding(request), body.habitat, body.mint, now)) {
        return message("That sighting has expired. Check the habitat again.", 409);
      }
      if (!await store.allow(`discovery:network:${network}`, 150, MINUTE, now) ||
          !await store.allow(actor ? `discover:${actor.id}` : "discover:anonymous", actor ? 40 : 350, MINUTE, now)) {
        return limited("The field is busy. Try again in a minute.");
      }
      if (body.action === "capture" && actor && !await store.allow(`capture:burst:${actor.id}`, 6, 10_000, now)) {
        return limited("Give the habitat a moment, then try again.", 10);
      }
      const result = body.action === "capture" ? await store.capture(session, body.habitat, body.mint, invite, now, metricsAllowed(request.headers))
        : await store.discover(session, body.habitat, body.mint, invite, now);
      const response = json(result.finding);
      return result.token ? setSession(response, result.token, origin, SESSION_SECONDS) : response;
    }
    if (body.action === "collect" && isCanonicalSolanaAddress(body.mint)) {
      if (!actor) return message("Scan this species again to start an expedition.", 401);
      if (!await store.allow(`collect:${actor.id}`, 40, MINUTE, now)) return limited("Try collecting again in a minute.");
      return json(await store.collect(session, body.mint, now));
    }
    if (body.action === "sanctuary") {
      if (!actor) return message("Capture a specimen to start your sanctuary.", 401);
      const mints = body.mints;
      if (!isHabitat(body.habitat) || typeof body.publish !== "boolean" || !Array.isArray(mints)
        || mints.length > SANCTUARY_LIMIT || !mints.every(isCanonicalSolanaAddress)) return message("Choose a habitat and up to six collected specimens.", 400);
      if (!await store.allow(`sanctuary:${actor.id}`, 30, MINUTE, now)) return limited("Try saving again in a minute.");
      return json(await store.saveSanctuary(session, body.habitat, mints, body.publish, now));
    }
    if (body.action === "shared") {
      if (actor && metricsAllowed(request.headers)) {
        const kind = body.kind;
        if ((kind === "species" || kind === "sanctuary" || kind === "spore") &&
            await store.allow(`sharing:${actor.id}`, 8, MINUTE, now)) await store.recordMetric(actor.id, `${kind}_shares`, now);
      }
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }
    if (body.action === "logout") {
      await store.logout(session);
      return setSession(json({ ok: true }), "", origin, 0);
    }
    if (body.action === "register" || body.action === "login") {
      const handle = handleOf(body.handle);
      if (!handle || !validPassword(body.password)) return message("Use a 3–24 character handle and a 12–128 character passphrase.", 400);
      const registering = body.action === "register";
      if (registering && (reservedHandle(handle) || body.policy !== POLICY_VERSION)) {
        return message(reservedHandle(handle) ? "Choose another explorer handle." : "Accept the player terms before creating an account.", 400);
      }
      if (registering && publicMode() && (!actor || !await store.hasCollection(actor.id))) {
        return message("Record your first specimen before naming your expedition.", 403);
      }
      if (!await store.allow(`auth:${body.action}:source:${network}`, registering ? 5 : 24, 10 * MINUTE, now)
        || !await store.allow(`auth:${body.action}:handle:${handle}`, 7, 10 * MINUTE, now)
        || !await store.allow(`auth:${body.action}:global`, registering ? 48 : 96, MINUTE, now)) {
        return limited("Too many attempts. Try again later.", 600);
      }
      if (registering) {
        const password = await hashPassword(body.password);
        return setSession(json({ ok: true }, 201), await store.register(session, handle, password, invite, Date.now(), POLICY_VERSION), origin, SESSION_SECONDS);
      }
      const credential = await store.credential(handle);
      if (!await verifyPassword(body.password, credential?.password) || !credential) return message("Handle or passphrase did not match.", 401);
      return setSession(json({ ok: true }), await store.login(credential.id, Date.now()), origin, SESSION_SECONDS);
    }
    return message("Unknown field log action.", 400);
  } catch (error) {
    if (error instanceof AuthBusy) return limited("The field log is busy. Try again shortly.", 5);
    if (!(error instanceof StoreError)) {
      log("error", "explorer.request_failed");
      return message("The field log is temporarily unavailable.", 503);
    }
    if (error.code === "unavailable") return message("That signal has moved. Refresh the habitat and try again.", 409);
    if (error.code === "sanctuary") return message("Only your own collected specimens can live here. A named expedition is required to publish.", 409);
    if (error.code === "handle") return message("That handle is already in use.", 409);
    if (error.code === "session") return message("Your expedition has changed. Reload the field log.", 409);
    return message("Discover this species before collecting it.", 409);
  }
}
