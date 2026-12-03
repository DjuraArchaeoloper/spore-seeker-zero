import Image from "next/image";
import {
  createOrganismRenderModel, ORGANISM_RUNTIME_CANVAS, type CreatureFamily,
} from "@spore/shared";
import { LivingPortrait } from "../../web/app/symbiosis/LivingPortrait";
import { creatureLayers } from "../../web/app/symbiosis/creatureLayers";
import { genomeForMint, type Species } from "../lib/species";
import type { CSSProperties } from "react";

const traits = {
  "astral-chrysalis": { shape: "Folded shell", note: "A single luminous seam opens and closes along the shell." },
  "celestial-queen": { shape: "Veiled swimmer", note: "Its translucent mantle opens like a sail, then folds against the current." },
  "crystal-bloom": { shape: "Faceted shell", note: "Light fractures through the ridges of its shell as it turns." },
  "nebula-spine": { shape: "Spined drifter", note: "A ripple runs from the crown to the tip of its articulated spine." },
  "nova-urchin": { shape: "Radial colony", note: "Dozens of lit chambers pulse inside a single lattice." },
  "pearl-medusa": { shape: "Bell-shaped", note: "A soft bell contracts around a core of branching light." },
  "prism-spine": { shape: "Coiled swimmer", note: "Alternating bands flare as it uncoils into the current." },
  "ribbon-leviathan": { shape: "Ribbon swimmer", note: "It turns its entire body into a fin to glide through the dark." },
  "silk-ray": { shape: "Filament drifter", note: "A narrow membrane flickers as the trailing filament changes direction." },
  "void-drifter": { shape: "Tapered drifter", note: "Light chases itself through the layers of its tapered mantle." },
} satisfies Record<CreatureFamily, { shape: string; note: string }>;

export function describe(species: Species) {
  const model = createOrganismRenderModel(genomeForMint(species.mint), ORGANISM_RUNTIME_CANVAS.width);
  const { family, pigment } = model.phenotype;
  return { species, model, family, pigment, ...traits[family] };
}

export type Encounter = ReturnType<typeof describe>;

export function arrangeField(species: Species[]) {
  const remaining = species.map(describe);
  const encounters: Encounter[] = [];
  const first = remaining.findIndex(({ family }) => family === "celestial-queen" || family === "nova-urchin");
  if (first >= 0) encounters.push(...remaining.splice(first, 1));

  while (remaining.length) {
    const recent = encounters.slice(-2);
    const different = remaining.findIndex(({ family }) => recent.every((prior) => prior.family !== family));
    encounters.push(...remaining.splice(Math.max(0, different), 1));
  }
  return encounters;
}

export function Portrait({ encounter, revealed }: { encounter: Encounter; revealed: boolean }) {
  return <LivingPortrait model={encounter.model} observation={null} now={0}
    label={revealed ? `${encounter.species.name} organism` : "Unidentified alien organism"}
    imageSizes="(max-width: 700px) 78vw, (max-width: 1120px) 47vw, 510px" />;
}

export function Thumbnail({ encounter, sizes = "96px" }: { encounter: Encounter; sizes?: string }) {
  const style = {
    "--thumbnail-hue": `${encounter.pigment.hueShiftDeg * .7}deg`,
    "--thumbnail-saturation": encounter.pigment.saturation,
  } as CSSProperties;
  return <Image className="thumbnail" src={creatureLayers[encounter.family].body} sizes={sizes}
    alt="" draggable={false} style={style} />;
}
