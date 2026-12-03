import type { CreatureFamily } from "./genome";
import { habitatExpression, type HabitatObservation } from "./habitat";

/** The family anatomy carries the response. The genome and resting render plan stay independent. */
const FAMILY_PHYSIOLOGY = {
  "silk-ray":        { tissue: "fins",     axis: [1.0, 0.20], period: 1.08, roll: 0.75, lag: 0.28, drift: [1.0, 0.40] },
  "void-drifter":    { tissue: "tendrils", axis: [0.55, 1.0], period: 1.34, roll: 0.66, lag: 0.52, drift: [0.38, 1.0] },
  "crystal-bloom":   { tissue: "surface",  axis: [0.44, 0.54], period: 1.20, roll: 0.23, lag: 0.32, drift: [0.21, 0.56] },
  "nebula-spine":    { tissue: "tendrils", axis: [0.38, 0.88], period: 0.94, roll: 0.60, lag: 0.43, drift: [0.40, 0.81] },
  "pearl-medusa":    { tissue: "core",     axis: [0.71, 0.92], period: 0.79, roll: 0.27, lag: 0.27, drift: [0.26, 0.91] },
  "prism-spine":     { tissue: "surface",  axis: [0.34, 0.64], period: 0.87, roll: 0.31, lag: 0.10, drift: [0.31, 0.38] },
  "astral-chrysalis":{ tissue: "core",     axis: [0.32, 0.60], period: 1.44, roll: 0.15, lag: 0.50, drift: [0.16, 0.37] },
  "nova-urchin":     { tissue: "core",     axis: [0.66, 0.71], period: 0.69, roll: 0.35, lag: 0.17, drift: [0.54, 0.43] },
  "celestial-queen": { tissue: "fins",     axis: [0.83, 0.47], period: 1.26, roll: 0.49, lag: 0.39, drift: [0.72, 0.58] },
  "ribbon-leviathan":{ tissue: "tendrils", axis: [0.26, 1.0], period: 1.16, roll: 0.89, lag: 0.63, drift: [0.80, 0.79] },
} as const satisfies Record<CreatureFamily, {
  tissue: "fins" | "tendrils" | "core" | "surface";
  axis: readonly [number, number];
  period: number;
  roll: number;
  lag: number;
  drift: readonly [number, number];
}>;

type PhysiologyInput = {
  family: CreatureFamily;
  genomePeriodMs: number;
  observation: HabitatObservation | null;
  now?: number;
};

export function organismPhysiology({ family, genomePeriodMs, observation, now }: PhysiologyInput) {
  const reading = habitatExpression(observation, now);
  const familyPlan = FAMILY_PHYSIOLOGY[family];
  const [horizontal, vertical] = familyPlan.axis;
  const active = reading.state !== "unavailable";
  const extension = active ? (reading.membrane - 0.62) * 0.19 : 0;
  const effort = active ? 0.25 + 0.75 * reading.pulse : 0;
  const stress = active ? reading.stress : 0;
  const light = active ? 0.54 + 0.46 * reading.glow : 1;
  const period = genomePeriodMs * familyPlan.period * (active ? 1.40 - 0.72 * reading.pulse : 1);
  return {
    state: reading.state,
    active,
    tissue: familyPlan.tissue,
    lag: familyPlan.lag,
    periodMs: Math.max(2_500, Math.min(13_500, period * 2)),
    expandX: 1 + horizontal * extension,
    expandY: 1 + vertical * extension * 0.76,
    breathX: (0.008 + effort * 0.017) * horizontal,
    breathY: (0.008 + effort * 0.023) * vertical,
    driftX: familyPlan.drift[0],
    driftY: familyPlan.drift[1],
    rollDegrees: familyPlan.roll * (0.45 + stress * 1.05),
    tension: stress * (0.36 + familyPlan.roll * 0.64),
    light,
    coreExposure: active ? 0.62 + 0.38 * reading.glow : 1,
    tissueOpacity: active ? 0.07 + (familyPlan.tissue === "surface" ? reading.surface : reading.glow) * 0.30 : 0,
    veinLight: active ? 0.66 + 0.24 * reading.surface + 0.52 * reading.glow : 1,
  };
}

export type OrganismPhysiology = ReturnType<typeof organismPhysiology>;
