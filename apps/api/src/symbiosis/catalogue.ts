import { createHash } from "node:crypto";
import type { PoolReading } from "./coingecko";

export const SELECTION_VERSION = 1;
export const CATALOGUE_SCHEMA_VERSION = 1;

export type Catalogue = {
  _id: string;
  scope: string;
  day: string;
  source: "megafilter" | "new_pools";
  publishedAt: Date;
  hash: string;
  pools: PoolReading[];
};

const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const sha256 = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");

function rowFields({ pool, observation }: PoolReading) {
  return [
    pool.id, pool.address, pool.label, pool.quote, observation.observedAt,
    observation.reserveUsd, observation.volume24hUsd, observation.transactions24h,
    observation.priceMovement24hPct, observation.poolAgeDays,
  ];
}

export function buildCatalogue(
  scope: string, publishedAt: Date, source: Catalogue["source"], readings: PoolReading[],
): Catalogue {
  const day = publishedAt.toISOString().slice(0, 10);
  const sorted = [...readings].sort((a, b) =>
    compare(a.pool.id, b.pool.id) ||
    compare(b.observation.observedAt, a.observation.observedAt) ||
    compare(JSON.stringify(rowFields(a)), JSON.stringify(rowFields(b))),
  );
  const pools = sorted.filter((row, index) => index === 0 || sorted[index - 1].pool.id !== row.pool.id);
  const hash = sha256([CATALOGUE_SCHEMA_VERSION, scope, day, source, publishedAt.toISOString(), pools.map(rowFields)]);
  return { _id: `${scope}:${day}`, scope, day, source, publishedAt, hash, pools };
}

export function selectPool(catalogue: Catalogue, organismPda: string, organismNumber: string) {
  if (!catalogue.pools.length) return null;
  const digest = sha256([SELECTION_VERSION, catalogue.scope, organismPda, organismNumber, catalogue.hash]);
  return catalogue.pools[Number(BigInt(`0x${digest}`) % BigInt(catalogue.pools.length))];
}
