import type { WeeklyProgress } from "./living.ts";
import type { HabitatObservation } from "@spore/shared/habitat";
import { HABITAT_IDS, type Finding, type Habitat, type Signal, type Survey } from "./ecosystem.ts";

export type DailyExpedition = { day: string; habitat: Habitat; surveyedAt: string; signals: Signal[] };
export type Progress = {
  total: number;
  firsts: number;
  expeditions: number;
  habitats: Record<Habitat, number>;
  weekly: WeeklyProgress;
  daily: { day: string; habitat: Habitat; goal: number; seen: string[] };
};

export type DiveSurvey = Survey & { collected: string[]; sightings: Record<string, string>; expedition: DailyExpedition | null; weeklyTarget: Signal | null; progress: Progress };
export type Catch = Finding & { newCollection: boolean; progress: Progress };

export const UTC_DAY = 86_400_000;
export const expeditionDay = (now: number) => new Date(now).toISOString().slice(0, 10);
export const expeditionHabitat = (now: number) => HABITAT_IDS[Math.floor(now / UTC_DAY) % HABITAT_IDS.length];
export const MILESTONES = [3, 8, 15] as const;

export function nextMilestone(count: number) {
  return MILESTONES.find((value) => value > count);
}

export function achievements(progress: Progress) {
  return [
    ...(progress.total >= 1 ? ["First specimen"] : []),
    ...(progress.total >= 10 ? ["Ten species found"] : []),
    ...(progress.firsts > 0 ? ["First finder"] : []),
    ...(HABITAT_IDS.every((habitat) => progress.habitats[habitat] > 0) ? ["Four habitats explored"] : []),
    ...(progress.expeditions >= 1 ? ["Daily explorer"] : []),
    ...(progress.expeditions >= 7 ? ["Seven daily expeditions"] : []),
    ...(progress.weekly.completed >= 1 ? ["Weekly pathfinder"] : []),
    ...(progress.weekly.completed >= 5 ? ["Five weekly expeditions"] : []),
    ...(HABITAT_IDS.every((habitat) => progress.habitats[habitat] >= 8) ? ["Naturalist of every habitat"] : []),
    ...(progress.daily.goal > 0 && progress.daily.seen.length === progress.daily.goal ? ["Daily expedition complete"] : []),
  ];
}

export function observationNote(habitat: Habitat, reading: HabitatObservation | null) {
  if (!reading) return null;
  if (habitat === "storm" && reading.priceMovement24hPct != null) {
    const movement = new Intl.NumberFormat("en", { maximumFractionDigits: 2, signDisplay: "exceptZero" })
      .format(reading.priceMovement24hPct);
    return `Price in this monitored pool moved ${movement}% over 24 hours.`;
  }
  if ((habitat === "shoals" || habitat === "reef") && reading.poolAgeDays > 0) {
    const days = reading.poolAgeDays;
    if (days < 1 / 1440) return "Its monitored pool was less than a minute old when observed.";
    const count = Math.floor(days >= 1 ? days : days >= 1 / 24 ? days * 24 : days * 1440);
    const unit = days >= 1 ? "day" : days >= 1 / 24 ? "hour" : "minute";
    return `Its monitored pool was ${count.toLocaleString("en")} ${unit}${count === 1 ? "" : "s"} old when observed.`;
  }
  return reading.transactions24h != null
    ? `${reading.transactions24h.toLocaleString("en")} ${reading.transactions24h === 1 ? "swap" : "swaps"} in its monitored pool over 24 hours.`
    : null;
}
