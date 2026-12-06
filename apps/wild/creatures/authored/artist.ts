import type { Anatomy } from "@spore/shared/wild/anatomy";
import { assembly, AUTHORED_VERSION, type Assembly, type Tier } from "@spore/shared/wild/plan";
import { draws, motion, requiredCutouts, type CutoutSizes } from "@spore/shared/wild/rig";
import { retainCutouts, type Texture } from "./textures.ts";

/**
 * Web Canvas 2D adapter for the shared authored rig (packages/shared/src/wild/rig.ts). The rig decides every draw;
 * this file only loads cutouts and executes the list. test/parity.test.mjs proves the calls match the approved
 * renderer exactly.
 */
export { AUTHORED_VERSION, requiredCutouts };
type Context = CanvasRenderingContext2D;
type Point = [number, number];
export type CreatureArt = Assembly & { textures: ReadonlyMap<string, Texture> };

const measured = new WeakMap<ReadonlyMap<string, Texture>, CutoutSizes>();
function sizesOf(textures: ReadonlyMap<string, Texture>): CutoutSizes {
  let sizes = measured.get(textures);
  if (!sizes) {
    sizes = Object.fromEntries([...textures].map(([key, image]) => [key, [image.width, image.height] as const]));
    measured.set(textures, sizes);
  }
  return sizes;
}

export function acquireCreature(profile: Anatomy, tier: Tier) {
  const rig = assembly(profile);
  const lease = retainCutouts(requiredCutouts(rig), tier);
  return {
    ready: lease.ready.then((textures): CreatureArt => ({ ...rig, textures })),
    release: lease.release,
  };
}

export function paint(ctx: Context, rig: CreatureArt, point: Point, radius: number,
  heading: number, time: number, visibility: number, effort = 1, tier: Tier = "field", reduced = time === 0) {
  const pose = motion(rig, radius, heading, time, effort, reduced);
  ctx.save();
  ctx.translate(point[0], point[1] + pose.lift);
  ctx.rotate(pose.rotation);
  ctx.scale(pose.scaleX, pose.scale);
  ctx.globalAlpha *= visibility;
  const base = ctx.getTransform();
  for (const draw of draws(rig, sizesOf(rig.textures), pose.phase, pose.active, tier,
    { a: base.a, b: base.b, c: base.c, d: base.d, e: base.e, f: base.f })) {
    const image = rig.textures.get(draw.key)!;
    ctx.setTransform(...draw.m);
    if (draw.src) ctx.drawImage(image, ...draw.src, ...draw.dst);
    else ctx.drawImage(image, ...draw.dst);
  }
  ctx.restore();
}
