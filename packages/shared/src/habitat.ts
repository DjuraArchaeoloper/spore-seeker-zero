export const COINGECKO_ATTRIBUTION_URL = "https://www.coingecko.com/en/api";
export const HABITAT_FRESHNESS_MS = 5 * 60_000;
export const HABITAT_EXPRESSION_VERSION = 1;

export type HabitatObservation = {
  observedAt: string;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  transactions24h: number | null;
  priceMovement24hPct: number | null;
  poolAgeDays: number;
};

export type HabitatPool = {
  id: string;
  address: string;
  label: string;
  quote: "SOL" | "USDC";
};

export type OrganismHabitat =
  | { state: "pending" | "unavailable" }
  | {
      state: "assigned";
      pool: HabitatPool;
      catalogueVersion: string;
      catalogueHash: string;
      selectionVersion: 1;
      assignedAt: string;
      baselineBasis: "prior_catalogue" | "discovery";
      baseline: HabitatObservation;
      current: HabitatObservation | null;
    };

export function habitatObservationState(
  observation: HabitatObservation | null,
  now = Date.now(),
): "observed" | "stale" | "unavailable" {
  const time = observation ? Date.parse(observation.observedAt) : NaN;
  if (!Number.isFinite(time) || time > now) return "unavailable";
  return now - time <= HABITAT_FRESHNESS_MS ? "observed" : "stale";
}

export function habitatExpression(observation: HabitatObservation | null, now = Date.now()) {
  const state = habitatObservationState(observation, now);
  const reading = state === "unavailable" ? null : observation;
  return {
    version: HABITAT_EXPRESSION_VERSION,
    state,
    membrane: logarithmic(reading?.reserveUsd, 1_000_000),
    glow: logarithmic(reading?.volume24hUsd, 1_000_000),
    pulse: logarithmic(reading?.transactions24h, 10_000),
    stress: logarithmic(reading?.priceMovement24hPct, 100),
    surface: logarithmic(reading?.poolAgeDays, 60),
  };
}

function logarithmic(value: number | null | undefined, ceiling: number) {
  if (value == null || !Number.isFinite(value) || value < 0) return 0.5;
  return Math.log1p(Math.min(value, ceiling)) / Math.log1p(ceiling);
}

export function habitatUsd(value: number | null) {
  if (value === null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1,
  }).format(value);
}

export type ObservatoryOrganism = {
  number: string;
  generation: number;
  bornAt: string;
  habitat: OrganismHabitat | null;
};

export type ObservatoryResponse = {
  chain: "mainnet" | "devnet";
  specimens: ObservatoryOrganism[];
  selected: (ObservatoryOrganism & { genome: string }) | null;
  parent: ObservatoryOrganism | null;
  children: ObservatoryOrganism[];
};

const SOLANA_BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function isCanonicalSolanaAddress(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false;
  const zero = BigInt(0);
  const radix = BigInt(58);
  let decoded = zero;
  for (const character of value) {
    decoded = decoded * radix + BigInt(SOLANA_BASE58.indexOf(character));
  }
  if (decoded === zero) return false;
  const prefix = value.match(/^1*/)?.[0].length ?? 0;
  return prefix + Math.ceil(decoded.toString(16).length / 2) === 32;
}

export function geckoTerminalPoolUrl(pool: HabitatPool): string | null {
  return isCanonicalSolanaAddress(pool.address) && pool.id === `solana_${pool.address}`
    ? `https://www.geckoterminal.com/solana/pools/${pool.address}`
    : null;
}
