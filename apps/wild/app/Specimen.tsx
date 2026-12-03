import Image from "next/image";
import { createOrganismRenderModel, ORGANISM_RUNTIME_CANVAS, type CreatureFamily } from "@spore/shared";
import type { HabitatObservation } from "@spore/shared/habitat";
import { LivingPortrait } from "../../web/app/symbiosis/LivingPortrait";
import { creatureLayers } from "../../web/app/symbiosis/creatureLayers";
import { genomeForMint } from "../lib/species";
import type { CSSProperties } from "react";

const traits = {
  "astral-chrysalis": { shape: "Folded shell", note: "A luminous seam opens and closes along the shell." },
  "celestial-queen": { shape: "Veiled swimmer", note: "Its translucent mantle opens like a sail against the current." },
  "crystal-bloom": { shape: "Faceted shell", note: "Light fractures through the ridges of its shell as it turns." },
  "nebula-spine": { shape: "Spined drifter", note: "A ripple passes from the crown to the tip of its articulated spine." },
  "nova-urchin": { shape: "Radial colony", note: "Dozens of lit chambers pulse inside a single lattice." },
  "pearl-medusa": { shape: "Bell-shaped", note: "A soft bell contracts around a core of branching light." },
  "prism-spine": { shape: "Coiled swimmer", note: "Alternating bands flare as it uncoils into the current." },
  "ribbon-leviathan": { shape: "Ribbon swimmer", note: "It turns its entire body into a fin to glide through the dark." },
  "silk-ray": { shape: "Filament drifter", note: "A narrow membrane flickers as the trailing filament changes direction." },
  "void-drifter": { shape: "Tapered drifter", note: "Light travels through the layers of its tapered mantle." },
} satisfies Record<CreatureFamily, { shape: string; note: string }>;

export function describe(mint: string) {
  const genome = genomeForMint(mint);
  const model = createOrganismRenderModel(genome, ORGANISM_RUNTIME_CANVAS.width);
  const { family, pigment } = model.phenotype;
  const behavior = Number.parseInt(genome.slice(24, 26), 16);
  const temperament = ["Curious", "Skittish", "Serene", "Restless"][behavior % 4];
  return { model, family, pigment, temperament, drift: .75 + behavior / 255, ...traits[family] };
}

export type Encounter = ReturnType<typeof describe>;

export function Portrait({ encounter, label, observation = null }: {
  encounter: Encounter;
  label: string;
  observation?: HabitatObservation | null;
}) {
  return <div className="living-creature" data-temperament={encounter.temperament} style={{
    "--drift": encounter.drift,
    "--lineage-hue": `${encounter.pigment.hueShiftDeg * .85}deg`,
  } as CSSProperties}>
    <LivingPortrait model={encounter.model} observation={observation} now={observation ? Date.parse(observation.observedAt) : 0}
      label={label} imageSizes="(max-width: 720px) 80vw, (max-width: 1100px) 44vw, 570px" />
  </div>;
}

export function Thumbnail({ encounter, sizes = "96px" }: { encounter: Encounter; sizes?: string }) {
  const { body, membrane, motion, appendages, asymmetry } = encounter.model.phenotype;
  const layers = creatureLayers[encounter.family];
  const style = {
    "--thumbnail-hue": `${encounter.pigment.hueShiftDeg * 1.55}deg`,
    "--thumbnail-saturation": encounter.pigment.saturation,
    "--small-body-x": body.formScaleX * body.proportionScaleX,
    "--small-body-y": body.formScaleY * body.proportionScaleY,
    "--small-pose": `${motion.restPoseRotationDeg + asymmetry.sideRotationDeg}deg`,
    "--small-fin-x": membrane.primaryScaleX * appendages.finScaleXMul,
    "--small-fin-y": membrane.primaryScaleY * appendages.finScaleYMul,
    "--small-fin-opacity": membrane.opacity * appendages.finOpacityMul,
  } as CSSProperties;
  return <span className="thumbnail" aria-hidden="true" style={style}>
    <Image className="thumb-fins" src={layers.fins} sizes={sizes} alt="" draggable={false} />
    <Image className="thumb-body" src={layers.body} sizes={sizes} alt="" draggable={false} />
  </span>;
}
