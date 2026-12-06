import { HABITATS, rarity, type CatalogueSpecies, type Habitat, type Signal } from "../ecosystem.ts";
import { observationNote } from "../play.ts";
import { asRecord, genomeForMint } from "../species.ts";
import { log } from "./log.ts";
import { clientAddress, networkBucket } from "./security.ts";
import { getStore, StoreError, type WildStore } from "./store.ts";

/**
 * Native client API helpers. Bearer tokens travel only in the Authorization header: they are never cookies, so the
 * browser's ambient-credential (CSRF) protections on the web routes are neither needed here nor loosened by this API.
 * No CORS headers are sent, so a web page cannot read these responses.
 */
export const ATTRIBUTION = { text: "Data provided by CoinGecko", url: "https://www.coingecko.com/en/api" } as const;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const MAX_BODY = 2048;

export const reply = (data: unknown, status = 200) => Response.json(data, { status, headers });
export function problem(code: string, message: string, status: number, retryAfter?: number) {
  return Response.json({ error: { code, message } }, {
    status, headers: retryAfter ? { ...headers, "Retry-After": String(retryAfter) } : headers,
  });
}

export function bearer(request: Request) {
  const value = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9_-]{32})$/.exec(value);
  return match?.[1];
}

/** Network bucket for rate limits, from trusted infrastructure headers only (see clientAddress). */
export const networkOf = (request: Request) => {
  const address = clientAddress(request.headers);
  return address ? networkBucket(address) : "local";
};

export async function readJson(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") return null;
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY) return null;
  const raw = await request.text().catch(() => "");
  if (raw.length > MAX_BODY) return null;
  try { return asRecord(JSON.parse(raw)) ?? null; } catch { return null; }
}

type Limit = [bucket: string, count: number, windowMs: number];
/** Every listed allowance must pass; all are counted in the database so every instance shares them. */
export async function within(store: WildStore, limits: Limit[], now: number) {
  for (const [bucket, count, window] of limits) if (!await store.allow(bucket, count, window, now)) return false;
  return true;
}

export const limited = () => problem("rate_limited", "Too many requests. Try again shortly.", 429, 30);

export async function authenticated(request: Request, now: number) {
  const store = await getStore();
  const token = bearer(request);
  const actor = await store.mobileActor(token, now);
  return { store, token, actor };
}

export const unauthorized = () => problem("unauthorized", "Start a session with POST /api/mobile/v1/session/guest.", 401);

export function failure(error: unknown) {
  if (error instanceof StoreError) {
    switch (error.code) {
      case "session": return unauthorized();
      case "unavailable": return problem("unavailable", "That creature has moved on. Refresh the world and try again.", 409);
      case "grant": return problem("grant_invalid", "This encounter is over. Start a new one.", 409);
      case "early": return problem("hold_incomplete", "Keep holding until the catch ring closes.", 409);
      default: return problem("undiscovered", "Unknown species.", 404);
    }
  }
  log("error", "mobile.request_failed", { reason: error instanceof Error ? error.name : "unknown" });
  return problem("unavailable", "WILD is temporarily unavailable.", 503);
}

/** The public face of a species: canonical identity from the mint, display data from CoinGecko observations. */
export function speciesView(detail: CatalogueSpecies, habitat?: Habitat) {
  const { species, observation } = detail;
  return {
    mint: species.mint,
    genome: genomeForMint(species.mint),
    name: species.name,
    symbol: species.symbol,
    pool: species.pool,
    rarity: rarity(species.swaps24h),
    observation: observation ? {
      observedAt: observation.observedAt,
      swaps24h: observation.transactions24h,
      liquidityUsd: observation.reserveUsd,
      volume24hUsd: observation.volume24hUsd,
      priceMovement24hPct: observation.priceMovement24hPct,
      poolAgeDays: observation.poolAgeDays,
    } : null,
    fact: habitat && observation ? (() => {
      const text = observationNote(habitat, observation);
      return text ? { text, observedAt: observation.observedAt, source: "CoinGecko" } : null;
    })() : null,
  };
}

export function sightingView(signal: Signal, habitat: Habitat, detail: CatalogueSpecies | undefined,
  flags: { collected: boolean; daily: boolean; weekly: boolean; catchable: boolean }) {
  return {
    mint: signal.mint, habitat,
    rarity: rarity(signal.swaps),
    signal: { ageDays: signal.ageDays, priceMovement24hPct: signal.movement, swaps24h: signal.swaps },
    species: detail ? speciesView(detail, habitat) : null,
    ...flags,
  };
}

export const habitatInfo = (habitat: Habitat) => ({
  id: habitat, name: HABITATS[habitat].name, short: HABITATS[habitat].short, color: HABITATS[habitat].color,
  summary: HABITATS[habitat].summary, criteria: HABITATS[habitat].criteria,
});
