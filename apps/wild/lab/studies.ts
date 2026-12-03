import { anatomy } from "../app/dive/anatomy";

export const directions = {
  abyss: {
    name: "Abyssal",
    lens: "Photographic biology",
    detail: "An expedition camera in a world of cartilage, wet skin and living light.",
    medium: "Flexible photographic plates",
    accent: "#a7eee8",
    nickname: "Dive archive",
  },
  guild: {
    name: "Menagerie",
    lens: "Sculpted collectibles",
    detail: "Lacquered shells, big silhouettes and creatures whose poses tell you who they are.",
    medium: "Independently articulated puppet limbs",
    accent: "#ffba81",
    nickname: "Creature cabinet",
  },
  paradox: {
    name: "Parallax",
    lens: "Impossible anatomy",
    detail: "Folded glass organs and living refraction that refuse the shape of an ordinary animal.",
    medium: "Deforming meshes and spectral refraction",
    accent: "#edbaff",
    nickname: "Cabinet of anomalies",
  },
} as const;

export type Direction = keyof typeof directions;
export const directionIds = ["abyss", "guild", "paradox"] as const;

const subjects = [
  { id: "morrow", artName: "Morrow", token: "Post-Quantum Cat", symbol: "PQC", mint: "kQ7vLoHAyf8PMdBY92uZMdnHyioD9kHPj66hJGz9CBD", fieldNote: "A broad sail contracts at the tips before it banks." },
  { id: "lanternveil", artName: "Lanternveil", token: "STONK", symbol: "STONK", mint: "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx", fieldNote: "A contracting dome carries a veil of soft filaments." },
  { id: "glassback", artName: "Glassback", token: "Wrapped Ether (Wormhole)", symbol: "WETH", mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", fieldNote: "Waves of light travel between its linked chambers." },
  { id: "aureole", artName: "Aureole", token: "Pearl", symbol: "Pearl", mint: "ARv3GX3PkKMkQXSxvTSwKnRMwrVNvQtm5YfTrkkppump", fieldNote: "Its soft arms steer beneath a heavy, chambered shell." },
  { id: "grin", artName: "Grin", token: "Wrapped SOL", symbol: "SOL", mint: "So11111111111111111111111111111111111111112", fieldNote: "A small lure leads as the trailing fins hesitate." },
  { id: "orison", artName: "Orison", token: "Zcash", symbol: "ZEC", mint: "A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS", fieldNote: "Overlapping lobes open in staggered groups." },
  { id: "kestrel", artName: "Kestrel", token: "PayPal USD", symbol: "PYUSD", mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", fieldNote: "Its plated body rides above opposing leg movements." },
  { id: "slipstream", artName: "Slipstream", token: "Quantus", symbol: "QTC", mint: "Bn9oW3GVKQdgNJG5w5P53dbuZfUtAehwFAniZYry68T8", fieldNote: "Long split tails trail a narrow, darting keel." },
] as const;

export type SpecimenID = typeof subjects[number]["id"];
export const specimens = subjects.map((subject) => ({ ...subject, anatomy: anatomy(subject.mint) }));
export type Specimen = typeof specimens[number];

export function motionFor(specimen: Specimen) {
  const { temperament, seed, breadth, length } = specimen.anatomy;
  const cadence = { Curious: 1.25, Drifting: .74, Quick: 1.7, Cautious: .92 }[temperament];
  return { cadence, phase: (seed % 157) / 25, breadth, length, seed };
}

export function motionForm(specimen: Specimen) {
  const kind = specimen.anatomy.kind;
  return kind === "bell" || kind === "bloom" ? 1 : kind === "walker" || kind === "shell" ? 2 : 0;
}
