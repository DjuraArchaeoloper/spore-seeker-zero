import type { CSSProperties } from "react";
import Image from "next/image";
import {
  createOrganismRenderModel,
  ORGANISM_RUNTIME_CANVAS,
  SEEKER_ZERO_GENOME,
  type OrganismRenderTransform,
  type OrganismRenderModel,
  type CreatureLayer,
  type SensoryNodeRenderPlan
} from "@spore/shared";
import { SEEKER_ZERO_CREATURE_WEB_ASSETS, type WebImageAsset } from "@spore/shared/web-assets";

const seekerZeroModel = createOrganismRenderModel(SEEKER_ZERO_GENOME, ORGANISM_RUNTIME_CANVAS.width);

export function SeekerZeroHero() {
  return (
    <figure className="seekerZeroFigure">
      <CreaturePortrait
        label="Seeker Zero, the first SPØR organism"
        model={seekerZeroModel}
        layers={SEEKER_ZERO_CREATURE_WEB_ASSETS.layers}
      />
      <figcaption>ORGANISM #000000</figcaption>
    </figure>
  );
}

export function CreaturePortrait({
  model, layers, label, light = 1, surface = 1, imageSizes,
}: {
  model: OrganismRenderModel;
  layers: Record<CreatureLayer, WebImageAsset>;
  label: string;
  light?: number;
  surface?: number;
  imageSizes?: string;
}) {
  const { plan } = model;
  return (
    <>
      <div className="organismLight" aria-hidden="true" style={{ opacity: light }} />
      <div className="organismComposite" role="img" aria-label={label}>
        <div className="organismBiology" style={{ transform: cssTransform(plan.biologicalTransform) }}>
          <CreatureImage
            asset={layers.glow}
            sizes={imageSizes}
            className="creatureLayer creatureGlow creatureHalo"
            style={{
              opacity: format(plan.haloOpacity),
              transform: cssTransform(plan.haloTransform)
            }}
          />
          <CreatureImage
            asset={layers.glow}
            sizes={imageSizes}
            className="creatureLayer creatureGlow"
            style={{
              opacity: format(Math.min(1, plan.glowOpacity * light)),
              transform: cssTransform(plan.glowTransform)
            }}
          />
          <div className="baseAnatomy" style={{ opacity: format(plan.baseAnatomyOpacity) }}>
            <CreatureImage
              asset={layers.fins}
              sizes={imageSizes}
              className="creatureLayer creatureMembrane"
              style={{ transform: cssTransform(plan.finTransform) }}
            />
            <CreatureImage
              asset={layers.fins}
              sizes={imageSizes}
              className="creatureLayer creatureMembrane finAccent"
              style={{
                opacity: format(plan.finAccentOpacity),
                transform: cssTransform([
                  ...plan.finTransform,
                  { scaleX: plan.finAccentScaleX },
                  { scaleY: plan.finAccentScaleY },
                  { rotate: plan.finAccentRotation }
                ])
              }}
            />
            <CreatureImage
              asset={layers.body}
              sizes={imageSizes}
              className="creatureLayer"
              style={{ transform: cssTransform(plan.bodyTransform) }}
            />
          </div>
          <CreatureImage
            asset={layers.tendrils}
            sizes={imageSizes}
            className="creatureLayer creatureTendrils"
            style={{
              opacity: format(plan.tendrilOpacity),
              transform: cssTransform(plan.tendrilTransform)
            }}
          />
          <CreatureImage
            asset={layers.core}
            sizes={imageSizes}
            className="creatureLayer creatureCore"
            style={{
              opacity: `calc(${format(plan.coreOpacity)} * var(--core-exposure, 1))`,
              transform: cssTransform(plan.coreTransform)
            }}
          />
          <SurfaceLayers plan={plan} asset={layers.surface} surface={surface} sizes={imageSizes} />
          <SensoryNodes nodes={plan.sensoryNodes} size={plan.size} color={model.colorPlan.nodeColor} />
          {model.showMoustache ? <Moustache plan={plan} /> : null}
        </div>
      </div>
    </>
  );
}

function SurfaceLayers({ plan, asset, surface, sizes }: {
  plan: OrganismRenderModel["plan"];
  asset: WebImageAsset;
  surface: number;
  sizes?: string;
}) {
  const internal = (
    <CreatureImage
      asset={asset}
      sizes={sizes}
      className="creatureLayer surfaceFilaments"
      style={{
        opacity: format(plan.internalFilamentOpacity),
        transform: cssTransform(plan.internalFilamentTransform)
      }}
    />
  );

  return (
    <>
      {internal}
      {plan.surfaceLayers.map((layer, index) => (
        <CreatureImage
          key={`surface-layer-${index}`}
          asset={asset}
          sizes={sizes}
          className="creatureLayer creatureSurface"
          style={{
            opacity: format(Math.min(1, layer.opacity * surface)),
            transform: cssTransform(layer.transform)
          }}
        />
      ))}
    </>
  );
}

function SensoryNodes({ nodes, size, color }: {
  nodes: SensoryNodeRenderPlan[];
  size: number;
  color: string;
}) {
  return (
    <div className="sensoryNodes" aria-hidden="true">
      {nodes.map((node, index) => {
        const radius = (node.radius / size) * 100;

        return (
          <span
            key={`sensory-node-${index}`}
            style={{
              "--node-color": color,
              "--node-opacity": format(node.opacity),
              "--node-size": `${format(radius * 2)}%`,
              left: `${format((node.x / size) * 100)}%`,
              top: `${format((node.y / size) * 100)}%`
            } as CSSProperties}
          />
        );
      })}
    </div>
  );
}

function Moustache({ plan }: { plan: OrganismRenderModel["plan"] }) {
  const { moustache } = SEEKER_ZERO_CREATURE_WEB_ASSETS;
  const width = plan.moustache.width;
  const height = width * (moustache.height / moustache.width);

  return (
    <CreatureImage
      asset={moustache}
      className="creatureMoustache"
      style={{
        height: `${format((height / plan.size) * 100)}%`,
        left: `${format(((plan.moustache.centerX - width * 0.5) / plan.size) * 100)}%`,
        opacity: "0.92",
        top: `${format(((plan.moustache.centerY - height * 0.5) / plan.size) * 100)}%`,
        transform: cssTransform([{ rotate: plan.moustache.rotation }]),
        width: `${format((width / plan.size) * 100)}%`
      }}
    />
  );
}

function CreatureImage({
  asset,
  className,
  sizes,
  style
}: {
  asset: WebImageAsset;
  className: string;
  sizes?: string;
  style?: CSSProperties;
}) {
  return (
    <Image
      alt=""
      aria-hidden="true"
      className={className}
      decoding="async"
      draggable={false}
      height={asset.height}
      src={asset}
      sizes={className === "creatureMoustache" ? "72px" : sizes ?? "(max-width: 752px) 100vw, 640px"}
      style={style}
      width={asset.width}
    />
  );
}

function cssTransform(transforms: OrganismRenderTransform[]) {
  return transforms.map(cssTransformPart).join(" ");
}

function cssTransformPart(transform: OrganismRenderTransform) {
  if ("translateX" in transform) {
    return `translateX(${format((transform.translateX / ORGANISM_RUNTIME_CANVAS.width) * 100)}%)`;
  }
  if ("translateY" in transform) {
    return `translateY(${format((transform.translateY / ORGANISM_RUNTIME_CANVAS.width) * 100)}%)`;
  }
  if ("scale" in transform) {
    return `scale(${format(transform.scale)})`;
  }
  if ("scaleX" in transform) {
    return `scaleX(${format(transform.scaleX)})`;
  }
  if ("scaleY" in transform) {
    return `scaleY(${format(transform.scaleY)})`;
  }

  return `rotate(${format((transform.rotate * 180) / Math.PI)}deg)`;
}

function format(value: number | string) {
  if (typeof value === "string") {
    return value;
  }

  if (Math.abs(value) < 0.000001) {
    return "0";
  }

  return Number(value.toFixed(5)).toString();
}
