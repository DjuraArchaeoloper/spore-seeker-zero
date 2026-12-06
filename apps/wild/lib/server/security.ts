import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP, SocketAddress } from "node:net";
import { isAbsolute } from "node:path";
import type { NextRequest, NextResponse } from "next/server";
import type { Habitat } from "../ecosystem.ts";

export const FIELD_COOKIE = "spor_wild_field";
const SESSION_KEY = "spor_wild_session";
const PUBLIC_SESSION_KEY = "__Host-spor_wild_session";
const PUBLIC_FIELD_KEY = "__Host-spor_wild_field";
const bindingPattern = /^[A-Za-z0-9_-]{32}$/;
const keyPattern = /^[0-9a-f]{64}$/i;
const surveyLifetime = 15 * 60_000;
const localSigningKey = randomBytes(32);

export const publicMode = () => process.env.WILD_DEPLOYMENT === "public";

function canonical(origin: string | undefined) {
  if (!origin) return undefined;
  try {
    const url = new URL(origin);
    return url.protocol === "https:" && url.origin === origin && !url.username && !url.password ? origin : undefined;
  } catch { return undefined; }
}

/** Vercel's own system hostnames for this deployment; set by the platform, never by the client. */
function vercelOrigins() {
  if (!process.env.VERCEL) return [];
  return [process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
    .flatMap((host) => host && /^[a-z0-9.-]+$/i.test(host) ? [canonical(`https://${host}`)] : [])
    .filter((origin): origin is string => Boolean(origin));
}

export function siteOrigin() {
  const configured = canonical(process.env.WILD_PUBLIC_ORIGIN);
  if (configured) return configured;
  if (process.env.WILD_PUBLIC_ORIGIN) return undefined;
  const [branch, deployment, production] = [process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL];
  const host = process.env.VERCEL_ENV === "production" ? production ?? deployment : branch ?? deployment;
  return process.env.VERCEL && host && /^[a-z0-9.-]+$/i.test(host) ? canonical(`https://${host}`) : undefined;
}

/** Every origin a browser may legitimately post from: the canonical one plus this Vercel deployment's own hostnames. */
export function allowedOrigins() {
  return [...new Set([siteOrigin(), ...vercelOrigins()].filter((origin): origin is string => Boolean(origin)))];
}

function remoteStorage() {
  const url = process.env.TURSO_DATABASE_URL ?? "";
  return /^(libsql|https|wss):\/\//.test(url) && Boolean(process.env.TURSO_AUTH_TOKEN);
}

export function validateDeployment() {
  if (!publicMode()) return;
  if (!siteOrigin()) throw new Error("WILD_PUBLIC_ORIGIN must be a canonical HTTPS origin.");
  if (!remoteStorage() && !isAbsolute(process.env.WILD_DB_PATH ?? "")) {
    throw new Error("Public mode needs TURSO_DATABASE_URL with TURSO_AUTH_TOKEN, or an absolute persistent WILD_DB_PATH.");
  }
  if (!keyPattern.test(process.env.WILD_SECURITY_KEY ?? "")) throw new Error("WILD_SECURITY_KEY must be 32 bytes encoded as hex.");
  if (!process.env.COINGECKO_API_KEY) throw new Error("COINGECKO_API_KEY is required in public mode.");
  if (!keyPattern.test(process.env.WILD_OPS_TOKEN ?? "") || process.env.WILD_OPS_TOKEN === process.env.WILD_SECURITY_KEY) {
    throw new Error("WILD_OPS_TOKEN must be a separate 32-byte secret encoded as hex.");
  }
  // Preview deployments are not a public launch; the operator and contact are required everywhere else, unless the
  // owner has explicitly deferred them (WILD_OPERATOR_GATE=deferred, hackathon build of 2026-12-06). Remove before launch.
  if (process.env.VERCEL_ENV === "preview" || process.env.WILD_OPERATOR_GATE === "deferred") return;
  if (!process.env.WILD_OPERATOR_NAME?.trim() || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(process.env.WILD_CONTACT_EMAIL ?? "")) {
    throw new Error("WILD_OPERATOR_NAME and WILD_CONTACT_EMAIL are required in public mode.");
  }
}

function sign(value: string) {
  const secret = process.env.WILD_SECURITY_KEY;
  return createHmac("sha256", secret && keyPattern.test(secret) ? Buffer.from(secret, "hex") : localSigningKey)
    .update(value).digest("base64url");
}

export function mutationOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site") return null;
  const allowed = allowedOrigins();
  if (allowed.length || publicMode()) return origin && allowed.includes(origin) ? origin : null;
  if (!origin) return null;
  try {
    const url = new URL(origin);
    return url.origin === origin && url.host === request.headers.get("host")
      && (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
      ? url.origin : null;
  } catch { return null; }
}

export function sessionCookie(cookies: NextRequest["cookies"] | { get(name: string): { value: string } | undefined }) {
  return cookies.get(PUBLIC_SESSION_KEY)?.value ??
    (!publicMode() || process.env.WILD_MIGRATE_LEGACY_SESSIONS === "1" ? cookies.get(SESSION_KEY)?.value : undefined);
}

export const needsSessionMigration = (request: NextRequest) => publicMode()
  && process.env.WILD_MIGRATE_LEGACY_SESSIONS === "1" && !request.cookies.get(PUBLIC_SESSION_KEY);

export function setSession(response: NextResponse, token: string, origin: string, age: number) {
  const secure = origin.startsWith("https:");
  response.cookies.set(secure ? PUBLIC_SESSION_KEY : SESSION_KEY, token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: age });
  if (secure) response.cookies.set(SESSION_KEY, "", { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 0 });
  return response;
}

export const fieldCookieName = () => publicMode() ? PUBLIC_FIELD_KEY : FIELD_COOKIE;
export const newBinding = () => randomBytes(24).toString("base64url");

export function fieldBinding(request: NextRequest) {
  const value = request.cookies.get(fieldCookieName())?.value;
  return value && bindingPattern.test(value) ? value : null;
}

/** "Show to a friend" lifetime: long enough to hold a phone up to a friend's, short enough that a screenshot goes stale. */
export const SHARE_LIFETIME_SECONDS = 10 * 60;

/** A server-signed creature code: species only, no account data. Format is parsed by @spore/shared/wild/scan. */
export function issueCreatureShare(mint: string, nowMs: number) {
  const expires = Math.floor(nowMs / 1000) + SHARE_LIFETIME_SECONDS;
  return { payload: `spor-wild:c1.${mint}.${expires}.${sign(`creature-share:c1:${mint}:${expires}`).slice(0, 22)}`, expires };
}

export function verifyCreatureShare(share: { mint: string; expires: number; signature: string }, nowMs: number) {
  const now = Math.floor(nowMs / 1000);
  // An expiry further out than any code we issue was never ours: invalid, not merely expired.
  if (share.expires > now + SHARE_LIFETIME_SECONDS + 60) return "invalid" as const;
  if (share.expires <= now) return "expired" as const;
  const expected = Buffer.from(sign(`creature-share:c1:${share.mint}:${share.expires}`).slice(0, 22));
  const given = Buffer.from(share.signature);
  return given.length === expected.length && timingSafeEqual(given, expected) ? "valid" as const : "invalid" as const;
}

export function issueSighting(binding: string, habitat: Habitat, mint: string, now: number) {
  return `${now}.${sign(`sighting:${binding}:${habitat}:${mint}:${now}`)}`;
}

export function verifySighting(ticket: unknown, binding: string | null, habitat: Habitat, mint: string, now: number) {
  if (!binding || typeof ticket !== "string" || !/^\d{13}\.[A-Za-z0-9_-]{43}$/.test(ticket)) return false;
  const [stamp] = ticket.split(".");
  const age = now - Number(stamp);
  if (age < 0 || age >= surveyLifetime) return false;
  return timingSafeEqual(Buffer.from(ticket), Buffer.from(issueSighting(binding, habitat, mint, Number(stamp))));
}

export function networkBucket(raw: string | null) {
  if (!raw || raw.length > 56 || !isIP(raw)) return "unknown";
  if (isIP(raw) === 4) return sign(`address:${raw}`);
  const address = SocketAddress.parse(`[${raw}]:0`)?.address ?? "";
  if (address.startsWith("::ffff:") && isIP(address.slice(7)) === 4) return sign(`address:${address.slice(7)}`);
  const [front, rear] = address.split("::");
  const left = front ? front.split(":") : [];
  const right = rear ? rear.split(":") : [];
  const words = [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return sign(`network:${words.slice(0, 4).join(":")}`);
}

/**
 * The client's address as stated by trusted infrastructure only. On Vercel the edge sets x-real-ip itself; on the
 * Docker/Caddy deployment the private reverse proxy overwrites x-wild-client-ip. Other forwarding headers are ignored.
 */
export function clientAddress(headers: Headers) {
  return process.env.VERCEL ? headers.get("x-real-ip") : headers.get("x-wild-client-ip");
}

export function clientBucket(request: NextRequest | Request) {
  return publicMode() ? networkBucket(clientAddress(request.headers)) : "local";
}

export function opsAuthorized(request: Request) {
  const token = process.env.WILD_OPS_TOKEN;
  const provided = request.headers.get("authorization");
  return Boolean(token && keyPattern.test(token) && provided && /^Bearer [0-9a-f]{64}$/i.test(provided) &&
    timingSafeEqual(Buffer.from(provided), Buffer.from(`Bearer ${token}`)));
}

export function metricsAllowed(headers: Headers) {
  return process.env.WILD_METRICS_ENABLED === "1" && headers.get("sec-gpc") !== "1" && headers.get("dnt") !== "1";
}
