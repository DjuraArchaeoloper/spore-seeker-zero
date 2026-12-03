import type { Anatomy } from "../../app/dive/anatomy";

export const AUTHORED_VERSION = "wild-authored-v1";
export const families = ["bell", "angler", "walker"] as const;
export type Family = typeof families[number];
export type Tier = "thumbnail" | "field" | "portrait";

export const familyInfo = {
  bell: { reference: "lanternveil", title: "Lanternveil", shift: 3, habitat: "deep" },
  angler: { reference: "grin", title: "Grin", shift: 4, habitat: "reef" },
  walker: { reference: "kestrel", title: "Kestrel", shift: 4, habitat: "reef" },
} as const;

export function isAuthoredFamily(kind: Anatomy["kind"]): kind is Family {
  return kind === "bell" || kind === "angler" || kind === "walker";
}

function byte(genome: string, index: number) {
  return Number.parseInt(genome.slice(index * 2, index * 2 + 2), 16);
}

export function assembly(profile: Anatomy) {
  if (!isAuthoredFamily(profile.kind)) return null;
  const family = profile.kind;
  const g = (index: number) => byte(profile.genome, index);
  const slot = (g(3) + g(15) + familyInfo[family].shift) % 6;
  const rhythm = { Curious: 1.1, Drifting: .68, Quick: 1.47, Cautious: .87 }[profile.temperament];
  return {
    genome: profile.genome,
    family,
    slot,
    core: `${family}-core-${slot}`,
    contrast: g(11) > 155 ? 1 : 0,
    span: .91 + g(6) / 255 * .17,
    reach: .83 + g(9) / 255 * .24,
    phase: (profile.seed % 314) / 50,
    rhythm,
  };
}

export type Assembly = NonNullable<ReturnType<typeof assembly>>;
