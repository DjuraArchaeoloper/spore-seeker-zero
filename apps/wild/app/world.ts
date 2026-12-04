import type { Habitat } from "../lib/ecosystem";

export const habitatTint = {
  shoals: "#ecf4a8",
  reef: "#c5f2d3",
  storm: "#ffd0e3",
  deep: "#bce7ff",
} satisfies Record<Habitat, string>;

export const habitatArt = (habitat: Habitat, variant?: "mobile" | "chart") =>
  `/habitats/${habitat}${variant ? "-" + variant : ""}.webp`;

let audio: AudioContext | undefined;
export function sound(cue: "approach" | "first" | "elusive" | "collected") {
  try {
    audio ??= new AudioContext();
    const context = audio;
    if (context.state === "suspended") void context.resume().catch(() => {});
    const notes = {
      approach: [196, 294],
      first: [196, 293.66, 392, 493.88, 587.33, 783.99],
      elusive: [220, 329.63, 415.30, 659.25],
      collected: [293.66, 440, 587.33],
    }[cue];
    const now = context.currentTime;
    notes.forEach((frequency, index) => {
      const start = now + index * .105;
      const end = start + (cue === "first" ? .82 : .54);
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
