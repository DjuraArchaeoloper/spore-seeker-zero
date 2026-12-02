import { isCanonicalSolanaAddress as isSolanaAddress, type HabitatObservation, type HabitatPool } from "@spore/shared/habitat";

export const DAY_MS = 86_400_000;
export const PAGE_SIZE = 20;
const DISCOVERY_PAGES = 3;
export const MAX_CATALOGUE_POOLS = PAGE_SIZE * DISCOVERY_PAGES;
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

function classifyPool(value: unknown, observedAt: Date): PoolReading | "malformed" | "unsupported_quote" {
  const row = record(value);
  const attrs = record(row?.attributes);
  const relationships = record(row?.relationships);
  const address = attrs?.address;
  if (!attrs || row?.type !== "pool" || !isSolanaAddress(address) || row.id !== `solana_${address}`) return "malformed";

  const base = tokenAddress(relationships?.base_token);
  const quoteAddress = tokenAddress(relationships?.quote_token);
  const quote = quoteAddress ? QUOTES.get(quoteAddress) : undefined;
  if (!isSolanaAddress(base) || !isSolanaAddress(quoteAddress) || base === quoteAddress) return "malformed";

  const createdAt = attrs.pool_created_at;
  const created = typeof createdAt === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(createdAt)
    ? Date.parse(createdAt) : NaN;
  const observed = observedAt.getTime();
  if (!Number.isFinite(observed) || !Number.isFinite(created) || created < Date.UTC(2020, 0) || created > observed) return "malformed";
  if (new Date(created).toISOString().slice(0, 19) !== (createdAt as string).slice(0, 19)) return "malformed";

  const reserve = attrs.reserve_in_usd;
  const volume = record(attrs.volume_usd);
  const volume24h = volume?.h24;
  if (reserve === undefined || volume24h === undefined ||
    (reserve !== null && metric(reserve, true) === null) ||
    (volume24h !== null && metric(volume24h, true) === null)) return "malformed";
  if (!quote) return "unsupported_quote";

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
      reserveUsd: metric(reserve),
      volume24hUsd: metric(volume24h),
      transactions24h: Number.isSafeInteger(total) ? total : null,
      priceMovement24hPct: metric(record(attrs.price_change_percentage)?.h24, true),
      poolAgeDays: (observed - created) / DAY_MS,
    },
  };
}

export function parsePool(value: unknown, observedAt: Date): PoolReading | null {
  const result = classifyPool(value, observedAt);
  return typeof result === "string" ? null : result;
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

export class CoinGeckoSchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CoinGeckoSchemaError";
  }
}

export type PoolResponseCounts = {
  returned: number;
  malformed: number;
  unsupportedQuote: number;
  ineligible: number;
  unexpected: number;
};

export class CoinGeckoHttpError extends Error {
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
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 429) throw new CoinGeckoRateLimit(response.headers.get("retry-after"));
      throw new CoinGeckoHttpError(response.status);
    }

    if (!response.body) throw new CoinGeckoSchemaError("CoinGecko response body was empty");
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0;
    let body = "";
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > MAX_RESPONSE_BYTES) throw new CoinGeckoSchemaError("CoinGecko response exceeded limit");
        body += decoder.decode(chunk.value, { stream: true });
      }
      body += decoder.decode();
    } finally {
      await reader.cancel();
    }

    let envelope;
    try {
      envelope = record(JSON.parse(body));
    } catch {
      throw new CoinGeckoSchemaError("CoinGecko response was not JSON");
    }
    const data = envelope?.data;
    const errors = envelope?.errors;
    if (!Array.isArray(data) || data.length > limit || envelope?.error ||
      record(envelope?.status)?.error_code || (errors != null && (!Array.isArray(errors) || errors.length))) {
      throw new CoinGeckoSchemaError("Invalid CoinGecko pool envelope");
    }
    const observedAt = new Date();
    const counts = { returned: data.length, malformed: 0, unsupportedQuote: 0, ineligible: 0, unexpected: 0 };
    const readings: PoolReading[] = [];
    for (const row of data) {
      const pool = classifyPool(row, observedAt);
      if (pool === "malformed") counts.malformed++;
      else if (pool === "unsupported_quote") counts.unsupportedQuote++;
      else readings.push(pool);
    }
    if (counts.returned > 0 && counts.malformed === counts.returned) {
      throw new CoinGeckoSchemaError(`All ${counts.returned} CoinGecko pool rows failed validation`);
    }
    return { counts, readings };
  }

  return {
    async discover(options: { fallback?: boolean } = {}) {
      const filters = new URLSearchParams({
        networks: "solana",
        reserve_in_usd_min: "10000",
        h24_volume_usd_min: "1000",
        pool_created_hour_min: "24",
        pool_created_hour_max: "720",
        sort: "pool_created_at_desc",
      });
      let source: "megafilter" | "new_pools" = "megafilter";
      const readings: PoolReading[] = [];
      const counts: PoolResponseCounts = { returned: 0, malformed: 0, unsupportedQuote: 0, ineligible: 0, unexpected: 0 };
      let pages = 0;
      for (let page = 1; page <= DISCOVERY_PAGES; page++) {
        let result;
        if (source === "megafilter") {
          filters.set("page", String(page));
          try {
            result = await get(`/pools/megafilter?${filters}`, PAGE_SIZE);
          } catch (error) {
            if (options.fallback === false || page !== 1 || !(error instanceof CoinGeckoHttpError) || ![403, 404].includes(error.status)) throw error;
            source = "new_pools";
          }
        }
        result ??= await get(`/networks/solana/new_pools?page=${page}`, PAGE_SIZE);
        pages++;
        counts.returned += result.counts.returned;
        counts.malformed += result.counts.malformed;
        counts.unsupportedQuote += result.counts.unsupportedQuote;
        for (const reading of result.readings) {
          if (isEligible(reading)) readings.push(reading);
          else counts.ineligible++;
        }
        if (result.counts.returned < PAGE_SIZE) break;
      }
      if (!readings.length && counts.malformed) {
        throw new CoinGeckoSchemaError("Cannot confirm empty discovery with malformed rows");
      }
      return { source, pages, counts, readings };
    },

    async observe(addresses: string[]) {
      if (addresses.length < 1 || addresses.length > 50 || !addresses.every(isSolanaAddress)) {
        throw new Error("Invalid tracked pool addresses");
      }
      const allowed = new Set(addresses);
      const { readings, counts } = await get(`/networks/solana/pools/multi/${addresses.join(",")}`, addresses.length);
      const matched = new Map<string, PoolReading>();
      for (const reading of readings) {
        if (!allowed.has(reading.pool.address) || matched.has(reading.pool.address)) {
          counts.unexpected++;
        } else {
          matched.set(reading.pool.address, reading);
        }
      }
      if (counts.malformed || counts.unexpected) {
        throw new CoinGeckoSchemaError("Multi-pool response contained malformed or unexpected rows");
      }
      return { counts, readings: [...matched.values()] };
    },
  };
}
