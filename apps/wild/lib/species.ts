import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";
import { isCanonicalSolanaAddress } from "@spore/shared/habitat";

export type Species = {
  mint: string;
  name: string;
  symbol: string;
  pool: string;
  liquidityUsd: number;
  swaps24h: number | null;
  observedAt: string;
};

export type Field = { species: Species[]; status: "live" | "cached"; observedAt: string };
export type Collected = { species: Species; discoveredAt: string };

export const COLLECTION_KEY = "spor.wild.collection.v1";

export function genomeForMint(mint: string): string {
  if (!isCanonicalSolanaAddress(mint)) throw new TypeError("Invalid Solana mint");
  return bytesToHex(sha256(utf8ToBytes(`spor:wild:solana:species:v1:${mint}`)).slice(0, 16));
}

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export function isSpecies(value: unknown): value is Species {
  const row = asRecord(value);
  return Boolean(row && isCanonicalSolanaAddress(row.mint) && isCanonicalSolanaAddress(row.pool)
    && typeof row.name === "string" && row.name.length > 0 && row.name.length <= 100
    && typeof row.symbol === "string" && row.symbol.length > 0 && row.symbol.length <= 24
    && typeof row.liquidityUsd === "number" && Number.isFinite(row.liquidityUsd) && row.liquidityUsd > 0
    && (row.swaps24h === null || (typeof row.swaps24h === "number" && Number.isSafeInteger(row.swaps24h) && row.swaps24h >= 0))
    && typeof row.observedAt === "string" && Number.isFinite(Date.parse(row.observedAt)));
}

export function readCollection(raw: string | null): Collected[] {
  if (!raw) return [];
  try {
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values)) return [];
    const seen = new Set<string>();
    return values.flatMap((value) => {
      const item = asRecord(value);
      if (!item || !isSpecies(item.species) || seen.has(item.species.mint)
        || typeof item.discoveredAt !== "string" || !Number.isFinite(Date.parse(item.discoveredAt))) return [];
      seen.add(item.species.mint);
      return [{ species: item.species, discoveredAt: item.discoveredAt }];
    });
  } catch {
    return [];
  }
}
