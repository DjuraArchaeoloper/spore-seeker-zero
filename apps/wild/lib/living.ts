import type { HabitatObservation } from "@spore/shared/habitat";
import { HABITAT_IDS, type CatalogueSpecies, type Habitat, type Signal } from "./ecosystem.ts";

export const DAY = 86_400_000;
export const WEEK = DAY * 7;
export const FRESH_FOR = 30 * 60_000;
export const SANCTUARY_LIMIT = 6;
export const POINTS = { find: 10, first: 15, habitat: 12, weekly: 35 };
export const weekStart = (now: number) => Math.floor((now + 3 * DAY) / WEEK) * WEEK - 3 * DAY;
export const weekKey = (now: number) => new Date(weekStart(now)).toISOString().slice(0, 10);

export type WeeklyTarget = { habitat: Habitat; surveyedAt: string; signal: Signal };
export type WeeklyRoute = { week: string; targets: WeeklyTarget[] };
export type WeeklyProgress = { week: string; seen: string[]; goal: number; completed: number };
export type Sanctuary = { habitat: Habitat; published: boolean; residents: CatalogueSpecies[] };
export type RankRecord = { total: number; expeditions: number; habitats: Record<Habitat, number>; weekly: WeeklyProgress };
export type BoardEntry = { handle: string; place: number; score: number; finds: number; firsts: number; habitats: number; routes: number };

const ranks = [
  { name: "Tidewalker", finds: 0, waters: 0, routes: 0 },
  { name: "Trailfinder", finds: 3, waters: 1, routes: 0 },
  { name: "Field Naturalist", finds: 10, waters: 2, routes: 1 },
  { name: "Wilds Cartographer", finds: 24, waters: 4, routes: 4 },
  { name: "Keeper of the Wilds", finds: 50, waters: 4, routes: 10 },
];

export function explorerRank(record: RankRecord) {
  const waters = HABITAT_IDS.filter((habitat) => record.habitats[habitat] > 0).length;
  const routes = record.expeditions + record.weekly.completed;
  const nextIndex = ranks.findIndex((rank) => record.total < rank.finds || waters < rank.waters || routes < rank.routes);
  return { name: ranks[nextIndex === -1 ? ranks.length - 1 : Math.max(0, nextIndex - 1)].name,
    next: nextIndex < 0 ? null : ranks[nextIndex], waters, routes };
}

export type ReadingStatus = "fresh" | "cached" | "unavailable";
export type SpeciesChange = { mint: string; name: string; label: string; detail: string; observedAt: string; comparedAt: string; status: ReadingStatus };
export type CollectionWatch = { status: ReadingStatus; totals: Record<ReadingStatus, number>; changes: SpeciesChange[] };

export const readingLabel = { fresh: "Fresh observation", cached: "Cached observation", unavailable: "Reading unavailable" } as const;

export function readingStatus(observedAt: string | undefined | null, now: number): ReadingStatus {
  const age = now - Date.parse(observedAt ?? "");
  if (!Number.isFinite(age) || age < 0 || age >= DAY) return "unavailable";
  return age < FRESH_FOR ? "fresh" : "cached";
}

const count = (value: number) => Math.round(value).toLocaleString("en");
const number = new Intl.NumberFormat("en", { maximumFractionDigits: 1, signDisplay: "exceptZero" });

export function significantChange(current: HabitatObservation | null, earlier: HabitatObservation | null) {
  if (!current || !earlier) return null;
  const time = Date.parse(current.observedAt) - Date.parse(earlier.observedAt);
  if (!Number.isFinite(time) || time < FRESH_FOR || time > WEEK) return null;
  const swings = [
    { a: earlier.transactions24h, b: current.transactions24h, min: 25, up: "More restless", down: "A quieter rhythm", format: (v: number) => `${count(v)} swaps` },
    { a: earlier.volume24hUsd, b: current.volume24hUsd, min: 1000, up: "Brighter glow", down: "Softening glow", format: (v: number) => `$${count(v)} pool volume` },
  ];
  for (const { a, b, min, up, down, format } of swings) {
    if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0) continue;
    if (Math.abs(a - b) < min || Math.max(a, b) < Math.min(a, b) * 2) continue;
    return { label: b > a ? up : down, detail: `${format(a)} → ${format(b)} in the 24-hour readings` };
  }
  const before = earlier.priceMovement24hPct;
  const after = current.priceMovement24hPct;
  return before != null && after != null && Number.isFinite(before) && Number.isFinite(after) && Math.abs(after - before) >= 15
    ? { label: "Color shift", detail: `${number.format(before)}% → ${number.format(after)}% in 24-hour pool movement` } : null;
}
