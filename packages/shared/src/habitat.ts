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
