import type { CSSProperties } from "react";
import {
  organismPhysiology,
  type HabitatObservation,
  type OrganismRenderModel,
} from "@spore/shared";
import { CreaturePortrait } from "../SeekerZeroHero";
import { creatureLayers } from "./creatureLayers";
import styles from "./livingPortrait.module.css";

export function LivingPortrait({
  model, label, observation, now, paused = false, imageSizes,
}: {
  model: OrganismRenderModel;
  label: string;
  observation: HabitatObservation | null;
  now: number;
  paused?: boolean;
  imageSizes?: string;
}) {
  const { family, motion } = model.phenotype;
  const anatomy = organismPhysiology({ family, genomePeriodMs: motion.periodMs, observation, now });
  const variables = {
    "--width": anatomy.expandX,
    "--height": anatomy.expandY,
    "--cycle": `${anatomy.periodMs}ms`,
    "--sample": `${anatomy.periodMs * -0.26}ms`,
    "--lag": `${anatomy.periodMs * -anatomy.lag}ms`,
    "--widen": 1 + anatomy.breathX,
    "--rise": 1 + anatomy.breathY,
    "--exhale-x": 1 - anatomy.breathX * 0.46,
    "--exhale-y": 1 - anatomy.breathY * 0.46,
    "--slide": `${anatomy.driftX * 1.15}%`,
    "--lift": `${-anatomy.driftY * 1.6}%`,
    "--turn": `${anatomy.rollDegrees}deg`,
    "--counterturn": `${anatomy.rollDegrees * -0.42}deg`,
    "--energy": anatomy.veinLight,
    "--core-exposure": anatomy.coreExposure,
    "--resting-energy": Math.max(0.70, anatomy.light * 0.90),
    "--tissue-move": 1 + anatomy.tissueOpacity * 0.16,
    "--tension": `${anatomy.tension * 0.68}deg`,
    "--pigment-angle": `${model.phenotype.pigment.hueShiftDeg * 0.7}deg`,
    "--pigment-saturation": model.phenotype.pigment.saturation,
  } as CSSProperties;
  return (
    <div className={styles.portrait} style={variables}
      data-tissue={anatomy.tissue} data-paused={paused ? "true" : undefined}>
      <CreaturePortrait
        label={label}
        model={model}
        layers={creatureLayers[family]}
        imageSizes={imageSizes}
        light={anatomy.light}
        surface={anatomy.veinLight}
      />
    </div>
  );
}
