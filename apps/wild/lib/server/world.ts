import type { Habitat, Signal, Survey } from "../ecosystem.ts";
import type { DailyExpedition } from "../play.ts";
import type { WeeklyTarget } from "../living.ts";
import type { WildStore } from "./store.ts";

/**
 * What a habitat offers right now: its survey, plus today's pinned expedition and this week's route leg when they live
 * here. Shared by the browser field and the native world so both play by the same availability rules.
 */
export async function habitatOffer(store: WildStore, survey: Survey, now: number) {
  const habitat: Habitat = survey.habitat;
  const expedition: DailyExpedition | null = await store.ensureDaily(survey, now);
  const weekly = await store.ensureWeekly(now);
  const weeklyTarget: WeeklyTarget | undefined = weekly?.targets.find((target) => target.habitat === habitat);
  const dailySignals = expedition?.habitat === habitat ? expedition.signals : [];
  const signals: Signal[] = [...new Map([...survey.signals, ...dailySignals, ...(weeklyTarget ? [weeklyTarget.signal] : [])]
    .map((signal) => [signal.mint, signal])).values()];
  const shortfall = survey.status === "unavailable" && signals.length > 0;
  return {
    signals, expedition, weeklyTarget: weeklyTarget?.signal ?? null,
    status: shortfall ? "cached" as const : survey.status,
    observedAt: shortfall ? weeklyTarget?.surveyedAt ?? expedition?.surveyedAt ?? null : survey.observedAt,
  };
}
