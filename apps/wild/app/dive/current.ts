import type { Habitat, Signal } from "../../lib/ecosystem.ts";
import type { Anatomy } from "./anatomy.ts";

export const HORIZON = 2.4;
export const CAMERA_MIN = .5 / HORIZON;
export const CAMERA_MAX = 1 - CAMERA_MIN;
export const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));

export const waters = {
  shoals: { tint: "#ffd49a", speed: .73, drift: .009, visibility: .83, lens: 202, particles: 37 },
  reef: { tint: "#baffbd", speed: .55, drift: .012, visibility: .65, lens: 172, particles: 34 },
  storm: { tint: "#ffc8df", speed: 1.33, drift: .02, visibility: .78, lens: 195, particles: 46 },
  deep: { tint: "#9de8ff", speed: .57, drift: .009, visibility: .26, lens: 136, particles: 27 },
} satisfies Record<Habitat, { tint: string; speed: number; drift: number; visibility: number; lens: number; particles: number }>;

const lanes = [.58, .44, .73, .28, .87, .15, .53, .66, .38, .94, .08, .21, .79, .33, .49, .60, .69, .26, .83, .11, .90, .56, .41];

export function habitatPosition(habitat: Habitat, profile: Anatomy, signal: Signal, index: number, time: number, reduced = false) {
  const water = waters[habitat];
  const phase = (profile.seed % 271) / 43;
  const temperament = profile.temperament === "Quick" ? 1.35 : profile.temperament === "Drifting" ? .65 : 1;
  // Missing observations leave movement in the middle of its supported range.
  const activity = signal.swaps == null ? .47 : clamp(Math.log1p(signal.swaps) / 11);
  const movement = signal.movement == null ? .35 : clamp(Math.log1p(Math.abs(signal.movement)) / 5);
  const t = (reduced ? 0 : time) * temperament * water.speed * (.69 + activity * .48);
  const slow = t * .61 + phase;
  const gust = habitat === "storm" && !reduced ? Math.sin(time * .62 + phase * .27) * (.016 + movement * .021) : 0;
  const rest = lanes[index % lanes.length];
  const next = clamp(rest + Math.sin(slow) * (.023 + movement * .018) + Math.sin(t * 1.36 + phase) * water.drift + gust, .045, .955);
  const floor = profile.kind === "walker" || profile.kind === "shell";
  const laneY = index === 0 ? .52 : floor ? .70 + (index % 3) * .058 : .31 + ((index * 5) % 9) * .047;
  const y = clamp(laneY + Math.sin(t * .91 + phase * 2) * (floor ? .034 : .078)
    + Math.cos(t * .53 + phase) * .026, .23, .85);
  return { x: next, y, heading: Math.cos(slow) + Math.cos(t * 1.36 + phase) * .35, effort: .5 + activity };
}

export function trackCapture(progress: number, distance: number, tolerance: number, dt: number) {
  const elapsed = clamp(dt, 0, .055);
  const offset = distance / Math.max(1, tolerance);
  return clamp(progress + elapsed * (offset < 1 ? (1 - offset * .52) * 2.75 : -1.7));
}
