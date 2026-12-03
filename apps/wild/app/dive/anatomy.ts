import { genomeForMint } from "../../lib/species.ts";

export const ANATOMY_VERSION = "wild-pelagic-v1";

const forms = [
  { kind: "ray", shape: "Sail ray", note: "Thin, ribbed sails scoop the current toward a narrow, luminous spine." },
  { kind: "bell", shape: "Veil medusa", note: "A transparent bell contracts over drifting filaments full of light." },
  { kind: "chain", shape: "Ribbon colony", note: "A chain of living chambers passes a pulse from one segment to the next." },
  { kind: "shell", shape: "Spiral crawler", note: "A row of small tentacles emerges from the lip of a coiled mineral shell." },
  { kind: "angler", shape: "Lantern swimmer", note: "A small lantern hangs ahead of its broad head and serrated fins." },
  { kind: "bloom", shape: "Crown polyp", note: "Its core unfolds into overlapping petals, then retreats into an armored cup." },
  { kind: "walker", shape: "Glass walker", note: "Jointed legs carry a translucent shell along the seabed." },
  { kind: "kite", shape: "Twin-tail glider", note: "A pointed mantle bends in the current while two split tails steer." },
] as const;

export function anatomy(mint: string) {
  const genome = genomeForMint(mint);
  const genes = genome.match(/../g)!.map((byte) => Number.parseInt(byte, 16));
  const shape = forms[(genes[0] ^ genes[8]) % forms.length];
  return {
    ...shape, genome, version: ANATOMY_VERSION, seed: Number.parseInt(genome.slice(0, 8), 16),
    hue: genes[4] / 255 * 360, accent: 32 + genes[6] / 255 * 126,
    breadth: .75 + genes[1] / 255 * .47, length: .81 + genes[9] / 255 * .31,
    size: .73 + genes[2] / 255 * .45, appendages: 4 + (genes[7] % 6),
    opacity: .57 + genes[3] / 255 * .31,
    iridescent: (genes[12] & 15) === 0,
    temperament: (["Curious", "Drifting", "Quick", "Cautious"] as const)[genes[14] % 4],
  };
}

export type Anatomy = ReturnType<typeof anatomy>;

export function describe(mint: string) {
  const model = anatomy(mint);
  return { ...model, model, family: model.kind };
}

export type Encounter = ReturnType<typeof describe>;


export function sequence(seed: number) {
  let value = seed | 1;
  return () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 4294967296;
  };
}

export const horizontal = (profile: Anatomy) => !["bell", "bloom"].includes(profile.kind);
