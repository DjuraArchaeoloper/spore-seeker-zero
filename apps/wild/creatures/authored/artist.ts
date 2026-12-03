import type { Anatomy } from "../../app/dive/anatomy";
import { components } from "./components";
import { assembly, AUTHORED_VERSION, isAuthoredFamily, type Assembly, type Tier } from "./plan";

export { AUTHORED_VERSION, isAuthoredFamily };
export type Artist = typeof import("./artist");
type Context = CanvasRenderingContext2D;
type Point = [number, number];

const sprites = new Map<string, HTMLImageElement>();
let loading: Promise<void> | undefined;
const plates = new Map<string, HTMLCanvasElement>();
const blueprints = new Map<string, Assembly>();
const clamp = (value: number, start: number, end: number) => Math.max(start, Math.min(end, value));

export function preload() {
  return loading ??= Promise.all(Object.entries(components).map(async ([name, source]) => {
    const image = new Image();
    image.src = source.src;
    await image.decode();
    sprites.set(name, image);
  })).then(() => {}).catch((error) => {
    sprites.clear();
    loading = undefined;
    throw error;
  });
}

function plan(profile: Anatomy) {
  const cached = blueprints.get(profile.genome);
  if (cached) return cached;
  const chosen = assembly(profile);
  if (chosen) {
    if (blueprints.size >= 256) blueprints.delete(blueprints.keys().next().value!);
    blueprints.set(chosen.genome, chosen);
  }
  return chosen;
}

function aspect(name: string) {
  const part = sprites.get(name)!;
  return part.width / part.height;
}

function layer(ctx: Context, key: string, x: number, y: number, w: number, h: number,
  ax = .5, ay = .5, tilt = 0) {
  const part = sprites.get(key);
  if (!part) return;
  ctx.save();
  ctx.translate(x, y);
  if (tilt) ctx.rotate(tilt);
  ctx.drawImage(part, -w * ax, -h * ay, w, h);
  ctx.restore();
}

// Anchor values are measured in each cropped core's coordinate system.
const veilForms = [
  { width: 149, rim: .76, ribbons: 5, colors: [0, 0, 0, 3, 0], height: 114, accent: 0 },
  { width: 121, rim: .81, ribbons: 4, colors: [1, 3, 1, 1, 3], height: 103, accent: 0 },
  { width: 157, rim: .78, ribbons: 6, colors: [2, 0, 2, 2, 0, 2], height: 85, accent: 1 },
  { width: 140, rim: .79, ribbons: 6, colors: [2, 2, 3, 2, 3, 2], height: 104, accent: 0 },
  { width: 150, rim: .80, ribbons: 4, colors: [3, 0, 2, 3, 2], height: 98, accent: 1 },
  { width: 136, rim: .76, ribbons: 5, colors: [1, 3, 0, 3, 1], height: 86, accent: 0 },
] as const;

// Each slice samples authored tissue. The upper strip stays pinned to the hood and its lower strips
// lag behind it in phase. Overlap covers the seam as the ribbon bends.
function ribbon(ctx: Context, key: string, x: number, y: number, width: number,
  length: number, phase: number, fan: number, active: boolean, detail: number) {
  const asset = sprites.get(key);
  if (!asset) return;
  const source = asset.height / detail;
  const step = length / detail;
  const base = ctx.getTransform();
  const offset = (p: number) => Math.sin(p * 1.1) * fan
    + (active ? Math.sin(phase - p * 2.62) * p * p * 11 : 0);
  let dx = offset(0);
  for (let index = 0; index < detail; index++) {
    const next = offset((index + 1) / detail);
    const shear = (next - dx) / step;
    const left = x + dx - width / 2;
    const top = y + index * step;
    ctx.setTransform(base.a, base.b, base.c + base.a * shear, base.d + base.b * shear,
      base.e + base.a * left + base.c * top, base.f + base.b * left + base.d * top);
    ctx.drawImage(asset, 0, index * source, asset.width, source, 0, 0, width, step + .48);
    dx = next;
  }
  ctx.setTransform(base);
}

function medusa(ctx: Context, rig: Assembly, phase: number, active: boolean, tier: Tier) {
  const config = veilForms[rig.slot];
  const pulse = active ? Math.sin(phase * .91) : 0;
  const width = config.width * rig.span * (1 - pulse * .050);
  const height = clamp(width / aspect(rig.core), 49, 109) * (rig.slot === 0 ? .79 : 1) * (1 + pulse * .052);
  const y = -31 - Math.max(0, height - 65) * .17;
  const rim = y + height * (config.rim - .5);
  const sections = tier === "portrait" ? 12 : 7;
  for (let i = 0; i < config.ribbons; i++) {
    const u = i / (config.ribbons - 1) - .5;
    const length = config.height * rig.reach * (.70 + .28 * (1 - Math.abs(u)) + i % 3 * .055);
    const key = `bell-tendril-${config.colors[i]}`;
    const thickness = clamp(length * aspect(key), 13, 34) * (i % 3 === 1 ? 1.11 : .83);
    ribbon(ctx, key, u * (width * .72), rim - Math.abs(u) * 5, thickness, length, phase - i * .79, u * 34,
      active, sections);
  }
  if (rig.slot === 3 || rig.slot === 4) {
    const collar = config.accent ? "bell-frill" : "bell-collar";
    layer(ctx, collar, 0, rim - 1, width * .60, 23, .5, .28, pulse * .024);
  }
  layer(ctx, rig.core, 0, y, width, height);
}

const swimmers = [
  { w: 121, tail: [.91, .57], lure: [.56, .16], fin: [.76, .62], tailPart: 0, lurePart: 0, size: 50 },
  { w: 128, tail: [.94, .60], lure: [.54, .16], fin: [.76, .64], tailPart: 1, lurePart: 1, size: 47 },
  { w: 142, tail: [.95, .55], lure: [.51, .16], fin: [.76, .55], tailPart: 0, lurePart: 1, size: 40 },
  { w: 125, tail: [.93, .58], lure: [.54, .21], fin: [.72, .61], tailPart: 1, lurePart: 0, size: 52 },
  { w: 127, tail: [.91, .58], lure: [.48, .15], fin: [.75, .56], tailPart: 0, lurePart: 1, size: 51 },
  { w: 102, tail: [.91, .62], lure: [.57, .17], fin: [.72, .56], tailPart: 1, lurePart: 1, size: 54 },
] as const;

function angler(ctx: Context, rig: Assembly, phase: number, active: boolean) {
  const config = swimmers[rig.slot];
  const wave = active ? Math.sin(phase * 1.23) : 0;
  const width = config.w * rig.span;
  const height = clamp(width / aspect(rig.core), 55, 112);
  const x = -13;
  const y = 10;
  const onCore = (point: readonly [number, number]): Point => [
    x + (point[0] - .5) * width, y + (point[1] - .5) * height,
  ];
  const tail = `angler-tail-${config.tailPart}`;
  const lure = `angler-lure-${config.lurePart}`;
  const fin = `angler-dorsal-${config.tailPart}`;
  const finWidth = config.size * .79;
  const tailWidth = config.size * rig.reach;
  const lureWidth = (rig.slot === 0 ? 65 : 51) * rig.reach;
  layer(ctx, fin, x + width * .20, y - height * .35, finWidth, 34, .20, .77, -.71 + wave * .11);
  layer(ctx, lure, ...onCore(config.lure), lureWidth, clamp(lureWidth / aspect(lure), 33, 72), .81, .85,
    active ? Math.sin(phase * .68 + .75) * .18 : -.03);
  layer(ctx, rig.core, x, y, width, height);
  layer(ctx, tail, ...onCore(config.tail), tailWidth, clamp(tailWidth / aspect(tail), 24, 57), .12, .55, wave * .27);
  layer(ctx, fin, ...onCore(config.fin), finWidth * .96, finWidth * .65, .23, .41,
    .68 + (active ? Math.sin(phase * 1.47 - .9) * .25 : 0));
}

const kestrelHips = [[.17, .85], [.435, .80], [.75, .83]] as const;
const walkerForms = [
  { width: 116, legs: 3, hip: .81, length: 1.16, shell: 0, feelers: 1 },
  { width: 111, legs: 4, hip: .82, length: 1.15, shell: 1, feelers: 1 },
  { width: 137, legs: 3, hip: .76, length: .90, shell: 0, feelers: 1 },
  { width: 115, legs: 3, hip: .79, length: 1.08, shell: 0, feelers: 2 },
  { width: 122, legs: 3, hip: .75, length: 1.18, shell: 1, feelers: 0 },
  { width: 140, legs: 4, hip: .82, length: .85, shell: 1, feelers: 1 },
] as const;

function limb(ctx: Context, type: number, x: number, y: number, upper: number, lower: number,
  first: number, second: number, front: boolean) {
  const band = `walker-upper-${type}`;
  const claw = `walker-claw-${type}`;
  const line = upper * .74;
  const jointX = x + Math.cos(first) * line;
  const jointY = y + Math.sin(first) * line;
  layer(ctx, claw, jointX, jointY, lower, Math.min(front ? 22 : 17, lower / aspect(claw)), .12, .49, second);
  layer(ctx, band, x, y, upper, Math.min(front ? 24 : 18, upper / aspect(band)), .17, .52, first);
}

function walker(ctx: Context, rig: Assembly, phase: number, active: boolean) {
  const config = walkerForms[rig.slot];
  const w = config.width * rig.span;
  const h = clamp(w / aspect(rig.core), 48, 108);
  const y = -12;
  const hip = y + h * (config.hip - .5);
  for (let index = 0; index < config.legs; index++) {
    const u = index / (config.legs - 1);
    const step = active ? Math.sin(phase * 1.46 + index * 2.5) : 0;
    limb(ctx, config.shell, (-.24 + u * .55) * w, hip - 5 - u * 8,
      (30 + u * 13) * config.length, (42 - u * 9) * rig.reach, 2.77 - u * 2.6 + step * .16,
      1.98 - u * .81 - step * .19, false);
  }
  layer(ctx, rig.core, 0, y, w, h);
  for (let index = 0; index < config.legs; index++) {
    const u = index / (config.legs - 1);
    const step = active ? Math.sin(phase * 1.46 + index * 2.5 + Math.PI) : 0;
    const kick = active ? Math.max(0, Math.cos(phase * 1.46 + index * 2.5 + Math.PI)) * 2.1 : 0;
    const left = index === 0;
    const point = rig.slot === 0 ? kestrelHips[index] : [.19 + u * .59, config.hip + .028];
    const x = (point[0] - .5) * w;
    const rootAngle = left ? 2.71 : 1.47 - .93 * u;
    limb(ctx, rig.slot !== 0 && index === 1 && rig.contrast ? 1 - config.shell : config.shell,
      x, y + h * (point[1] - .5) - kick, (33 + u * 11) * config.length, (47 - u * 7) * rig.reach,
      rootAngle + step * .23, (left ? 1.77 : 1.52 - u * .27) - step * .26, true);
  }
  for (let i = 0; i < config.feelers; i++) {
    const key = `walker-feeler-${rig.slot === 0 ? 1 : i}`;
    layer(ctx, key, -w * (.29 - i * .07), y - h * (.09 + i * .21), 38, clamp(38 / aspect(key), 23, 45),
      .82, .81, active ? Math.sin(phase * .84 + i * 1.4) * .17 : 0);
  }
}

export function paint(ctx: Context, profile: Anatomy, point: Point, radius: number,
  heading: number, time: number, visibility: number, effort = 1, tier: Tier = "field", reduced = time === 0) {
  const rig = plan(profile);
  if (!rig || !sprites.has(rig.core)) return;
  const active = !reduced;
  const phase = rig.phase + time * (1.7 + effort * .7) * rig.rhythm;
  const sway = active ? Math.sin(phase * .5) : 0;
  const scale = radius / 110;
  const reverse = rig.family !== "bell" && heading > 0;
  ctx.save();
  ctx.translate(point[0], point[1] + sway * scale * 3);
  ctx.rotate(sway * (rig.family === "walker" ? .028 : .047));
  ctx.scale(reverse ? -scale : scale, scale);
  ctx.globalAlpha *= visibility;
  if (rig.family === "bell") medusa(ctx, rig, phase, active, tier);
  else if (rig.family === "angler") angler(ctx, rig, phase, active);
  else walker(ctx, rig, phase, active);
  ctx.restore();
}

export function still(profile: Anatomy) {
  const cached = plates.get(profile.genome);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 160;
  const ctx = canvas.getContext("2d");
  if (ctx) paint(ctx, profile, [80, 80], 70, -1, 0, 1, 1, "thumbnail", true);
  if (plates.size >= 96) plates.delete(plates.keys().next().value!);
  plates.set(profile.genome, canvas);
  return canvas;
}
