import type { Anatomy } from "./anatomy.ts";

export const AUTHORED_VERSION = "wild-authored-v2";
export type Family = Anatomy["kind"];
export const families = ["bell", "angler", "walker", "ray", "chain", "shell", "bloom", "kite"] as const satisfies readonly Family[];
export type Tier = "thumbnail" | "field" | "economy" | "portrait";

export const familyInfo = {
  bell: { reference: "lanternveil", title: "Lanternveil", shift: 3, habitat: "deep" },
  angler: { reference: "grin", title: "Grin", shift: 4, habitat: "reef" },
  walker: { reference: "kestrel", title: "Kestrel", shift: 4, habitat: "reef" },
  ray: { reference: "morrow", title: "Morrow", shift: 1, habitat: "reef" },
  chain: { reference: "glassback", title: "Glassback", shift: 4, habitat: "deep" },
  shell: { reference: "aureole", title: "Aureole", shift: 5, habitat: "reef" },
  bloom: { reference: "orison", title: "Orison", shift: 2, habitat: "shoals" },
  kite: { reference: "slipstream", title: "Slipstream", shift: 5, habitat: "storm" },
} as const;

function byte(genome: string, index: number) {
  return Number.parseInt(genome.slice(index * 2, index * 2 + 2), 16);
}

/** Which authored core and parts a species wears, and how its genes stretch and time them. Deterministic per mint. */
export function assembly(profile: Anatomy) {
  const family = profile.kind;
  const g = (index: number) => byte(profile.genome, index);
  const selector = family === "bloom" || family === "chain" ? g(0) + g(1) : g(3) + g(15);
  const slot = (selector + familyInfo[family].shift) % 6;
  const rhythm = { Curious: 1.1, Drifting: .68, Quick: 1.47, Cautious: .87 }[profile.temperament];
  return {
    genome: profile.genome,
    family,
    slot,
    core: `${family}-core-${slot}`,
    contrast: g(11) > 155 ? 1 : 0,
    pattern: g(5) ^ g(10),
    span: .91 + g(6) / 255 * .17,
    reach: .83 + g(9) / 255 * .24,
    phase: (profile.seed % 314) / 50,
    rhythm,
  };
}

export type Assembly = ReturnType<typeof assembly>;
