import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { isCanonicalSolanaAddress } from "../habitat.ts";

/**
 * A WILD species genome: 16 bytes derived from the canonical Solana mint address and nothing else. Symbols, names
 * and market data never enter it, so every player meets the same species for the same token.
 * (Distinct from the SPØR organism genome in ../genome.ts, which belongs to the Seeker Zero bloodline.)
 */
export function genomeForMint(mint: string): string {
  if (!isCanonicalSolanaAddress(mint)) throw new TypeError("Invalid Solana mint");
  return bytesToHex(sha256(utf8ToBytes(`spor:wild:solana:species:v1:${mint}`)).slice(0, 16));
}
