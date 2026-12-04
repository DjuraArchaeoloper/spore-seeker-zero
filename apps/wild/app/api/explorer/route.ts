import { NextRequest, NextResponse } from "next/server";
import { isCanonicalSolanaAddress } from "@spore/shared/habitat";
import { isHabitat } from "../../../lib/ecosystem";
import { SANCTUARY_LIMIT } from "../../../lib/living";
import { refreshCollection } from "../../../lib/server/provider";
import { asRecord } from "../../../lib/species";
import { EXPLORER_COOKIE, getStore, StoreError, SESSION_SECONDS } from "../../../lib/server/store";
import { handleOf, hashPassword, validPassword, verifyPassword } from "../../../lib/server/auth";

export const dynamic = "force-dynamic";

const LIMIT = 48;
const MINUTE = 60_000;
const MAX_BODY = 4096;
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const message = (error: string, status: number) => json({ error }, status);

function mutationOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin === process.env.WILD_PUBLIC_ORIGIN && origin) return origin;
  if (process.env.WILD_PUBLIC_ORIGIN || !origin) return null;
  try {
    const url = new URL(origin);
    if (url.host !== request.headers.get("host")
      || (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))) return null;
    return url.origin;
  } catch { return null; }
}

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

function cookie(response: NextResponse, token: string, origin: string, age = SESSION_SECONDS) {
  response.cookies.set(EXPLORER_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https:"), path: "/", maxAge: age });
  return response;
}

export async function GET(request: NextRequest) {
  const store = getStore();
  const now = Date.now();
  const actor = store.actor(request.cookies.get(EXPLORER_COOKIE)?.value, now);
  const view = request.nextUrl.searchParams.get("view");
  if (view === "changes") return json(actor ? await refreshCollection(actor.id) : store.collectionWatch("", now));
  const raw = request.nextUrl.searchParams.get("page") ?? "1";
  const page = /^\d{1,5}$/.test(raw) ? Math.max(1, Number(raw)) : 1;
  const size = view === "sanctuary" ? 18 : LIMIT;
  const search = view === "sanctuary" ? (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80) : "";
  const collection = actor ? store.collection(actor.id, size + 1, (page - 1) * size, search) : [];
  return json({
    explorer: actor ? { handle: actor.handle, invite: actor.handle ? actor.invite : null } : null,
    collection: collection.slice(0, size), more: collection.length > size, progress: store.progress(actor?.id, now),
    ...(view === "sanctuary" ? { sanctuary: actor ? store.sanctuary(actor.id) : null } : {}),
  });
}

export async function POST(request: NextRequest) {
  const origin = mutationOrigin(request);
  if (!origin) return message("The field log accepts requests from this site.", 403);
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") return message("Expected JSON.", 415);
  const body = await readBody(request);
  if (!body) return message("Invalid field log request.", 400);
  const store = getStore();
  const now = Date.now();
  const session = request.cookies.get(EXPLORER_COOKIE)?.value;
  const invite = typeof body.invite === "string" ? body.invite : undefined;
  const actor = store.actor(session, now);
  try {
    if ((body.action === "discover" || body.action === "capture") && isHabitat(body.habitat) && isCanonicalSolanaAddress(body.mint)) {
      if (!store.allow(actor ? `discover:${actor.id}` : "discover:anonymous", actor ? 40 : 100, MINUTE, now)) {
        return message("The field is busy. Try again in a minute.", 429);
      }
      if (body.action === "capture" && actor && !store.allow(`capture:burst:${actor.id}`, 6, 10_000, now)) {
        return message("Give the habitat a moment, then try again.", 429);
      }
      const result = body.action === "capture" ? store.capture(session, body.habitat, body.mint, invite, now)
        : store.discover(session, body.habitat, body.mint, invite, now);
      const response = json(result.finding);
      return result.token ? cookie(response, result.token, origin) : response;
    }
    if (body.action === "collect" && isCanonicalSolanaAddress(body.mint)) {
      if (!actor) return message("Scan this species again to start an expedition.", 401);
      if (!store.allow(`collect:${actor.id}`, 40, MINUTE, now)) return message("Try collecting again in a minute.", 429);
      return json(store.collect(session, body.mint, now));
    }
    if (body.action === "sanctuary") {
      if (!actor) return message("Capture a specimen to start your sanctuary.", 401);
      const mints = body.mints;
      if (!isHabitat(body.habitat) || typeof body.publish !== "boolean" || !Array.isArray(mints)
        || mints.length > SANCTUARY_LIMIT || !mints.every(isCanonicalSolanaAddress)) return message("Choose a habitat and up to six collected specimens.", 400);
      if (!store.allow(`sanctuary:${actor.id}`, 30, MINUTE, now)) return message("Try saving again in a minute.", 429);
      return json(store.saveSanctuary(session, body.habitat, mints, body.publish, now));
    }
    if (body.action === "logout") {
      store.logout(session);
      return cookie(json({ ok: true }), "", origin, 0);
    }
    if (body.action === "register" || body.action === "login") {
      const handle = handleOf(body.handle);
      if (!handle || !validPassword(body.password)) return message("Use a 3–24 character handle and a 12–128 character passphrase.", 400);
      if (!store.allow(`auth:${body.action}`, body.action === "register" ? 24 : 72, MINUTE, now)
        || !store.allow(`auth:${body.action}:${handle}`, 7, 10 * MINUTE, now)) {
        return message("Too many attempts. Try again later.", 429);
      }
      if (body.action === "register") {
        const password = await hashPassword(body.password);
        return cookie(json({ ok: true }, 201), store.register(session, handle, password, invite, Date.now()), origin);
      }
      const credential = store.credential(handle);
      if (!await verifyPassword(body.password, credential?.password) || !credential) return message("Handle or passphrase did not match.", 401);
      return cookie(json({ ok: true }), store.login(credential.id, Date.now()), origin);
    }
    return message("Unknown field log action.", 400);
  } catch (error) {
    if (!(error instanceof StoreError)) throw error;
    if (error.code === "unavailable") return message("That signal has moved. Refresh the habitat and try again.", 409);
    if (error.code === "sanctuary") return message("Only your own collected specimens can live here. A named expedition is required to publish.", 409);
    if (error.code === "handle") return message("That handle is already in use.", 409);
    if (error.code === "session") return message("Your expedition has changed. Reload the field log.", 409);
    return message("Discover this species before collecting it.", 409);
  }
}
