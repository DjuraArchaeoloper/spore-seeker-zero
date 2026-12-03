import type { Habitat } from "../lib/ecosystem";

export const places = {
  shoals: {
    title: ["Hatchery", "Shoals"],
    story: "Along the waterline, newborn things stir in the amber light.",
    trail: "Among the young",
    light: "#e3f6a4",
  },
  reef: {
    title: ["Fossil", "Reef"],
    story: "Old shells cradle lives that have learned to move with the current.",
    trail: "In the old current",
    light: "#b8e9b2",
  },
  storm: {
    title: ["Storm", "Belt"],
    story: "Life rides the lightning where the wild currents meet.",
    trail: "Across the storm",
    light: "#ffc0cc",
  },
  deep: {
    title: ["The Quiet", "Deep"],
    story: "Far below the current, the smallest flicker can give a life away.",
    trail: "Below the current",
    light: "#bce7ff",
  },
} satisfies Record<Habitat, {
  title: [string, string]; story: string; trail: string; light: string;
}>;

export const habitatArt = (habitat: Habitat, variant?: "mobile" | "chart") =>
  `/habitats/${habitat}${variant ? "-" + variant : ""}.webp`;

let audio: AudioContext | undefined;
export function sound(cue: "approach" | "first" | "collected") {
  try {
    audio ??= new AudioContext();
    const context = audio;
    if (context.state === "suspended") void context.resume().catch(() => {});
    const notes = {
      approach: [196, 294],
      first: [261.63, 329.63, 392, 523.25, 659.25],
      collected: [392, 523.25],
    }[cue];
    const now = context.currentTime;
    notes.forEach((frequency, index) => {
      const start = now + index * .105;
      const end = start + .46;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.001, start);
      gain.gain.exponentialRampToValueAtTime(.055 / (1 + index * .12), start + .055);
      gain.gain.exponentialRampToValueAtTime(.001, end);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(end);
    });
  } catch {
    // Sound is optional on devices without Web Audio.
  }
}
