// A Canvas 2D stand-in that records every transform and image draw. Used to prove that a renderer refactor issues
// exactly the same calls, in the same order, with the same numbers, as the approved authored renderer.

class Matrix {
  constructor(a = 1, b = 0, c = 0, d = 1, e = 0, f = 0) { Object.assign(this, { a, b, c, d, e, f }); }
  translate(x, y) {
    return new Matrix(this.a, this.b, this.c, this.d, this.a * x + this.c * y + this.e, this.b * x + this.d * y + this.f);
  }
  scale(x, y = x) { return new Matrix(this.a * x, this.b * x, this.c * y, this.d * y, this.e, this.f); }
}

export function recordingContext(scale = 1) {
  const calls = [];
  const stack = [];
  let m = new Matrix(scale, 0, 0, scale, 0, 0);
  let alpha = 1;
  const round = (value) => typeof value === "number" ? Number(value.toPrecision(15)) : value;
  const ctx = {
    calls,
    get globalAlpha() { return alpha; },
    set globalAlpha(value) { alpha = value; calls.push(["alpha", round(value)]); },
    save() { stack.push([m, alpha]); },
    restore() { [m, alpha] = stack.pop(); },
    translate(x, y) { m = m.translate(x, y); },
    rotate(angle) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      m = new Matrix(m.a * cos + m.c * sin, m.b * cos + m.d * sin, m.c * cos - m.a * sin, m.d * cos - m.b * sin, m.e, m.f);
    },
    scale(x, y) { m = m.scale(x, y); },
    getTransform() { return new Matrix(m.a, m.b, m.c, m.d, m.e, m.f); },
    setTransform(a, b, c, d, e, f) {
      m = new Matrix(a, b, c, d, e, f);
      calls.push(["transform", ...[a, b, c, d, e, f].map(round)]);
    },
    drawImage(image, ...args) { calls.push(["image", image.name, ...args.map(round)]); },
  };
  return ctx;
}

/** Stand-in decoded cutouts with the real dimensions of each tier (compact cores cap at 240 px, parts at 184 px). */
export function fakeTextures(components, names, tier) {
  return new Map(names.map((name) => {
    const [, , width, height] = components[name];
    const cap = name.includes("-core-") ? 240 : 184;
    const ratio = tier === "portrait" ? 1 : Math.min(1, cap / Math.max(width, height));
    return [name, { name, width: Math.round(width * ratio), height: Math.round(height * ratio) }];
  }));
}

/** 24 real Solana mints from the authored atlas: the first three of every body family. */
export function parityMints(subjects, anatomy) {
  const byFamily = new Map();
  for (const { mint } of subjects) {
    const kind = anatomy(mint).kind;
    const list = byFamily.get(kind) ?? [];
    if (list.length < 3) list.push(mint);
    byFamily.set(kind, list);
  }
  return [...byFamily.values()].flat();
}

export const POSES = [
  { time: 0, heading: 1, effort: 1, tier: "field" },
  { time: 1.37, heading: -1, effort: 1, tier: "field" },
  { time: 5.2, heading: .4, effort: .4, tier: "economy" },
  { time: 2.75, heading: 1, effort: 1.6, tier: "portrait" },
];

export function record(paint, rig, pose) {
  const ctx = recordingContext(2);
  paint(ctx, rig, [180, 140], 96, pose.heading, pose.time, .9, pose.effort, pose.tier);
  return ctx.calls;
}
