import { CoinGeckoSchemaError } from "@spore/shared/coingecko";
import { isCanonicalSolanaAddress, type HabitatObservation } from "@spore/shared/habitat";
import { asRecord } from "./species.ts";
import type { Habitat, Historical, Reading, Signal } from "./ecosystem.ts";

const DAY = 86_400_000;
const HOUR = 3600_000;
export const providerText = (value: unknown, length: number) => typeof value === "string"
  ? value.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, length) : "";

export function metric(value: unknown, signed = false) {
  const number = typeof value === "string" && value.length <= 80 && /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value)
    ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) && (signed || number >= 0) ? number : null;
}

function swapCount(value: unknown): number | null {
  const window = asRecord(asRecord(value)?.h24);
  const { buys, sells } = window ?? {};
  return typeof buys === "number" && Number.isSafeInteger(buys) && buys >= 0
    && typeof sells === "number" && Number.isSafeInteger(sells) && sells >= 0
    && Number.isSafeInteger(buys + sells) ? buys + sells : null;
}

function rows(payload: unknown, limit: number) {
  const envelope = asRecord(payload);
  if (!Array.isArray(envelope?.data) || envelope.data.length > limit || envelope.error
    || asRecord(envelope.status)?.error_code || (Array.isArray(envelope.errors) && envelope.errors.length)) {
    throw new CoinGeckoSchemaError("Invalid CoinGecko pool response");
  }
  return { data: envelope.data, included: envelope.included };
}

/**
 * One pool row. Species are keyed by the pool's base token, except when `quoteFor` names a token that sits on the
 * quote side (e.g. USDC in SOL/USDC): then the row describes that token, with pool-level readings (liquidity, volume,
 * swaps, age) and no price movement, because the pool's 24 h price change belongs to the base token.
 */
function parseRow(raw: unknown, observedAt: string, quoteFor?: string) {
  const row = asRecord(raw);
  const attributes = asRecord(row?.attributes);
  const pool = attributes?.address;
  if (!isCanonicalSolanaAddress(pool) || row?.type !== "pool" || row.id !== `solana_${pool}`) return null;
  const relation = asRecord(asRecord(asRecord(row.relationships)?.base_token)?.data);
  if (relation?.type !== "token" || typeof relation.id !== "string" || !relation.id.startsWith("solana_")) return null;
  let mint = relation.id.slice(7);
  if (!isCanonicalSolanaAddress(mint)) return null;
  let quoteSide = false;
  if (quoteFor && mint !== quoteFor) {
    const quote = asRecord(asRecord(asRecord(row.relationships)?.quote_token)?.data);
    if (quote?.type === "token" && quote.id === `solana_${quoteFor}`) { mint = quoteFor; quoteSide = true; }
  }
  const createdAt = attributes?.pool_created_at;
  const ageDays = (Date.parse(observedAt) - (typeof createdAt === "string" ? Date.parse(createdAt) : NaN)) / DAY;
  if (!Number.isFinite(ageDays) || ageDays < 0) return null;
  const observation: HabitatObservation = {
    observedAt, poolAgeDays: ageDays, reserveUsd: metric(attributes?.reserve_in_usd),
    volume24hUsd: metric(asRecord(attributes?.volume_usd)?.h24),
    transactions24h: swapCount(attributes?.transactions),
    priceMovement24hPct: quoteSide ? null : metric(asRecord(attributes?.price_change_percentage)?.h24, true),
  };
  return { pool, mint, observation };
}

export function parseHabitat(payload: unknown, habitat: Habitat, observedAt: string, quoteFor?: string): Reading[] {
  const { data, included } = rows(payload, 20);
  if (!Array.isArray(included) || included.length > 40) throw new CoinGeckoSchemaError("Missing token identities");
  const tokens = new Map<string, { name: string; symbol: string }>();
  for (const raw of included) {
    const token = asRecord(raw);
    const attributes = asRecord(token?.attributes);
    const mint = attributes?.address;
    if (!isCanonicalSolanaAddress(mint) || token?.type !== "token" || token.id !== `solana_${mint}`) continue;
    const name = providerText(attributes?.name, 100);
    const symbol = providerText(attributes?.symbol, 24);
    if (name && symbol) tokens.set(mint, { name, symbol });
  }

  let valid = 0;
  const byMint = new Map<string, Reading>();
  for (const raw of data) {
    const row = parseRow(raw, observedAt, quoteFor);
    const token = row && tokens.get(row.mint);
    if (!row || !token) continue;
    valid++;
    const { observation, pool, mint } = row;
    const { reserveUsd, transactions24h, priceMovement24hPct, poolAgeDays } = observation;
    if (reserveUsd === null || reserveUsd <= 0) continue;
    const eligible = {
      shoals: poolAgeDays <= 7 && reserveUsd >= 500,
      reef: poolAgeDays >= 90 && (observation.volume24hUsd ?? 0) >= 20000 && reserveUsd >= 10000,
      storm: priceMovement24hPct !== null && Math.abs(priceMovement24hPct) >= 10,
      deep: poolAgeDays >= 7 && reserveUsd >= 2500 && reserveUsd <= 80000
        && transactions24h !== null && transactions24h < 500,
    };
    if (!eligible[habitat]) continue;
    const reading = { species: { mint, ...token, pool, observedAt, liquidityUsd: reserveUsd, swaps24h: transactions24h }, observation };
    // A scan (quoteFor) wants every eligible pool of its token, to pick the real main pool itself.
    if (quoteFor) { if (mint === quoteFor) byMint.set(pool, reading); continue; }
    const previous = byMint.get(mint);
    if (!previous || reserveUsd > previous.species.liquidityUsd) byMint.set(mint, reading);
  }
  if (data.length && !valid) throw new CoinGeckoSchemaError("No valid Solana token identities in pool response");
  const order = (reading: Reading) => {
    const { poolAgeDays, priceMovement24hPct, transactions24h } = reading.observation;
    switch (habitat) {
      case "shoals": return poolAgeDays;
      case "reef": return -poolAgeDays;
      case "storm": return -Math.abs(priceMovement24hPct ?? 0);
      case "deep": return transactions24h ?? Infinity;
    }
  };
  return [...byMint.values()].sort((left, right) => order(left) - order(right));
}

export function surveySignal({ species, observation }: Reading): Signal {
  return { mint: species.mint, ageDays: observation.poolAgeDays, movement: observation.priceMovement24hPct, swaps: observation.transactions24h };
}

export function parsePoolObservations(payload: unknown, expected: Map<string, string>, observedAt: string) {
  const result = new Map<string, HabitatObservation>();
  for (const raw of rows(payload, expected.size).data) {
    // A species pinned on the quote side (scanned stablecoins and the like) keeps its quote-side reading.
    const address = asRecord(asRecord(raw)?.attributes)?.address;
    const row = parseRow(raw, observedAt, typeof address === "string" ? expected.get(address) : undefined);
    if (!row || expected.get(row.pool) !== row.mint || result.has(row.mint)) {
      throw new CoinGeckoSchemaError("Invalid monitored Solana pool");
    }
    const reading = row.observation;
    if ([reading.reserveUsd, reading.volume24hUsd, reading.transactions24h, reading.priceMovement24hPct].some((value) => value !== null)) {
      result.set(row.mint, reading);
    }
  }
  return result;
}

export function parseHistorical(payload: unknown, observedAt: string): Historical | null {
  const data = asRecord(asRecord(payload)?.data);
  const bars = asRecord(data?.attributes)?.ohlcv_list;
  if (data?.type !== "ohlcv_request_response" || !Array.isArray(bars) || bars.length > 48) {
    throw new CoinGeckoSchemaError("Invalid CoinGecko hourly observations");
  }
  const cutoff = Math.floor(Date.parse(observedAt) / HOUR) * HOUR - 24 * HOUR;
  const byTime = new Map<number, { open: number; close: number; volume: number }>();
  for (const bar of bars) {
    if (!Array.isArray(bar) || bar.length !== 6 || !Number.isSafeInteger(bar[0])) continue;
    const time = bar[0] * 1000;
    const open = metric(bar[1]);
    const close = metric(bar[4]);
    const volume = metric(bar[5]);
    if (time >= cutoff - DAY && time < cutoff && time % HOUR === 0 && open !== null && open > 0 && close !== null && close > 0 && volume !== null) {
      byTime.set(time, { open, close, volume });
    }
  }
  // Use the completed preceding 24-hour window only when all hourly bars exist.
  if (byTime.size !== 24) return null;
  const ordered = [...byTime].sort(([a], [b]) => a - b);
  const volumeUsd = ordered.reduce((sum, [, row]) => sum + row.volume, 0);
  const movementPct = (ordered[23][1].close / ordered[0][1].open - 1) * 100;
  if (!Number.isFinite(volumeUsd) || !Number.isFinite(movementPct)) return null;
  return {
    from: new Date(ordered[0][0]).toISOString(), through: new Date(cutoff).toISOString(),
    volumeUsd, movementPct, bars: ordered.length,
  };
}
