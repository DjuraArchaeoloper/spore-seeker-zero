import { useEffect, useState } from "react";
import { HABITAT_FRESHNESS_MS, type OrganismHabitat } from "@spore/shared";
import { fetchHabitatReading } from "../auth/api";

export function useHabitatReading(
  number: string,
  initial: OrganismHabitat | undefined,
  continuous: boolean,
) {
  const [reading, setReading] = useState<{ number: string; habitat: OrganismHabitat | null } | null>(null);

  useEffect(() => {
    if (/^0+$/.test(number)) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let attempt = 0;

    async function load() {
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 4_000);
      let habitat: OrganismHabitat | null | undefined;
      try {
        habitat = await fetchHabitatReading(number, controller.signal);
        if (!stopped) {
          const received = habitat;
          setReading((previous) =>
            received?.state === "unavailable" &&
            (previous?.number === number ? previous.habitat : initial)?.state === "assigned"
              ? previous
              : { number, habitat: received },
          );
        }
      } catch {
        // Preserve the last available reading when the connection drops.
      } finally {
        clearTimeout(timeout);
      }

      if (stopped || habitat === null) return;
      attempt++;
      const resampleSoon = habitat?.state !== "assigned" && attempt < (continuous ? 3 : 2);
      if (resampleSoon) {
        timer = setTimeout(load, attempt === 1 ? 1_600 : 8_000);
      } else if (continuous) {
        timer = setTimeout(load, HABITAT_FRESHNESS_MS);
      }
    }

    if (continuous && initial?.state === "assigned") {
      timer = setTimeout(load, HABITAT_FRESHNESS_MS);
    } else {
      void load();
    }
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [continuous, initial, number]);

  return reading?.number === number ? reading.habitat : initial ?? null;
}
