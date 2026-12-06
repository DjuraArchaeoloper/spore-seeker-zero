import { randomBytes } from "node:crypto";
import { base58, base64 } from "@scure/base";
import { SolanaSignIn } from "@solana/wallet-standard-features";
import { createSignInMessage, verifyMessageSignature, verifySignIn } from "@solana/wallet-standard-util";

/**
 * Sign In With Solana for "Save your collection". Follows the SPØR API's approach (apps/api/src/auth/siws.ts,
 * read-only reference): the server issues the payload, stores it, and later rebuilds what must have been signed from
 * its own copy, never the client's. Verification is ed25519 via @solana/wallet-standard-util.
 */
export type SignInPayload = {
  domain: string; statement: string; uri: string; version: "1"; chainId: "solana:devnet" | "solana:mainnet";
  nonce: string; issuedAt: string; expirationTime: string; address?: string;
};
export type SignatureBody = { method: "signIn" | "signMessage"; address: string; signedMessage: string; signature: string };

export const STATEMENTS = {
  link: "Sign in to SPØR WILD to save your collection",
  unlink: "Remove this wallet from your SPØR WILD collection",
} as const;

export function siwsConfig() {
  const domain = process.env.WILD_SIWS_DOMAIN || "spor-wild.vercel.app";
  const chainId = process.env.WILD_SIWS_CHAIN === "solana:mainnet" ? "solana:mainnet" as const : "solana:devnet" as const;
  return { domain, uri: `https://${domain}`, chainId };
}

export const newNonce = () => randomBytes(16).toString("hex");

export function createPayload(purpose: keyof typeof STATEMENTS, nonce: string, now: number, lifetime: number, address?: string): SignInPayload {
  const config = siwsConfig();
  return {
    domain: config.domain, statement: STATEMENTS[purpose], uri: config.uri, version: "1", chainId: config.chainId, nonce,
    issuedAt: new Date(now).toISOString(), expirationTime: new Date(now + lifetime).toISOString(), ...(address ? { address } : {}),
  };
}

function decodeKey(value: string): Uint8Array | null {
  try {
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) { const bytes = base58.decode(value); if (bytes.length === 32) return bytes; }
  } catch { /* not base58 */ }
  try { const bytes = base64.decode(value); return bytes.length === 32 ? bytes : null; } catch { return null; }
}
function decodeBytes(value: unknown, max: number): Uint8Array | null {
  if (typeof value !== "string" || !value || value.length > max || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4) return null;
  try { return base64.decode(value); } catch { return null; }
}

export function parseSignatureBody(body: Record<string, unknown> | null): SignatureBody | null {
  if (!body || (body.method !== "signIn" && body.method !== "signMessage") || typeof body.address !== "string" || body.address.length > 64
    || typeof body.signedMessage !== "string" || typeof body.signature !== "string") return null;
  return { method: body.method, address: body.address, signedMessage: body.signedMessage, signature: body.signature };
}

/** Returns the base58 wallet address that signed the stored payload, or null. Never trusts the client's payload. */
export function verifyWalletSignature(payload: SignInPayload, body: SignatureBody): string | null {
  const config = siwsConfig();
  if (payload.version !== "1" || payload.domain !== config.domain || payload.uri !== config.uri || payload.chainId !== config.chainId
    || !Object.values(STATEMENTS).includes(payload.statement as never)) return null;
  const publicKey = decodeKey(body.address);
  const signedMessage = decodeBytes(body.signedMessage, 4096);
  const signature = decodeBytes(body.signature, 128);
  if (!publicKey || !signedMessage || !signature || signature.length !== 64) return null;
  const address = base58.encode(publicKey);
  if (payload.address && payload.address !== address) return null;
  if (body.method === "signIn") {
    const ok = verifySignIn(payload, {
      account: { address, publicKey, chains: [payload.chainId], features: [SolanaSignIn] }, signedMessage, signature,
    });
    return ok ? address : null;
  }
  // signMessages fallback: the wallet signed exactly the SIWS text we would have asked signIn to produce.
  const expected = createSignInMessage({ ...payload, address });
  if (expected.length !== signedMessage.length || expected.some((byte, i) => byte !== signedMessage[i])) return null;
  return verifyMessageSignature({ message: expected, signedMessage, signature, publicKey }) ? address : null;
}

/** The exact SIWS text for the signMessages fallback (the client signs these bytes). */
export const messageFor = (payload: SignInPayload, address: string) => new TextDecoder().decode(createSignInMessage({ ...payload, address }));
