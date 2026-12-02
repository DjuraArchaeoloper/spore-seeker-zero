import { HABITAT_FRESHNESS_MS } from "@spore/shared/habitat";

// Longer than the maintenance route's 60-second execution budget.
const LEASE_MS = 65_000;

export function nextHabitatRun(now: Date) {
  const time = now.getTime();
  const nextSlot = (Math.floor(time / HABITAT_FRESHNESS_MS) + 1) * HABITAT_FRESHNESS_MS;
  return new Date(Math.max(nextSlot, time + LEASE_MS));
}

export function habitatUtcDay(time: Date) {
  return time.toISOString().slice(0, 10);
}
