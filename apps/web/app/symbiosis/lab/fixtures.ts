import {
  BODY_FAMILY_SLOTS,
  createOrganismRenderModel,
  type HabitatObservation,
} from "@spore/shared";

export const simulationTime = Date.UTC(2026, 0, 1, 12);

function observation(
  reserveUsd: number, volume24hUsd: number, transactions24h: number, priceMovement24hPct: number, poolAgeDays: number,
): HabitatObservation {
  return {
    observedAt: new Date(simulationTime).toISOString(),
    reserveUsd, volume24hUsd, transactions24h, priceMovement24hPct, poolAgeDays,
  };
}

export const conditions = [
  { name: "Calm", reading: observation(58_000, 3_200, 15, 0.5, 2) },
  { name: "Growing", reading: observation(160_000, 36_000, 180, 9, 3) },
  { name: "Highly active", reading: observation(1_000_000, 860_000, 9_100, 12, 5) },
  { name: "Volatile", reading: observation(120_000, 490_000, 6_800, 97, 6) },
  { name: "Depleted", reading: observation(45, 8, 0, 2, 8) },
  { name: "Recovering", reading: observation(27_000, 12_000, 74, 4, 10) },
] as const;

const representativeGenomes = {
  "silk-ray": "53504f52450000005345454b45520000",
  "nova-urchin": "5feceb66ffc86f38d952786c6d696c79",
  "ribbon-leviathan": "6b86b273ff34fce19d6b804eff5a3f57",
  "celestial-queen": "d4735e3a265e16eee03f59718b9b5d03",
  "nebula-spine": "4e07408562bedb8b60ce05c1decfe3ad",
  "prism-spine": "4b227777d4dd1fc61c6f884f48641d02",
  "astral-chrysalis": "ef2d127de37b942baad06145e54b0c61",
  "pearl-medusa": "e7f6c011776e8db7cd330b54174fd76f",
  "crystal-bloom": "19581e27de7ced00ff1ce50b2047e7a5",
  "void-drifter": "535fa30d7e25dd8a49f1536779734ec8"
} as const;

export const specimens = BODY_FAMILY_SLOTS.map((family) => {
  const model = createOrganismRenderModel(representativeGenomes[family]);
  if (model.phenotype.family !== family) throw new Error(`Simulation genome does not represent ${family}`);
  return { family, name: family.replaceAll("-", " "), model };
});
