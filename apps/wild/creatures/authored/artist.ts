import type { Anatomy } from "../../app/dive/anatomy";
import { assembly, AUTHORED_VERSION, type Assembly, type Tier } from "./plan.ts";
import { retainCutouts, type Texture } from "./textures.ts";
import { components } from "./components.ts";

export { AUTHORED_VERSION };
type Context = CanvasRenderingContext2D;
type Brush = { ctx: Context; base: DOMMatrix };
type Point = [number, number];
export type CreatureArt = Assembly & { textures: ReadonlyMap<string, Texture> };
const clamp = (value: number, start: number, end: number) => Math.max(start, Math.min(end, value));

function aspect(name: string) {
  const part = components[name];
  return part[2] / part[3];
}

function layer({ ctx, base }: Brush, rig: CreatureArt, key: string, x: number, y: number, w: number, h: number,
  ax = .5, ay = .5, tilt = 0, reflect = false) {
  const part = rig.textures.get(key);
  if (!part) return;
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const flip = reflect ? -1 : 1;
  ctx.setTransform((base.a * c + base.c * s) * flip, (base.b * c + base.d * s) * flip,
    base.c * c - base.a * s, base.d * c - base.b * s,
    base.e + base.a * x + base.c * y, base.f + base.b * x + base.d * y);
  ctx.drawImage(part, -w * ax, -h * ay, w, h);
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
function ribbon({ ctx, base }: Brush, rig: CreatureArt, key: string, x: number, y: number, width: number,
  length: number, phase: number, fan: number, active: boolean, detail: number) {
  const asset = rig.textures.get(key);
  if (!asset) return;
  const source = asset.height / detail;
  const step = length / detail;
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
}

function medusa(brush: Brush, rig: CreatureArt, phase: number, active: boolean, tier: Tier) {
  const config = veilForms[rig.slot];
  const pulse = active ? Math.sin(phase * .91) : 0;
  const width = config.width * rig.span * (1 - pulse * .050);
  const height = clamp(width / aspect(rig.core), 49, 109) * (rig.slot === 0 ? .79 : 1) * (1 + pulse * .052);
  const y = -31 - Math.max(0, height - 65) * .17;
  const rim = y + height * (config.rim - .5);
  const sections = tier === "portrait" ? 12 : tier === "economy" ? 4 : 7;
  for (let i = 0; i < config.ribbons; i++) {
    const u = i / (config.ribbons - 1) - .5;
    const length = config.height * rig.reach * (.70 + .28 * (1 - Math.abs(u)) + i % 3 * .055);
    const key = `bell-tendril-${config.colors[i]}`;
    const thickness = clamp(length * aspect(key), 13, 34) * (i % 3 === 1 ? 1.11 : .83);
    ribbon(brush, rig, key, u * (width * .72), rim - Math.abs(u) * 5, thickness, length, phase - i * .79, u * 34,
      active, sections);
  }
  if (rig.slot === 3 || rig.slot === 4) {
    const collar = config.accent ? "bell-frill" : "bell-collar";
    layer(brush, rig, collar, 0, rim - 1, width * .60, 23, .5, .28, pulse * .024);
  }
  layer(brush, rig, rig.core, 0, y, width, height);
}

const swimmers = [
  { w: 121, tail: [.91, .57], lure: [.56, .16], fin: [.76, .62], tailPart: 0, lurePart: 0, size: 50 },
  { w: 128, tail: [.94, .60], lure: [.54, .16], fin: [.76, .64], tailPart: 1, lurePart: 1, size: 47 },
  { w: 142, tail: [.95, .55], lure: [.51, .16], fin: [.76, .55], tailPart: 0, lurePart: 1, size: 40 },
  { w: 125, tail: [.93, .58], lure: [.54, .21], fin: [.72, .61], tailPart: 1, lurePart: 0, size: 52 },
  { w: 127, tail: [.91, .58], lure: [.48, .15], fin: [.75, .56], tailPart: 0, lurePart: 1, size: 51 },
  { w: 102, tail: [.91, .62], lure: [.57, .17], fin: [.72, .56], tailPart: 1, lurePart: 1, size: 54 },
] as const;

function angler(brush: Brush, rig: CreatureArt, phase: number, active: boolean) {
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
  layer(brush, rig, fin, x + width * .20, y - height * .35, finWidth, 34, .20, .77, -.71 + wave * .11);
  layer(brush, rig, lure, ...onCore(config.lure), lureWidth, clamp(lureWidth / aspect(lure), 33, 72), .81, .85,
    active ? Math.sin(phase * .68 + .75) * .18 : -.03);
  layer(brush, rig, rig.core, x, y, width, height);
  layer(brush, rig, tail, ...onCore(config.tail), tailWidth, clamp(tailWidth / aspect(tail), 24, 57), .12, .55, wave * .27);
  layer(brush, rig, fin, ...onCore(config.fin), finWidth * .96, finWidth * .65, .23, .41,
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

function limb(brush: Brush, rig: CreatureArt, type: number, x: number, y: number, upper: number, lower: number,
  first: number, second: number, front: boolean) {
  const band = `walker-upper-${type}`;
  const claw = `walker-claw-${type}`;
  const line = upper * .74;
  const jointX = x + Math.cos(first) * line;
  const jointY = y + Math.sin(first) * line;
  layer(brush, rig, claw, jointX, jointY, lower, Math.min(front ? 22 : 17, lower / aspect(claw)), .12, .49, second);
  layer(brush, rig, band, x, y, upper, Math.min(front ? 24 : 18, upper / aspect(band)), .17, .52, first);
}

function walker(brush: Brush, rig: CreatureArt, phase: number, active: boolean) {
  const config = walkerForms[rig.slot];
  const w = config.width * rig.span;
  const h = clamp(w / aspect(rig.core), 48, 108);
  const y = -12;
  const hip = y + h * (config.hip - .5);
  for (let index = 0; index < config.legs; index++) {
    const u = index / (config.legs - 1);
    const step = active ? Math.sin(phase * 1.46 + index * 2.5) : 0;
    limb(brush, rig, config.shell, (-.24 + u * .55) * w, hip - 5 - u * 8,
      (30 + u * 13) * config.length, (42 - u * 9) * rig.reach, 2.77 - u * 2.6 + step * .16,
      1.98 - u * .81 - step * .19, false);
  }
  layer(brush, rig, rig.core, 0, y, w, h);
  for (let index = 0; index < config.legs; index++) {
    const u = index / (config.legs - 1);
    const step = active ? Math.sin(phase * 1.46 + index * 2.5 + Math.PI) : 0;
    const kick = active ? Math.max(0, Math.cos(phase * 1.46 + index * 2.5 + Math.PI)) * 2.1 : 0;
    const left = index === 0;
    const point = rig.slot === 0 ? kestrelHips[index] : [.19 + u * .59, config.hip + .028];
    const x = (point[0] - .5) * w;
    const rootAngle = left ? 2.71 : 1.47 - .93 * u;
    limb(brush, rig, rig.slot !== 0 && index === 1 && rig.contrast ? 1 - config.shell : config.shell,
      x, y + h * (point[1] - .5) - kick, (33 + u * 11) * config.length, (47 - u * 7) * rig.reach,
      rootAngle + step * .23, (left ? 1.77 : 1.52 - u * .27) - step * .26, true);
  }
  for (let i = 0; i < config.feelers; i++) {
    const key = `walker-feeler-${rig.slot === 0 ? 1 : i}`;
    layer(brush, rig, key, -w * (.29 - i * .07), y - h * (.09 + i * .21), 38, clamp(38 / aspect(key), 23, 45),
      .82, .81, active ? Math.sin(phase * .84 + i * 1.4) * .17 : 0);
  }
}


const sailRays = [
  { core: 48, wing: 89, membrane: 0, tilt: -.10, tail: 0, length: 87 },
  { core: 57, wing: 77, membrane: 1, tilt: .34, tail: 1, length: 68 },
  { core: 53, wing: 91, membrane: 2, tilt: -.35, tail: 0, length: 73 },
  { core: 61, wing: 67, membrane: 0, tilt: .17, tail: 0, length: 95 },
  { core: 76, wing: 74, membrane: 1, tilt: -.22, tail: 1, length: 81 },
  { core: 63, wing: 95, membrane: 3, tilt: -.04, tail: 0, length: 55 },
] as const;

function ray(brush: Brush, rig: CreatureArt, phase: number, active: boolean, tier: Tier) {
  const form = sailRays[rig.slot];
  const beat = active ? Math.sin(phase) : 0;
  const length = form.length * rig.reach;
  const tail = `ray-tail-${form.tail}`;
  const wing = `ray-wing-${form.membrane}`;
  const wide = form.wing * rig.span;
  const height = clamp(wide / aspect(wing), 45, 86);
  const crownHeight = clamp(form.core / aspect(rig.core), 60, 91);
  ribbon(brush, rig, tail, 0, -15 + crownHeight * .39, length * aspect(tail) * .78, length, phase - .5, 5, active,
    tier === "portrait" ? 10 : tier === "economy" ? 4 : 6);
  for (const sign of [-1, 1]) {
    const twist = active ? Math.sin(phase + sign * .43) : 0;
    layer(brush, rig, wing, sign * 9, -4 + twist * 2, wide * (.97 + twist * .04),
      height * (1 + beat * .06), .09, .56, sign * (form.tilt + twist * .15), sign < 0);
  }
  layer(brush, rig, rig.core, 0, -15, form.core * rig.span, crownHeight);
}

const colonies = [
  { head: 58, links: 6, sizes: [0, 0, 2] as const, sweep: -.09, hook: .52, tail: 0 },
  { head: 53, links: 4, sizes: [1, 0, 1] as const, sweep: -.65, hook: .35, tail: 0 },
  { head: 62, links: 5, sizes: [3, 3, 2] as const, sweep: .08, hook: -.23, tail: 0 },
  { head: 57, links: 6, sizes: [2, 1, 2] as const, sweep: .63, hook: -.44, tail: 1 },
  { head: 50, links: 4, sizes: [0, 2, 0] as const, sweep: -.33, hook: .17, tail: 1 },
  { head: 66, links: 5, sizes: [3, 0, 3] as const, sweep: -.14, hook: .5, tail: 1 },
] as const;

function colony(brush: Brush, rig: CreatureArt, phase: number, active: boolean) {
  const form = colonies[rig.slot];
  const links = form.links;
  const headTilt = active ? Math.sin(phase * .68) * .13 : 0;
  const headX = rig.slot === 0 ? -54 : -63;
  const headY = rig.slot === 0 ? -37 : -20 + form.sweep * 14;
  let x = headX + 23;
  let y = headY + 1;
  let angle = form.sweep;
  // Work from the head down the skeleton. Each collar overlays the preceding one.
  for (let index = 0; index < links; index++) {
    const key = `chain-link-${form.sizes[index === 0 ? 0 : 1 + ((rig.pattern + index) & 1)]}`;
    const u = index / links;
    angle = form.sweep + form.hook * index + (active ? Math.sin(phase - index * .65) * (.21 + u * .23) : 0);
    const width = (31 - 5 * u) * rig.reach;
    const height = clamp(width / aspect(key), 17, 34) * rig.span;
    layer(brush, rig, key, x, y, width + 3, height, .10, .51, angle);
    x += Math.cos(angle) * width * .78;
    y += Math.sin(angle) * width * .78;
  }
  const tail = `chain-tail-${form.tail}`;
  layer(brush, rig, tail, x, y, 45 * rig.reach, 31, .12, .50, angle + (active ? Math.sin(phase * 1.19 - 1.7) * .37 : 0));
  layer(brush, rig, rig.core, headX, headY, form.head * rig.span,
    clamp(form.head / aspect(rig.core), 40, 66), .52, .49, headTilt);
}

const crawlers = [
  { width: 116, mantle: 0, arms: 5, armsArt: [0, 0, 1] as const, shellY: -4, lean: -.08 },
  { width: 102, mantle: 0, arms: 4, armsArt: [0, 2, 0] as const, shellY: -11, lean: -.18 },
  { width: 112, mantle: 0, arms: 6, armsArt: [0, 2, 3] as const, shellY: -17, lean: -.25 },
  { width: 119, mantle: 1, arms: 6, armsArt: [2, 1, 2] as const, shellY: -13, lean: .09 },
  { width: 106, mantle: 1, arms: 5, armsArt: [1, 2, 3] as const, shellY: -22, lean: -.24 },
  { width: 130, mantle: 1, arms: 4, armsArt: [3, 1, 3] as const, shellY: -9, lean: .12 },
] as const;

function crawler(brush: Brush, rig: CreatureArt, phase: number, active: boolean) {
  const form = crawlers[rig.slot];
  const head = active ? Math.sin(phase * .87) : 0;
  const mouth = 24 + head * 2;
  const shellWidth = form.width * rig.span;
  for (let index = 0; index < form.arms; index++) {
    const angle = .03 + index * 1.50 / (form.arms - 1);
    const move = active ? Math.sin(phase * .82 - index * .8) * .23 : 0;
    const key = `shell-arm-${form.armsArt[index === 0 ? 0 : 1 + ((rig.pattern + index) & 1)]}`;
    const length = (57 - index * 2.1 + (index % 2) * 10) * rig.reach;
    layer(brush, rig, key, mouth + (index < 2 ? 11 : -2), 22 + index * 2.7,
      length, clamp(length / aspect(key), 16, 34), .08, .42, angle + move);
  }
  const mantle = `shell-mantle-${form.mantle}`;
  layer(brush, rig, mantle, mouth, 7 + head * 3, 60, clamp(60 / aspect(mantle), 55, 83), .41, .52, head * .09);
  layer(brush, rig, rig.core, -28, form.shellY, shellWidth, clamp(shellWidth / aspect(rig.core), 71, 124),
    .5, .52, form.lean + head * .033);
}

const polypForms = [
  { petals: 6, tone: 0, accent: 0, spread: 72, core: 73, yaw: -.07 },
  { petals: 5, tone: 1, accent: 1, spread: 79, core: 66, yaw: .18 },
  { petals: 7, tone: 2, accent: 0, spread: 63, core: 73, yaw: .31 },
  { petals: 5, tone: 2, accent: 1, spread: 77, core: 68, yaw: -.2 },
  { petals: 8, tone: 3, accent: 1, spread: 65, core: 64, yaw: .11 },
  { petals: 6, tone: 2, accent: 0, spread: 72, core: 81, yaw: .46 },
] as const;

function polyp(brush: Brush, rig: CreatureArt, phase: number, active: boolean) {
  const form = polypForms[rig.slot];
  const petal = `bloom-petal-${form.tone}`;
  const accent = `bloom-stamen-${form.accent}`;
  const beat = active ? Math.sin(phase * .65) : 0;
  const petals = { ctx: brush.ctx, base: brush.base.translate(0, -4).scale(1, .9) };
  for (let i = 0; i < form.petals; i++) {
    const angle = -Math.PI / 2 + i * 2 * Math.PI / form.petals + form.yaw;
    const tilt = active ? Math.sin(phase - i * .83) * .18 : 0;
    const width = form.spread * rig.reach * (i % 2 ? .94 : 1.06);
    layer(petals, rig, petal, Math.cos(angle) * (14 + beat * 3), Math.sin(angle) * 15,
      width, clamp(width / aspect(petal), 30, 61) * rig.span,
      .14, .52, angle + tilt, false);
    if (i % 2 === (rig.pattern & 1)) {
      layer(petals, rig, accent, Math.cos(angle + .32) * 20, Math.sin(angle + .32) * 16,
        width * .59, width * .35, .17, .55, angle + tilt * 1.75 + .19);
    }
  }
  const core = form.core * rig.span;
  layer(brush, rig, rig.core, 0, 10, core * (1 - beat * .04), clamp(core / aspect(rig.core), 55, 84),
    .5, .51, beat * .035);
}

const gliders = [
  { core: 122, sail: 0, rib: 1, tail: 0, span: 71, pitch: -1.08, reach: 88 },
  { core: 117, sail: 2, rib: 3, tail: 1, span: 66, pitch: -1.30, reach: 81 },
  { core: 111, sail: 3, rib: 1, tail: 1, span: 80, pitch: -1.43, reach: 91 },
  { core: 126, sail: 0, rib: 3, tail: 0, span: 60, pitch: -.93, reach: 84 },
  { core: 121, sail: 2, rib: 0, tail: 1, span: 75, pitch: -1.28, reach: 68 },
  { core: 110, sail: 3, rib: 2, tail: 1, span: 73, pitch: -1.58, reach: 90 },
] as const;

function kite(brush: Brush, rig: CreatureArt, phase: number, active: boolean) {
  const form = gliders[rig.slot];
  const wave = active ? Math.sin(phase) : 0;
  const sail = `kite-sail-${form.sail}`;
  const rib = `kite-sail-${form.rib}`;
  const tail = `kite-tail-${form.tail}`;
  const span = form.span * rig.span;
  const length = form.reach * rig.reach;
  layer(brush, rig, sail, -11, -6, span, clamp(span / aspect(sail), 38, 72), .09, .52, form.pitch + wave * .18);
  layer(brush, rig, rib, -2, 6, span * .93, clamp(span / aspect(rib), 31, 65),
    .09, .49, .67 - wave * .19);
  layer(brush, rig, tail, 28, 8, length, clamp(length / aspect(tail), 22, 58),
    .14, .48, .55 + (active ? Math.sin(phase * .9 + .8) * .22 : 0));
  layer(brush, rig, rig.core, -28, 0, form.core, clamp(form.core / aspect(rig.core), 31, 76),
    .5, .5, wave * .045);
}

export function requiredCutouts(rig: Assembly): string[] {
  let parts: string[];
  switch (rig.family) {
    case "bell": {
      const form = veilForms[rig.slot];
      parts = form.colors.slice(0, form.ribbons).map((color) => `bell-tendril-${color}`);
      if (rig.slot === 3 || rig.slot === 4) parts.push(form.accent ? "bell-frill" : "bell-collar");
      break;
    }
    case "angler": {
      const form = swimmers[rig.slot];
      parts = [`angler-tail-${form.tailPart}`, `angler-lure-${form.lurePart}`, `angler-dorsal-${form.tailPart}`];
      break;
    }
    case "walker": {
      const form = walkerForms[rig.slot];
      const shells = rig.slot !== 0 && rig.contrast ? [0, 1] : [form.shell];
      parts = shells.flatMap((index) => [`walker-upper-${index}`, `walker-claw-${index}`]);
      for (let i = 0; i < form.feelers; i++) parts.push(`walker-feeler-${rig.slot === 0 ? 1 : i}`);
      break;
    }
    case "ray": {
      const form = sailRays[rig.slot];
      parts = [`ray-wing-${form.membrane}`, `ray-tail-${form.tail}`];
      break;
    }
    case "chain": {
      const form = colonies[rig.slot];
      parts = [...form.sizes.map((i) => `chain-link-${i}`), `chain-tail-${form.tail}`];
      break;
    }
    case "shell": {
      const form = crawlers[rig.slot];
      parts = [`shell-mantle-${form.mantle}`, ...form.armsArt.map((i) => `shell-arm-${i}`)];
      break;
    }
    case "bloom": {
      const form = polypForms[rig.slot];
      parts = [`bloom-petal-${form.tone}`, `bloom-stamen-${form.accent}`];
      break;
    }
    case "kite": {
      const form = gliders[rig.slot];
      parts = [`kite-sail-${form.sail}`, `kite-sail-${form.rib}`, `kite-tail-${form.tail}`];
      break;
    }
  }
  return [...new Set([rig.core, ...parts])];
}

export function acquireCreature(profile: Anatomy, tier: Tier) {
  const rig = assembly(profile);
  const lease = retainCutouts(requiredCutouts(rig), tier);
  return {
    ready: lease.ready.then((textures): CreatureArt => ({ ...rig, textures })),
    release: lease.release,
  };
}

const painters = { bell: medusa, angler, walker, ray, chain: colony, shell: crawler, bloom: polyp, kite };

export function paint(ctx: Context, rig: CreatureArt, point: Point, radius: number,
  heading: number, time: number, visibility: number, effort = 1, tier: Tier = "field", reduced = time === 0) {
  const active = !reduced;
  const phase = rig.phase + time * (1.7 + effort * .7) * rig.rhythm;
  const sway = active ? Math.sin(phase * .5) : 0;
  const scale = radius / 110;
  const family = rig.family;
  const reverse = mirrored(family, heading);
  ctx.save();
  ctx.translate(point[0], point[1] + sway * scale * 3);
  ctx.rotate(sway * (family === "walker" ? .028 : .047));
  ctx.scale(reverse ? -scale : scale, scale);
  ctx.globalAlpha *= visibility;
  painters[family]({ ctx, base: ctx.getTransform() }, rig, phase, active, tier);
  ctx.restore();
}

function mirrored(family: Assembly["family"], heading: number) {
  return family === "shell" ? heading < 0
    : (family === "angler" || family === "walker" || family === "chain" || family === "kite") && heading > 0;
}
