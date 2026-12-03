import type { Anatomy } from "../app/dive/anatomy";
import { blueprint, isAppendage, MENAGERIE_VERSION, type Blueprint, type Part } from "./model";
import { materialStamp, type Quality } from "./material";

export { MENAGERIE_VERSION, blueprint };

export type Point = [number, number];
export type Artist = typeof import("./menagerie");

type Layer = { part: Part; texture: HTMLCanvasElement; attached: boolean; children: Layer[] };
type Rig = { model: Blueprint; layers: Layer[]; bytes: number; fit: number };
const rigs = new Map<string, Rig>();
const resting = new Map<string, HTMLCanvasElement>();
const budget = 24 * 1024 * 1024;
let rigBytes = 0;

function brush(ctx: CanvasRenderingContext2D, layer: Layer, t: number, reduced: boolean,
  a: number, b: number, c: number, d: number, e: number, f: number) {
  const { part, texture, attached, children } = layer;
  const blend = Math.sin(t + part.phase);
  let turn = part.angle;
  let sy = 1;
  let sx = 1;
  let y = part.y;
  if (!reduced) switch (part.motion) {
    case "fin":
      turn += blend * part.travel;
      sy = .84 + .16 * Math.cos(t + part.phase);
      break;
    case "stride":
      turn += part.travel * blend;
      y += Math.max(0, Math.cos(t + part.phase)) * Math.abs(part.travel) * 10;
      break;
    case "curl":
    case "drift":
      turn += part.travel * blend;
      break;
    case "breath":
      sy += part.travel * blend;
      sx -= part.travel * blend * .57;
      break;
    case "blink":
      sy = Math.max(.13, 1 - Math.pow(Math.max(0, Math.cos(t * .25 + part.phase)), 38) * .91);
      break;
  }
  const cosine = Math.cos(turn);
  const sine = Math.sin(turn);
  if (part.flip) sy = -sy;
  const ax = (a * cosine + c * sine) * sx;
  const ay = (b * cosine + d * sine) * sx;
  const bx = (c * cosine - a * sine) * sy;
  const by = (d * cosine - b * sine) * sy;
  const dx = e + a * part.x + c * y;
  const dy = f + b * part.x + d * y;
  ctx.setTransform(ax, ay, bx, by, dx, dy);
  // Overlapping joints start under their parent. A narrow transparent bleed protects the bevel when scaled.
  const bleed = texture.width / (texture.width - 4);
  const w = part.w * bleed;
  const h = part.h * bleed;
  ctx.drawImage(texture, attached ? -w * .12 : -w * .5, -h * .5, w, h);
  for (const child of children) brush(ctx, child, t, reduced, ax, ay, bx, by, dx, dy);
}

// Bound the neutral pose over all joint transforms before applying a little room for the stroke.
function reach(layers: Layer[], a = 1, b = 0, c = 0, d = 1, e = 0, f = 0): number {
  let maximum = 0;
  for (const { part, attached, children } of layers) {
    const cosine = Math.cos(part.angle);
    const sine = Math.sin(part.angle);
    const flip = part.flip ? -1 : 1;
    const ax = a * cosine + c * sine;
    const ay = b * cosine + d * sine;
    const bx = (c * cosine - a * sine) * flip;
    const by = (d * cosine - b * sine) * flip;
    const dx = e + a * part.x + c * part.y;
    const dy = f + b * part.x + d * part.y;
    const center = attached ? part.w * .38 : 0;
    maximum = Math.max(maximum,
      Math.abs(dx + ax * center) + (Math.abs(ax) * part.w + Math.abs(bx) * part.h) / 2,
      Math.abs(dy + ay * center) + (Math.abs(ay) * part.w + Math.abs(by) * part.h) / 2,
      reach(children, ax, ay, bx, by, dx, dy));
  }
  return maximum;
}

function keyFor(profile: Anatomy, quality: Quality) {
  return MENAGERIE_VERSION + ":" + profile.genome + ":" + quality;
}

function prepare(profile: Anatomy, quality: Quality) {
  const key = keyFor(profile, quality);
  const existing = rigs.get(key);
  if (existing) {
    rigs.delete(key);
    rigs.set(key, existing);
    return existing;
  }
  const model = blueprint(profile);
  const textures = new Set<HTMLCanvasElement>();
  function warm(part: Part): Layer {
    const texture = materialStamp(model, part, quality);
    textures.add(texture);
    // Rings can serve as either a limb membrane or an organ. Lattice panels are attached.
    return { part, texture, attached: isAppendage(part.shape), children: part.children.map(warm) };
  }
  const layers = model.parts.map(warm);
  const bytes = [...textures].reduce((total, item) => total + item.width * item.height * 4, 0);
  const rig = { model, layers, bytes, fit: Math.min(model.scale, 99 / reach(layers)) };
  rigs.set(key, rig);
  rigBytes += bytes;
  while (rigBytes > budget && rigs.size > 1) {
    const oldest = rigs.entries().next().value!;
    rigs.delete(oldest[0]);
    rigBytes -= oldest[1].bytes;
  }
  return rig;
}

export function paint(ctx: CanvasRenderingContext2D, profile: Anatomy, point: Point,
  radius: number, heading: number, seconds: number, visibility: number, effort = 1, quality: Quality = "field", reduced = seconds === 0) {
  const { model, layers, fit } = prepare(profile, quality);
  const tempo = seconds * (1.85 + effort * .77) * model.cadence + model.phase;
  const rocking = reduced ? 0 : Math.sin(tempo * .48);
  const sideOn = profile.kind === "angler" || profile.kind === "shell" || profile.kind === "chain";
  const facing = sideOn && heading < 0 ? -1 : 1;
  const foreshorten = heading === 1 ? 1 : .85 + .15 * Math.min(1, Math.abs(heading) * 1.7);
  const scale = radius * .0094 * fit;
  ctx.save();
  ctx.translate(point[0], point[1] + rocking * radius * .035);
  ctx.rotate(rocking * (profile.kind === "walker" ? .033 : .075) * facing);
  ctx.scale(facing * scale * foreshorten, scale);
  ctx.globalAlpha *= visibility;
  const transform = ctx.getTransform();
  for (const layer of layers) brush(ctx, layer, tempo, reduced, transform.a, transform.b, transform.c, transform.d, transform.e, transform.f);
  ctx.restore();
}

export function still(profile: Anatomy, quality: Quality = "thumbnail") {
  const key = keyFor(profile, quality);
  const hit = resting.get(key);
  if (hit) {
    resting.delete(key);
    resting.set(key, hit);
    return hit;
  }
  const size = quality === "portrait" ? 416 : quality === "field" ? 272 : 160;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  paint(canvas.getContext("2d")!, profile, [size / 2, size / 2], size * .47, 1, 0, 1, 1, quality);
  resting.set(key, canvas);
  while (resting.size > 96) resting.delete(resting.keys().next().value!);
  return canvas;
}
