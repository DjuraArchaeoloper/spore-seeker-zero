import { type Anatomy, horizontal, sequence } from "./anatomy";

type Context = CanvasRenderingContext2D;
type Point = [number, number];
const CACHE_SIZE = 72;
const stamps = new Map<string, HTMLCanvasElement>();
const tint = (hue: number, luminance: number, opacity = 1) => `hsla(${hue}, 86%, ${luminance}%, ${opacity})`;
const TWO_PI = Math.PI * 2;

function ell(x: number, y: number, rx: number, ry: number, tilt = 0) {
  const path = new Path2D();
  path.ellipse(x, y, rx, ry, tilt, 0, TWO_PI);
  return path;
}

function vein(ctx: Context, path: Path2D, hue: number, width = 1.25, alpha = .65) {
  ctx.lineWidth = width;
  ctx.strokeStyle = tint(hue, 77, alpha);
  ctx.lineCap = "round";
  ctx.stroke(path);
}

function glass(ctx: Context, path: Path2D, hue: number, x: number, y: number, width: number, height: number, alpha: number, filigree = 7) {
  ctx.save();
  ctx.clip(path);
  const surface = ctx.createRadialGradient(x + width * .23, y - height * .42, 0, x, y + height * .25, width * 1.35 + height * .1);
  surface.addColorStop(0, tint(hue + 17, 91, alpha));
  surface.addColorStop(.19, tint(hue + 5, 62, alpha));
  surface.addColorStop(.48, tint(hue - 18, 29, alpha * .94));
  surface.addColorStop(.76, tint(hue + 42, 13, alpha * .66));
  surface.addColorStop(1, tint(hue + 38, 54, alpha));
  ctx.fillStyle = surface;
  ctx.fillRect(x - width * 2.4, y - height * 2.5, width * 4.8, height * 5);
  ctx.strokeStyle = tint(hue + 38, 82, alpha * .22);
  ctx.lineWidth = .62;
  for (let i = 0; i < filigree; i++) {
    const p = new Path2D();
    const offset = (i / Math.max(1, filigree - 1) - .5) * width * 1.9;
    p.moveTo(x + offset - width * .34, y + height);
    p.bezierCurveTo(x + offset - width * .19, y + height * .18, x + offset + width * .57, y - height * .28, x + offset, y - height);
    ctx.stroke(p);
  }
  const random = sequence((x * 347 + y * 251 + width * 233 + height * 863 + hue * 17) | 0);
  for (let i = 0; i < filigree * 3; i++) {
    ctx.fillStyle = tint(hue + random() * 65, 80 + random() * 18, .13 + random() * .49);
    ctx.fill(ell(x + (random() - .5) * width * 2.0, y + (random() - .5) * height * 2, .25 + random() * .7, .4 + random() * 1.1));
  }
  ctx.restore();
  vein(ctx, path, hue + 21, 1, .51 * alpha);
}

function pearl(ctx: Context, x: number, y: number, radius: number, hue: number, alpha = 1) {
  if (radius <= 0) return;
  const light = ctx.createRadialGradient(x - radius * .21, y - radius * .28, 0, x, y, radius);
  light.addColorStop(0, tint(hue + 13, 96, alpha));
  light.addColorStop(.28, tint(hue + 5, 79, alpha));
  light.addColorStop(.58, tint(hue, 53, alpha * .79));
  light.addColorStop(1, tint(hue - 12, 45, 0));
  ctx.fillStyle = light;
  ctx.fill(ell(x, y, radius, radius));
}

function eyes(ctx: Context, x: number, y: number, hue: number, wide = false) {
  for (const offset of wide ? [-8, 8] : [0]) {
    const pupil = ell(x, y + offset, 3.1, 2.85);
    ctx.fillStyle = "#07131d";
    ctx.fill(pupil);
    vein(ctx, pupil, hue + 28, .9, .93);
    pearl(ctx, x + .88, y + offset - .66, 1.3, hue + 10);
  }
}

function sail(ctx: Context, profile: Anatomy, kite: boolean) {
  const { hue, accent, breadth, length, opacity } = profile;
  const wing = (kite ? 71 : 83) * breadth;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    const membrane = new Path2D();
    membrane.moveTo(43, 0);
    membrane.bezierCurveTo(24, wing * .18, kite ? 13 : -8, wing * .78, kite ? -40 : -55, wing);
    membrane.bezierCurveTo(-34, wing * .59, -54, wing * .52, -65, wing * .38);
    membrane.bezierCurveTo(-49, wing * .31, -52, wing * .08, -42, 0);
    membrane.closePath();
    glass(ctx, membrane, hue + side * 14, -8, wing * .36, 53, wing * .55, opacity * .84, 15);
    for (let i = 0; i < profile.appendages + 3; i++) {
      const bend = (i + 1) / (profile.appendages + 4);
      const rib = new Path2D();
      rib.moveTo(30 - bend * 53, 3);
      rib.bezierCurveTo(19 - bend * 46, wing * bend * .33, -7 - bend * 36, wing * bend * .78, -52 - 5 * Math.sin(bend * 5), wing * bend);
      vein(ctx, rib, hue + accent * bend, .8, .65);
      if (i % 2 === 0) pearl(ctx, -32, wing * bend * .79, 2.2, hue + accent, .77);
    }
    ctx.restore();
  }
  const body = new Path2D();
  body.moveTo(62 * length, 0);
  body.bezierCurveTo(34, -19, 5, -13, -44, -6);
  body.quadraticCurveTo(-78, 0, -44, 6);
  body.bezierCurveTo(5, 13, 34, 19, 62 * length, 0);
  body.closePath();
  glass(ctx, body, hue + accent * .55, 5, 0, 53, 17, .94, 17);
  for (let i = 0; i < 7; i++) pearl(ctx, -28 + i * 11, 0, 3 + i * .45, hue + accent);
  eyes(ctx, 42 * length, 0, hue, true);
}

function bell(ctx: Context, profile: Anatomy) {
  const { hue, accent, breadth, opacity } = profile;
  const width = 60 * breadth;
  for (let i = 0; i < profile.appendages; i++) {
    const position = (i / (profile.appendages - 1) - .5) * width * 1.85;
    const tail = new Path2D();
    tail.moveTo(position, 19);
    tail.bezierCurveTo(position + 21, 42, position - 22, 64, position + Math.sin(i) * 23, 78 + Math.sin(i * 2) * 10);
    vein(ctx, tail, hue + accent * i / profile.appendages, 4, .2);
    vein(ctx, tail, hue + accent * i / profile.appendages, 1, .65);
    pearl(ctx, position * .94, 48 + (i % 3) * 8, 5, hue + accent, .8);
  }
  const hood = new Path2D();
  hood.moveTo(-width, 14);
  hood.bezierCurveTo(-width * .96, -44, -width * .48, -57, 0, -57);
  hood.bezierCurveTo(width * .48, -57, width * .96, -44, width, 14);
  hood.bezierCurveTo(width * .43, 33, -width * .55, 34, -width, 14);
  hood.closePath();
  glass(ctx, hood, hue, 0, -16, width, 40, opacity, 22);
  for (let i = 0; i < 14; i++) {
    const r = (i / 13 - .5) * 2;
    const canal = new Path2D();
    canal.moveTo(r * width, 17);
    canal.bezierCurveTo(r * width * .62, -12, r * width * .26, -14, r * width * .24, -51);
    vein(ctx, canal, hue + accent, 1.1, .58);
    pearl(ctx, r * width, 15 + 7 * (1 - Math.abs(r)), 4.7, hue + accent);
  }
  pearl(ctx, 0, -2, 30, hue + accent, .86);
  for (let i = 0; i < 5; i++) {
    const angle = i * TWO_PI / 5;
    pearl(ctx, Math.cos(angle) * 12, Math.sin(angle) * 8 - 1, 5.6, hue + accent + 21);
  }
}

function chain(ctx: Context, profile: Anatomy) {
  const { hue, accent, breadth, length } = profile;
  const count = profile.appendages + 7;
  for (let i = 0; i < count; i++) {
    const progress = i / (count - 1);
    const x = (-78 + progress * 145) * length;
    const y = Math.sin(progress * 5.3 + .8) * 29;
    const r = (5 + Math.pow(progress, .74) * 19) * breadth;
    const ax = i % 2 ? 1 : -1;
    const fin = new Path2D();
    fin.moveTo(x + r * .5, y);
    fin.quadraticCurveTo(x - r * .7, y + r * 1.7 * ax, x - r * 1.5, y + r * 1.6 * ax);
    fin.quadraticCurveTo(x - r * .8, y + r * .5, x, y);
    glass(ctx, fin, hue + accent, x - r * .4, y, r * 1.7, r * 2, .65, 5);
    glass(ctx, ell(x, y, r * .88, r * .79, -.45 + .8 * progress), hue + progress * accent, x, y, r, r, .9, 6);
    pearl(ctx, x + r * .19, y, r * .56, hue + accent * .75, .89);
    for (let j = 0; j < 3; j++) pearl(ctx, x - r * .1, y - r * .46 + j * r * .43, r * .14, hue + accent + 43, .86);
    if (i === count - 1) eyes(ctx, x + r * .49, y - r * .23, hue);
  }
}

function shell(ctx: Context, profile: Anatomy) {
  const { hue, accent, breadth, length } = profile;
  const radius = 62 * breadth;
  const mantle = new Path2D();
  mantle.moveTo(-62, 40);
  mantle.bezierCurveTo(-37, 11, 10, 5, 53, 9);
  mantle.quadraticCurveTo(83 * length, 13, 84 * length, 46);
  mantle.quadraticCurveTo(2, 59, -62, 40);
  glass(ctx, mantle, hue + accent, 19, 33, 64, 23, .84, 17);
  glass(ctx, ell(-9, -4, radius, radius * .89, -.19), hue, -12, -5, radius, radius, .95, 34);
  const spiral = new Path2D();
  for (let i = 0; i <= 105; i++) {
    const t = i / 105;
    const angle = t * 12.9 - .37;
    const r = radius * .91 * Math.pow(t, 1.65);
    const x = -13 + Math.cos(angle) * r;
    const y = -7 + Math.sin(angle) * r * .85;
    if (i === 0) spiral.moveTo(x, y);
    else spiral.lineTo(x, y);
    if (i % 9 === 0) pearl(ctx, x, y, 2.4 + t * 4.8, hue + accent, .8);
  }
  vein(ctx, spiral, hue + accent, 3.3, .74);
  vein(ctx, spiral, hue + accent + 16, .8, .85);
  for (let i = 0; i < profile.appendages; i++) {
    const t = i / profile.appendages;
    const feeler = new Path2D();
    feeler.moveTo(61, 26 + i * 2);
    feeler.quadraticCurveTo(91, 9 + i * 5, 92, 45 + i * 3);
    vein(ctx, feeler, hue + t * accent, 2, .69);
  }
  eyes(ctx, 68, 32, hue);
}

function angler(ctx: Context, profile: Anatomy) {
  const { hue, accent, breadth, length } = profile;
  const tail = new Path2D("M-32 -10 Q-67 -9 -81 -40 Q-75 -4 -88 34 Q-63 17 -32 13Z");
  glass(ctx, tail, hue + accent, -61, 1, 31, 33, .71, 11);
  ctx.save();
  ctx.scale(length, breadth);
  const body = new Path2D("M-56 0 C-44 -41 -12 -49 19 -43 C59 -42 72 -12 68 22 C56 43 13 42 -25 33 Q-44 23 -56 0Z");
  glass(ctx, body, hue, 16, -2, 64, 44, .93, 21);
  for (let i = 0; i < profile.appendages + 2; i++) {
    const x = -35 + i * 7;
    const ridge = new Path2D();
    ridge.moveTo(x - 6, -24 - i);
    ridge.lineTo(x - 3 + i * .9, -56 - 12 * Math.sin(i * .65));
    ridge.lineTo(x + 9, -31);
    ridge.closePath();
    glass(ctx, ridge, hue + accent * .65, x, -42, 13, 24, .7, 4);
  }
  const jaw = new Path2D("M16 18 Q49 26 65 9 Q58 27 42 35 Q20 34 16 18Z");
  ctx.fillStyle = "#080f19ba";
  ctx.fill(jaw);
  vein(ctx, jaw, hue + accent, .9, .71);
  for (let i = 0; i < 6; i++) {
    const p = new Path2D();
    p.moveTo(24 + i * 6, 21 - i * 1.5);
    p.lineTo(26 + i * 6, 25 - i * 1.5);
    vein(ctx, p, hue + 51, 1.5, .83);
  }
  const lure = new Path2D("M19 -35 Q43 -88 75 -57 Q90 -42 77 -36");
  vein(ctx, lure, hue + accent, 2.35, .83);
  pearl(ctx, 77, -36, 13, hue + accent + 15);
  eyes(ctx, 55, -6, hue + accent);
  pearl(ctx, 0, 12, 10, hue + accent, .81);
  ctx.restore();
}

function bloom(ctx: Context, profile: Anatomy) {
  const { hue, accent, breadth, length, opacity, appendages } = profile;
  const petals = appendages + 4;
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < petals; i++) {
      ctx.save();
      ctx.rotate(i / petals * TWO_PI + ring * Math.PI / petals);
      const tip = (ring ? 56 : 83) * length * (.87 + Math.sin(i * 3.7) * .11);
      const width = (ring ? 15 : 22) * breadth;
      const petal = new Path2D();
      petal.moveTo(0, 2);
      petal.bezierCurveTo(-width, -tip * .37, -width * .6, -tip * .79, 3, -tip);
      petal.bezierCurveTo(width * .9, -tip * .83, width * .78, -tip * .45, 0, 2);
      glass(ctx, petal, hue + (ring ? accent * .78 : i * 7), 1, -tip * .46, width, tip * .49, opacity, 9);
      const stem = new Path2D();
      stem.moveTo(1, -10);
      stem.quadraticCurveTo(8, -tip * .62, 3, -tip);
      vein(ctx, stem, hue + accent + i * 3, .9, .69);
      pearl(ctx, 3, -tip, ring ? 4 : 5.5, hue + accent, .78);
      ctx.restore();
    }
  }
  glass(ctx, ell(0, 0, 21, 21), hue + accent, 0, 0, 22, 22, .94, 15);
  pearl(ctx, 0, 0, 17, hue + accent + 12);
}

function walker(ctx: Context, profile: Anatomy) {
  const { hue, accent, breadth, length, appendages } = profile;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    for (let i = 0; i < Math.ceil(appendages / 2); i++) {
      const x = (-36 + i * 18) * length;
      const dy = 35 + Math.sin(i * .7 + .2) * 22;
      const leg = new Path2D();
      leg.moveTo(x, 17);
      leg.quadraticCurveTo(x - 4, dy * .8, x - 21, dy);
      leg.lineTo(x - 37, dy - 3);
      vein(ctx, leg, hue, 7, .83);
      vein(ctx, leg, hue + accent, 1.6, .91);
      pearl(ctx, x - 21, dy, 5.7, hue + accent);
    }
    const claw = new Path2D("M20 13 Q46 45 76 32 L82 20 Q67 26 59 20 Q77 16 85 7 Q66 4 59 9 Q42 13 37 5Z");
    glass(ctx, claw, hue + accent, 55, 18, 36, 26, .87, 9);
    ctx.restore();
  }
  const head = new Path2D();
  head.moveTo(-52 * length, 0);
  head.bezierCurveTo(-39, -33 * breadth, 21, -34 * breadth, 59, 0);
  head.bezierCurveTo(21, 34 * breadth, -39, 33 * breadth, -52 * length, 0);
  head.closePath();
  glass(ctx, head, hue, 0, 1, 57, 37, .95, 23);
  for (let i = 0; i < 6; i++) {
    const x = -34 + i * 13;
    glass(ctx, ell(x, 0, 8, 7 + i * 2.7, Math.PI * .07), hue + accent * i / 5, x, 0, 9, 22, .47, 4);
    pearl(ctx, x, 0, 5.7, hue + accent);
  }
  eyes(ctx, 49, 0, hue + accent, true);
}

function paintAnatomy(ctx: Context, profile: Anatomy) {
  switch (profile.kind) {
    case "ray": sail(ctx, profile, false); break;
    case "kite": sail(ctx, profile, true); break;
    case "bell": bell(ctx, profile); break;
    case "chain": chain(ctx, profile); break;
    case "shell": shell(ctx, profile); break;
    case "bloom": bloom(ctx, profile); break;
    case "angler": angler(ctx, profile); break;
    case "walker": walker(ctx, profile); break;
  }
  if (profile.iridescent) {
    ctx.save();
    const random = sequence(profile.seed ^ 72515);
    for (let i = 0; i < 14; i++) {
      const angle = i / 14 * TWO_PI;
      const r = 39 + random() * 33;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r * .8;
      pearl(ctx, x, y, 4 + random() * 6, profile.hue + i * 25, .86);
    }
    ctx.restore();
  }
}

export function sprite(profile: Anatomy) {
  const saved = stamps.get(profile.genome);
  if (saved) return saved;
  const image = document.createElement("canvas");
  image.width = 280;
  image.height = 280;
  const ctx = image.getContext("2d");
  if (!ctx) return image;
  ctx.translate(140, 140);
  ctx.scale(1.3, 1.3);
  paintAnatomy(ctx, profile);
  if (stamps.size >= CACHE_SIZE) stamps.delete(stamps.keys().next().value!);
  stamps.set(profile.genome, image);
  return image;
}

export function swimmer(ctx: Context, profile: Anatomy, stamp: HTMLCanvasElement, point: Point, radius: number, heading: number, time: number, visibility: number, effort = 1) {
  const { kind, hue, accent } = profile;
  const breath = Math.sin(time * (2.2 + effort * 1.6) + profile.seed % 222);
  const flip = horizontal(profile) && heading < 0 ? -1 : 1;
  const oscillation = kind === "walker" ? .033 : kind === "chain" ? .105 : kind === "bell" || kind === "ray" ? .12 : .05;
  ctx.save();
  ctx.translate(...point);
  ctx.rotate(breath * oscillation * flip);
  const turn = horizontal(profile) ? .71 + .29 * Math.min(1, Math.abs(heading) * 1.6) : 1;
  ctx.scale(flip * turn * (1 - breath * .035), 1 + breath * oscillation);
  ctx.globalAlpha *= visibility;
  const ribbon = kind === "ray" || kind === "kite" || kind === "bell";
  if (ribbon) {
    const count = kind === "kite" ? 2 : kind === "ray" ? 1 : Math.min(6, profile.appendages);
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * radius * .16;
      const flex = Math.sin(time * 2.7 + i * .81) * radius * .22;
      const path = new Path2D();
      if (kind === "bell") {
        path.moveTo(offset * 1.5, radius * .25);
        path.bezierCurveTo(offset + flex, radius * .57, offset * 1.6 - flex, radius * .86, offset * 1.8 + flex, radius * 1.08);
      } else {
        path.moveTo(-radius * .38, offset * .42);
        path.bezierCurveTo(-radius * .65, offset + flex, -radius * .82, offset * 2 - flex, -radius * 1.2, flex + offset * 1.6);
      }
      vein(ctx, path, hue + accent, Math.max(.8, radius * .024), .58);
    }
  }
  ctx.drawImage(stamp, -radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}
