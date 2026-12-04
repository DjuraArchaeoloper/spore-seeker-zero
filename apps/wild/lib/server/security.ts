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

export function siteOrigin() {
  const origin = process.env.WILD_PUBLIC_ORIGIN;
  if (!origin) return undefined;
  try {
    const url = new URL(origin);
    return url.protocol === "https:" && url.origin === origin && !url.username && !url.password ? origin : undefined;
  } catch { return undefined; }
}

export function validateDeployment() {
  if (!publicMode()) return;
  if (!siteOrigin()) throw new Error("WILD_PUBLIC_ORIGIN must be a canonical HTTPS origin.");
  if (!isAbsolute(process.env.WILD_DB_PATH ?? "")) throw new Error("WILD_DB_PATH must be an absolute persistent path.");
  if (!keyPattern.test(process.env.WILD_SECURITY_KEY ?? "")) throw new Error("WILD_SECURITY_KEY must be 32 bytes encoded as hex.");
  if (!process.env.COINGECKO_API_KEY) throw new Error("COINGECKO_API_KEY is required in public mode.");
  if (!keyPattern.test(process.env.WILD_OPS_TOKEN ?? "") || process.env.WILD_OPS_TOKEN === process.env.WILD_SECURITY_KEY) {
    throw new Error("WILD_OPS_TOKEN must be a separate 32-byte secret encoded as hex.");
  }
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
  const configured = siteOrigin();
  if (configured || publicMode()) return origin === configured ? configured : null;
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

export function clientBucket(request: NextRequest) {
  // This field is overwritten by the private reverse proxy. Raw forwarding headers are ignored.
  return publicMode() ? networkBucket(request.headers.get("x-wild-client-ip")) : "local";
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
