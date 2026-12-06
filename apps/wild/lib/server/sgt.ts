import { Connection, PublicKey } from "@solana/web3.js";
import {
  getGroupMemberPointerState, getMetadataPointerState, getTokenGroupMemberState, TOKEN_2022_PROGRAM_ID, unpackMint,
} from "@solana/spl-token";

/**
 * Seeker Genesis Token ownership, copied from the SPØR API (apps/api/src/auth/sgt.ts, read-only reference) so WILD
 * never imports across apps. Always mainnet: the SGT only exists there, and WILD has no devnet bypass.
 */
export const SGT_MAINNET = {
  mintAuthority: "GT2zuHVaZQYZSyQMgJPLzvkmyztfyXg2NJunqFp4p3A4",
  metadataAddress: "GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te",
  groupAddress: "GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te",
} as const;

const TOKEN_ACCOUNT_PAGE_LIMIT = 1000;
const MINT_ACCOUNT_BATCH_SIZE = 100;
const MAX_TOKEN_ACCOUNT_PAGES = 50;

type HeliusTokenAccount = {
  account?: { data?: { parsed?: { info?: { mint?: unknown; owner?: unknown; state?: unknown; tokenAmount?: { amount?: unknown } } } } };
};
type HeliusTokenAccountsValue = HeliusTokenAccount[] | { accounts?: HeliusTokenAccount[]; paginationKey?: string | null };
type HeliusTokenAccountsResponse = { result?: { value?: HeliusTokenAccountsValue }; error?: unknown };

export class SgtVerificationUnavailableError extends Error {
  constructor() { super("SGT verification is unavailable."); }
}

export function heliusMainnetUrl() {
  const key = process.env.HELIUS_API_KEY;
  if (!key) throw new SgtVerificationUnavailableError();
  return `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(key)}`;
}

export async function verifySeekerGenesisToken(walletAddress: string): Promise<{ mintAddress: string } | null> {
  const wallet = new PublicKey(walletAddress).toBase58();
  const rpc = heliusMainnetUrl();
  const connection = new Connection(rpc, "confirmed");
  const candidates = await getToken2022MintsForWallet(rpc, wallet);
  for (let index = 0; index < candidates.length; index += MINT_ACCOUNT_BATCH_SIZE) {
    const batch = candidates.slice(index, index + MINT_ACCOUNT_BATCH_SIZE);
    let accounts;
    try { accounts = await connection.getMultipleAccountsInfo(batch, "confirmed"); } catch { throw new SgtVerificationUnavailableError(); }
    for (let i = 0; i < batch.length; i++) {
      const info = accounts[i];
      if (info && isVerifiedSgtMint(batch[i], info)) return { mintAddress: batch[i].toBase58() };
    }
  }
  return null;
}

async function getToken2022MintsForWallet(rpc: string, walletAddress: string) {
  const mints = new Set<string>();
  const seen = new Set<string>();
  let paginationKey: string | null = null;
  let page = 0;
  do {
    if (++page > MAX_TOKEN_ACCOUNT_PAGES) throw new SgtVerificationUnavailableError();
    let body: HeliusTokenAccountsResponse;
    try {
      const response = await fetch(rpc, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({
          jsonrpc: "2.0", id: "spor-wild-sgt-lookup", method: "getTokenAccountsByOwnerV2",
          params: [walletAddress, { programId: TOKEN_2022_PROGRAM_ID.toBase58() },
            { encoding: "jsonParsed", limit: TOKEN_ACCOUNT_PAGE_LIMIT, withContext: true, ...(paginationKey ? { paginationKey } : {}) }],
        }),
      });
      if (!response.ok) throw new SgtVerificationUnavailableError();
      body = await response.json() as HeliusTokenAccountsResponse;
    } catch { throw new SgtVerificationUnavailableError(); }
    if (body.error) throw new SgtVerificationUnavailableError();
    const value = body.result?.value;
    const pageResult = Array.isArray(value) ? { accounts: value, paginationKey: null }
      : value && typeof value === "object" && Array.isArray(value.accounts)
        ? { accounts: value.accounts, paginationKey: typeof value.paginationKey === "string" ? value.paginationKey : null } : null;
    if (!pageResult) throw new SgtVerificationUnavailableError();
    for (const account of pageResult.accounts) {
      const info = account.account?.data?.parsed?.info;
      if (typeof info?.mint !== "string" || info.owner !== walletAddress || info.tokenAmount?.amount !== "1"
        || (info.state !== "initialized" && info.state !== "frozen")) continue;
      try { mints.add(new PublicKey(info.mint).toBase58()); } catch { /* not a public key */ }
    }
    paginationKey = pageResult.paginationKey;
    if (paginationKey) {
      if (seen.has(paginationKey)) throw new SgtVerificationUnavailableError();
      seen.add(paginationKey);
    }
  } while (paginationKey);
  return [...mints].map((mint) => new PublicKey(mint));
}

function isVerifiedSgtMint(mintAddress: PublicKey, accountInfo: Parameters<typeof unpackMint>[1]) {
  try {
    const mint = unpackMint(mintAddress, accountInfo, TOKEN_2022_PROGRAM_ID);
    const metadataPointer = getMetadataPointerState(mint);
    const groupMemberPointer = getGroupMemberPointerState(mint);
    const member = getTokenGroupMemberState(mint);
    return mint.mintAuthority?.toBase58() === SGT_MAINNET.mintAuthority
      && metadataPointer?.authority?.toBase58() === SGT_MAINNET.mintAuthority
      && metadataPointer?.metadataAddress?.toBase58() === SGT_MAINNET.metadataAddress
      && groupMemberPointer?.authority?.toBase58() === SGT_MAINNET.mintAuthority
      && groupMemberPointer?.memberAddress?.equals(mintAddress) === true
      && member?.mint?.equals(mintAddress) === true
      && member?.group?.toBase58() === SGT_MAINNET.groupAddress;
  } catch {
    return false;
  }
}
