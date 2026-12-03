import { CoinGeckoRateLimit, CoinGeckoSchemaError, createCoinGeckoOnchainClient } from "@spore/shared/coingecko";
import { isCanonicalSolanaAddress } from "@spore/shared/habitat";
import { asRecord, type Field, type Species } from "./species.ts";

const FRESH_FOR_MS = 2 * 60_000;
const KEEP_FOR_MS = 24 * 60 * 60_000;
const RETRY_DELAY_MS = 15_000;
const PAGE_SIZE = 20;

const text = (value: unknown, length: number) => typeof value === "string"
  ? value.replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, length) : "";

function liquidity(value: unknown) {
  const amount = typeof value === "string" && /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value) ? Number(value) : value;
  return typeof amount === "number" && Number.isFinite(amount) && amount > 0 ? amount : null;
}

function swapCount(value: unknown): number | null {
  const window = asRecord(asRecord(value)?.h24);
  const { buys, sells } = window ?? {};
  return typeof buys === "number" && Number.isSafeInteger(buys) && buys >= 0
    && typeof sells === "number" && Number.isSafeInteger(sells) && sells >= 0
    && Number.isSafeInteger(buys + sells) ? buys + sells : null;
}

export function parseTrendingPools(payload: unknown, observedAt: string): Species[] {
  const envelope = asRecord(payload);
  if (!Array.isArray(envelope?.data) || envelope.data.length > PAGE_SIZE || !Array.isArray(envelope.included)) {
    throw new CoinGeckoSchemaError("Invalid CoinGecko trending response");
  }

  const tokens = new Map<string, { mint: string; name: string; symbol: string }>();
  for (const raw of envelope.included) {
    const token = asRecord(raw);
    const attributes = asRecord(token?.attributes);
    const mint = attributes?.address;
    if (!isCanonicalSolanaAddress(mint) || token?.type !== "token" || token.id !== `solana_${mint}`) continue;
    const name = text(attributes?.name, 100);
    const symbol = text(attributes?.symbol, 24);
    if (name && symbol) tokens.set(token.id, { mint, name, symbol });
  }

  const byMint = new Map<string, Species>();
  for (const raw of envelope.data) {
    const row = asRecord(raw);
    const attrs = asRecord(row?.attributes);
    const pool = attrs?.address;
    if (!isCanonicalSolanaAddress(pool) || row?.type !== "pool" || row.id !== `solana_${pool}`) continue;
    const relation = asRecord(asRecord(asRecord(row.relationships)?.base_token)?.data);
    const token = relation?.type === "token" && typeof relation.id === "string" ? tokens.get(relation.id) : undefined;
    const liquidityUsd = liquidity(attrs?.reserve_in_usd);
    if (!token || liquidityUsd === null) continue;
    const previous = byMint.get(token.mint);
    if (!previous || liquidityUsd > previous.liquidityUsd) {
      byMint.set(token.mint, { ...token, pool, liquidityUsd, swaps24h: swapCount(attrs?.transactions), observedAt });
    }
  }

  if (!byMint.size) throw new CoinGeckoSchemaError("No eligible Solana tokens in CoinGecko trending pools");
  return [...byMint.values()];
}

export function createFieldService(load: () => Promise<unknown>, clock = Date.now) {
  let snapshot: Field | undefined;
  let snapshotAt = 0;
  let retryAt = 0;
  let refresh: Promise<Field | undefined> | undefined;

  async function refreshField() {
    try {
      const payload = await load();
      const receivedAt = clock();
      const observedAt = new Date(receivedAt).toISOString();
      const species = parseTrendingPools(payload, observedAt);
      snapshotAt = receivedAt;
      snapshot = { species, observedAt, status: "live" };
      return snapshot;
    } catch (error) {
      retryAt = error instanceof CoinGeckoRateLimit
        ? Math.max(clock() + RETRY_DELAY_MS, error.retryAt.getTime()) : clock() + RETRY_DELAY_MS;
      return undefined;
    } finally {
      refresh = undefined;
    }
  }

  return async function getField(): Promise<Field | undefined> {
    if (snapshot && clock() - snapshotAt < FRESH_FOR_MS) return snapshot;
    if (clock() >= retryAt) {
      refresh ??= Promise.resolve().then(refreshField);
      const current = await refresh;
      if (current) return current;
    }
    if (snapshot && clock() - snapshotAt <= KEEP_FOR_MS) return { ...snapshot, status: "cached" };
  };
}

export const getField = createFieldService(async () => {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("CoinGecko key is unavailable");
  return createCoinGeckoOnchainClient(key)("/networks/solana/trending_pools?include=base_token&duration=24h");
});
