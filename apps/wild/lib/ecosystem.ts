import type { HabitatObservation } from "@spore/shared/habitat";
import type { Species } from "./species.ts";

export const HABITATS = {
  shoals: {
    name: "Hatchery Shoals", short: "Shoals", color: "#e9bf83", glyph: "plus",
    summary: "Newly opened pools", instruction: "Follow the youngest traces before the current moves on.",
    action: "Trace life sign", scan: "Tracing the pulse", mode: "trace",
    criteria: "Newest eligible pools from the last seven days, ordered by age.",
  },
  reef: {
    name: "Fossil Reef", short: "Reef", color: "#acd8a7", glyph: "collection",
    summary: "Long-established pools", instruction: "Read the growth rings of species that have weathered longer currents.",
    action: "Read growth rings", scan: "Reading the rings", mode: "rings",
    criteria: "Active pools open at least 90 days, ordered by age within this survey.",
  },
  storm: {
    name: "Storm Belt", short: "Storm", color: "#ef9db2", glyph: "wave",
    summary: "Unusual activity", instruction: "Follow strong pulses in a rapidly changing current.",
    action: "Follow the surge", scan: "Matching the pulse", mode: "surge",
    criteria: "Trending pools with at least 10% absolute price movement in 24 hours, strongest movements first.",
  },
  deep: {
    name: "The Quiet Deep", short: "Deep", color: "#a5c8ed", glyph: "radar",
    summary: "Overlooked species", instruction: "Listen for faint traces in the least active pools.",
    action: "Listen for a trace", scan: "Listening below the noise", mode: "listen",
    criteria: "Pools open at least a week with $2.5K–$80K liquidity and fewer than 500 recorded swaps in 24 hours, quietest first.",
  },
} as const;

export type Habitat = keyof typeof HABITATS;
export const HABITAT_IDS = Object.keys(HABITATS) as Habitat[];
export const isHabitat = (value: unknown): value is Habitat => typeof value === "string" && Object.hasOwn(HABITATS, value);

export type Reading = {
  species: Species;
  observation: HabitatObservation;
};

export type Signal = {
  mint: string;
  ageDays: number;
  movement: number | null;
  swaps: number | null;
};

export type Survey = {
  habitat: Habitat;
  observedAt: string | null;
  status: "live" | "cached" | "unavailable";
  signals: Signal[];
};

export type CatalogueSpecies = {
  species: Species;
  observation: HabitatObservation | null;
  registeredAt: string;
};

export type Explorer = {
  handle: string | null;
  invite: string | null;
};

export type Discovery = {
  mint: string;
  handle: string | null;
  habitat: Habitat;
  discoveredAt: string;
  first: boolean;
};

export type Finding = {
  detail: CatalogueSpecies;
  discovery: Discovery;
  first: Discovery;
  collected: boolean;
  newDiscovery?: boolean;
};

export type CollectionItem = {
  detail: CatalogueSpecies;
  collectedAt: string;
  first: boolean;
};

export const rarity = (swaps: number | null) => swaps === null ? "Unclassified"
  : swaps < 100 ? "Elusive" : swaps < 1000 ? "Uncommon" : "Common";

export const RARITY_RULE = "Based on 24-hour swaps in the monitored pool: Elusive below 100, Uncommon from 100 to 999, Common from 1,000. Rarity describes observed activity and can change.";

export type Historical = { from: string; through: string; volumeUsd: number; movementPct: number; bars: number };
export type Evolution = { current: HabitatObservation | null; earlier: HabitatObservation | null; historical: Historical | null };
