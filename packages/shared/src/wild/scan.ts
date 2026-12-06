import { isCanonicalSolanaAddress } from "../habitat.ts";

/**
 * Scan to Discover: what a scanned QR may mean to SPØR WILD. Pure and total: every input maps to exactly one outcome,
 * and nothing here opens URLs, builds transactions or signs. The server re-parses every payload; the client copy
 * only decides what to show while the request is in flight.
 */
export type ScanResult =
  | { kind: "mint"; mint: string; source: "address" | "solana-pay" }
  | { kind: "share"; mint: string; expires: number; signature: string }
  | { kind: "refused"; reason: ScanRefusal; message: string };

export type ScanRefusal =
  | "empty" | "too-long" | "spor-reproduction" | "sol-transfer" | "transaction-request" | "web-link" | "invalid-address"
  | "invalid-solana-pay" | "invalid-share" | "unsupported";

/**
 * "Show to a friend": `spor-wild:c1.<mint>.<expires unix seconds>.<signature>`. Species only, no account data. The
 * signature is the server's (HMAC, 22 base64url chars); only the server can check it, and it does on every scan.
 */
export const SHARE_PATTERN = /^spor-wild:c1\.([1-9A-HJ-NP-Za-km-z]{32,44})\.(\d{10})\.([A-Za-z0-9_-]{22})$/;

export const SCAN_MAX_LENGTH = 1024;

const refused = (reason: ScanRefusal, message: string): ScanResult => ({ kind: "refused", reason, message });

/** Solana Pay transfer-request fields we tolerate (and ignore apart from spl-token). */
const SOLANA_PAY_FIELDS = new Set(["amount", "spl-token", "reference", "label", "message", "memo"]);

function decodeComponent(value: string) {
  try { return decodeURIComponent(value.replace(/\+/g, " ")); } catch { return null; }
}

export function parseScan(raw: unknown): ScanResult {
  if (typeof raw !== "string") return refused("empty", "That QR code is empty.");
  const input = raw.trim();
  if (!input) return refused("empty", "That QR code is empty.");
  if (input.length > SCAN_MAX_LENGTH) return refused("too-long", "That QR code holds too much to be a token.");

  // SPØR (Seeker Zero) reproduction spores: apps/mobile/src/spore/payload.ts serializes `spore://claim?v=1&p=…&s=…`.
  if (/^spore:/i.test(input)) {
    return refused("spor-reproduction", "That's a SPØR spore for growing a new organism. Open it in the SPØR app, not WILD.");
  }
  if (/^spor-wild:/i.test(input)) {
    const share = SHARE_PATTERN.exec(input);
    if (!share || !isCanonicalSolanaAddress(share[1])) return refused("invalid-share", "That WILD creature code isn't valid. Ask your friend to show it again.");
    return { kind: "share", mint: share[1], expires: Number(share[2]), signature: share[3] };
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input) && /^https?:\/\//i.test(input)) {
    return refused("web-link", "That's a web link. WILD never opens links from QR codes.");
  }

  if (/^solana:/i.test(input)) {
    const body = input.slice("solana:".length);
    // Transaction requests are `solana:<https URL>`. WILD never fetches or signs them.
    if (/^(https?)(:|%3A)/i.test(body)) {
      return refused("transaction-request", "That's a payment or transaction request. WILD never signs anything from a scan.");
    }
    const [recipient, query = "", ...extra] = body.split("?");
    if (extra.length || !isCanonicalSolanaAddress(recipient)) return refused("invalid-solana-pay", "That Solana Pay code isn't valid.");
    let splToken: string | null = null;
    for (const field of query ? query.split("&") : []) {
      const [key, value = "", ...more] = field.split("=");
      if (more.length || !SOLANA_PAY_FIELDS.has(key)) return refused("invalid-solana-pay", "That Solana Pay code isn't valid.");
      if (key === "spl-token") {
        const decoded = decodeComponent(value);
        if (splToken !== null || !decoded) return refused("invalid-solana-pay", "That Solana Pay code isn't valid.");
        splToken = decoded;
      }
    }
    if (splToken === null) return refused("sol-transfer", "That's a request to send SOL. There's no token creature in it.");
    if (!isCanonicalSolanaAddress(splToken)) return refused("invalid-address", "The token in that payment code isn't a valid Solana address.");
    return { kind: "mint", mint: splToken, source: "solana-pay" };
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(input)) return refused("unsupported", "WILD can't read that kind of code.");
  if (/^[1-9A-HJ-NP-Za-km-z]{30,50}$/.test(input)) {
    return isCanonicalSolanaAddress(input)
      ? { kind: "mint", mint: input, source: "address" }
      : refused("invalid-address", "That looks like an address but isn't a valid Solana public key.");
  }
  return refused("unsupported", "WILD can't read that kind of code.");
}
