import type { Habitat } from "../../lib/ecosystem";
import { paint, type CreatureArt } from "../../creatures/authored/artist";
import { clamp } from "./current";

const lighting = {
  shoals: { source: [.82, .16], rim: "#fff0cb", water: "#4baaa0", shade: "#163532" },
  reef: { source: [.26, .13], rim: "#ffd4cc", water: "#a04c67", shade: "#351424" },
  storm: { source: [.83, .13], rim: "#ead3ff", water: "#776ea7", shade: "#241c46" },
  deep: { source: [.84, .12], rim: "#b8ecff", water: "#2d76a8", shade: "#081d36" },
} satisfies Record<Habitat, { source: [number, number]; rim: string; water: string; shade: string }>;

type Specimen = {
  art: CreatureArt;
  x: number;
  y: number;
  radius: number;
  heading: number;
  time: number;
  visibility: number;
  effort: number;
  tier: NonNullable<Parameters<typeof paint>[8]>;
  still: boolean;
  focus: number;
  distance: number;
};

export function createWaterLight(habitat: Habitat) {
  const profile = lighting[habitat];
  const shadow = document.createElement("canvas");
  shadow.width = shadow.height = 32;
  const contact = shadow.getContext("2d");
  if (contact) {
    const ink = contact.createRadialGradient(16, 16, 1, 16, 16, 16);
    ink.addColorStop(0, profile.shade);
    ink.addColorStop(.52, profile.shade + "9d");
    ink.addColorStop(1, profile.shade + "00");
    contact.fillStyle = ink;
    contact.fillRect(0, 0, 32, 32);
  }

  let lastWidth = 0;
  let lastHeight = 0;
  let gradient: CanvasGradient | undefined;

  function draw(ctx: CanvasRenderingContext2D, width: number, height: number, item: Specimen) {
    const { art, x, y, radius, heading, time, visibility, effort, tier, still, focus, distance } = item;
    const light = clamp(1 - Math.hypot(x / width - profile.source[0], y / height - profile.source[1]) * 1.15);
    const floor = art.family === "walker" || art.family === "shell";
    if (floor && contact && y / height > .61) {
      const reach = radius * 1.36;
      const ground = clamp(y / height, .67, .86) * height;
      ctx.globalAlpha = visibility * .49 * clamp((y / height - .59) * 8);
      ctx.drawImage(shadow, x - reach * .64, ground + radius * .35, reach * 1.45, reach * .27);
      ctx.globalAlpha = 1;
    }

    const depth = (distance * .14 + (1 - light) * .14) * (1 - focus);
    paint(ctx, art, [x, y], radius, heading, time, visibility * (1 - depth), effort, tier, still);
  }

  function wash(ctx: CanvasRenderingContext2D, width: number, height: number) {
    if (!gradient || lastWidth !== width || lastHeight !== height) {
      lastWidth = width;
      lastHeight = height;
      const [x, y] = profile.source;
      gradient = ctx.createLinearGradient(x * width, y * height, (1 - x) * width, height);
      gradient.addColorStop(0, profile.rim + "53");
      gradient.addColorStop(.39, profile.rim + "0c");
      gradient.addColorStop(.60, profile.water + "26");
      gradient.addColorStop(1, profile.shade + "71");
    }
    // One scene pass shades already painted pixels without filling the clear water.
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  return { draw, wash };
}
