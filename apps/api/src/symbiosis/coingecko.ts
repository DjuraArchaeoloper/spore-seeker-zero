import { PublicKey } from "@solana/web3.js";
import type { HabitatObservation, HabitatPool } from "@spore/shared";

export const DAY_MS = 86_400_000;
export const PAGE_SIZE = 20;
const MAX_RESPONSE_BYTES = 512_000;
const ORIGIN = "https://pro-api.coingecko.com/api/v3/onchain";
const QUOTES = new Map<string, HabitatPool["quote"]>([
  ["So11111111111111111111111111111111111111112", "SOL"],
  ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "USDC"],
]);

export type PoolReading = {
  pool: HabitatPool;
  observation: HabitatObservation;
};

type JsonRecord = Record<string, unknown>;
const record = (value: unknown): JsonRecord | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : undefined;

export function isSolanaAddress(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false;
  try {
    return new PublicKey(value).toBase58() === value && value !== PublicKey.default.toBase58();
  } catch {
    return false;
  }
}

function metric(value: unknown, signed = false) {
  const number = typeof value === "number" ? value :
    typeof value === "string" && value.length <= 80 &&
      /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value) ? Number(value) : NaN;
  return Number.isFinite(number) && (signed || number >= 0) ? Math.abs(number) : null;
}

function tokenAddress(relationship: unknown) {
  const token = record(record(relationship)?.data);
  const id = token?.id;
  return token?.type === "token" && typeof id === "string" && id.startsWith("solana_")
    ? id.slice("solana_".length) : undefined;
}

export function parsePool(value: unknown, observedAt: Date): PoolReading | null {
  const row = record(value);
  const attrs = record(row?.attributes);
  const relationships = record(row?.relationships);
  const address = attrs?.address;
  if (!attrs || row?.type !== "pool" || !isSolanaAddress(address) || row.id !== `solana_${address}`) return null;

  const base = tokenAddress(relationships?.base_token);
  const quoteAddress = tokenAddress(relationships?.quote_token);
  const quote = quoteAddress ? QUOTES.get(quoteAddress) : undefined;
  if (!isSolanaAddress(base) || !quote || base === quoteAddress) return null;

  const createdAt = attrs.pool_created_at;
  const created = typeof createdAt === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(createdAt)
    ? Date.parse(createdAt) : NaN;
  const observed = observedAt.getTime();
  if (!Number.isFinite(observed) || !Number.isFinite(created) || created < Date.UTC(2020, 0) || created > observed) return null;
  if (new Date(created).toISOString().slice(0, 19) !== (createdAt as string).slice(0, 19)) return null;

  const transactions = record(record(attrs.transactions)?.h24);
  const buys = metric(transactions?.buys);
  const sells = metric(transactions?.sells);
  const total = buys !== null && sells !== null && Number.isSafeInteger(buys) && Number.isSafeInteger(sells)
    ? buys + sells : NaN;
  const label = (typeof attrs.name === "string" ? attrs.name.slice(0, 160) : "")
    .replace(/[^\p{L}\p{N} ._+%&/()-]/gu, "").replace(/ +/g, " ").trim().slice(0, 64);

  return {
    pool: { id: row.id, address, label: label || `${address.slice(0, 6)}… / ${quote}`, quote },
    observation: {
      observedAt: observedAt.toISOString(),
      reserveUsd: metric(attrs.reserve_in_usd),
      volume24hUsd: metric(record(attrs.volume_usd)?.h24),
      transactions24h: Number.isSafeInteger(total) ? total : null,
      priceMovement24hPct: metric(record(attrs.price_change_percentage)?.h24, true),
      poolAgeDays: (observed - created) / DAY_MS,
    },
  };
}

export function isEligible({ observation }: PoolReading) {
  return observation.poolAgeDays >= 1 && observation.poolAgeDays <= 30 &&
    observation.reserveUsd !== null && observation.reserveUsd >= 10_000 &&
    observation.volume24hUsd !== null && observation.volume24hUsd >= 1_000;
}

export class CoinGeckoRateLimit extends Error {
  readonly retryAt: Date;

  constructor(retryAfter: string | null, now = Date.now()) {
    super("CoinGecko rate limit");
    const requested = retryAfter && /^\d+$/.test(retryAfter)
      ? Number(retryAfter) * 1000
      : Date.parse(retryAfter ?? "") - now;
    const delay = Number.isFinite(requested) ? Math.max(5 * 60_000, requested) : 5 * 60_000;
    this.retryAt = new Date(Math.min(8_640_000_000_000_000, now + delay));
  }
}

class ProviderError extends Error {
  readonly status: number;

  constructor(status: number) {
    super("CoinGecko pool request failed");
    this.status = status;
  }
}

export function createCoinGeckoClient(apiKey: string, fetcher = fetch) {
  async function get(path: string, limit: number) {
    const response = await fetcher(ORIGIN + path, {
      headers: { "x-cg-pro-api-key": apiKey, accept: "application/json" },
      signal: AbortSignal.timeout(4_000),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      if (response.status === 429) throw new CoinGeckoRateLimit(response.headers.get("retry-after"));
      throw new ProviderError(response.status);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0;
    let body = "";
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > MAX_RESPONSE_BYTES) throw new Error("CoinGecko response exceeded limit");
        body += decoder.decode(chunk.value, { stream: true });
      }
      body += decoder.decode();
    } finally {
      await reader.cancel();
    }

    const data = record(JSON.parse(body))?.data;
    if (!Array.isArray(data) || data.length > limit) throw new Error("Invalid CoinGecko response");
    const observedAt = new Date();
    return { count: data.length, readings: data.flatMap((row) => parsePool(row, observedAt) ?? []) };
  }

  return {
    async discover() {
      const filters = new URLSearchParams({
        networks: "solana",
        quote_token_addresses: [...QUOTES.keys()].join(","),
        reserve_in_usd_min: "10000",
        h24_volume_usd_min: "1000",
        pool_created_hour_min: "24",
        pool_created_hour_max: "720",
        sort: "pool_created_at_desc",
      });
      let source: "megafilter" | "new_pools" = "megafilter";
      const readings: PoolReading[] = [];
      for (let page = 1; page <= 3; page++) {
        let result;
        if (source === "megafilter") {
          filters.set("page", String(page));
          try {
            result = await get(`/pools/megafilter?${filters}`, PAGE_SIZE);
          } catch (error) {
            if (page !== 1 || !(error instanceof ProviderError) || ![403, 404].includes(error.status)) throw error;
            source = "new_pools";
          }
        }
        result ??= await get(`/networks/solana/new_pools?page=${page}`, PAGE_SIZE);
        readings.push(...result.readings.filter(isEligible));
        if (result.count < PAGE_SIZE) break;
      }
      return { source, readings };
    },

    async observe(addresses: string[]) {
      if (addresses.length < 1 || addresses.length > 50 || !addresses.every(isSolanaAddress)) {
        throw new Error("Invalid tracked pool addresses");
      }
      const allowed = new Set(addresses);
      const { readings } = await get(`/networks/solana/pools/multi/${addresses.join(",")}`, addresses.length);
      return readings.filter(({ pool }) => allowed.has(pool.address));
    },
  };
}
