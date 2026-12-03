import { contours, type Blueprint, type Part, type Shape, type Surface } from "./model";

export type Quality = "thumbnail" | "field" | "portrait";
const resolution: Record<Quality, number> = { thumbnail: 32, field: 56, portrait: 112 };
const ORTHOGONAL = 1;
const DIAGONAL = Math.SQRT2;

type Material = {
  saturation: number; base: number; specular: number; translucence: number; roughness: number; relief: number;
};
const materials: Record<Surface, Material> = {
  chitin: { saturation: .53, base: .64, specular: .38, translucence: .05, roughness: .24, relief: .88 },
  skin: { saturation: .54, base: .49, specular: .28, translucence: .03, roughness: .30, relief: .58 },
  vesicle: { saturation: .46, base: .65, specular: .62, translucence: .60, roughness: .12, relief: .64 },
  opal: { saturation: .43, base: .72, specular: .56, translucence: .27, roughness: .14, relief: .58 },
  porcelain: { saturation: .46, base: .83, specular: .57, translucence: .04, roughness: .19, relief: .72 },
  lantern: { saturation: .62, base: .84, specular: .58, translucence: .25, roughness: .09, relief: .22 },
  eye: { saturation: .9, base: .98, specular: .98, translucence: 0, roughness: .07, relief: .30 },
  shadow: { saturation: .4, base: .18, specular: .14, translucence: 0, roughness: .22, relief: .34 },
};

type RGB = [number, number, number];
const maskCache = new Map<string, { alpha: Uint8Array; distance: Float32Array }>();
const textureCache = new Map<string, HTMLCanvasElement>();
const maximumBytes = 28 * 1024 * 1024;
let textureBytes = 0;
const bytesFor = (canvas: HTMLCanvasElement) => canvas.width * canvas.height * 4;
const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));

function rgb(hue: number, saturation: number, lightness: number): RGB {
  const value = (offset: number) => {
    const k = ((offset + hue / 30) % 12 + 12) % 12;
    const a = saturation * Math.min(lightness, 1 - lightness);
    return 255 * (lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [value(0), value(8), value(4)];
}

function shapeMask(shape: Shape, size: number) {
  const key = shape + ":" + size;
  const existing = maskCache.get(key);
  if (existing) return existing;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const inset = (size - 4) / 2;
  ctx.setTransform(inset, 0, 0, inset, size / 2, size / 2);
  ctx.fill(new Path2D(contours[shape]), "evenodd");
  const bytes = ctx.getImageData(0, 0, size, size).data;
  const alpha = new Uint8Array(size * size);
  const distance = new Float32Array(size * size);
  for (let i = 0; i < distance.length; i++) {
    const coverage = bytes[i * 4 + 3];
    alpha[i] = coverage;
    distance[i] = coverage < 128 ? 0 : coverage < 250 ? .5 : size;
  }
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    const i = y * size + x;
    distance[i] = Math.min(distance[i], distance[i - 1] + ORTHOGONAL, distance[i - size] + ORTHOGONAL,
      distance[i - size - 1] + DIAGONAL, distance[i - size + 1] + DIAGONAL);
  }
  for (let y = size - 2; y > 0; y--) for (let x = size - 2; x > 0; x--) {
    const i = y * size + x;
    distance[i] = Math.min(distance[i], distance[i + 1] + ORTHOGONAL, distance[i + size] + ORTHOGONAL,
      distance[i + size - 1] + DIAGONAL, distance[i + size + 1] + DIAGONAL);
  }
  const mask = { alpha, distance };
  maskCache.set(key, mask);
  return mask;
}

function noise(x: number, y: number, seed: number) {
  let bits = (Math.imul(x + 11, 1427678237) ^ Math.imul(y + 41, 1402024253) ^ Math.imul(seed, 1597334677)) | 0;
  bits = Math.imul(bits ^ bits >>> 16, 0x45d9f3b);
  return ((bits ^ bits >>> 16) >>> 0) / 4294967295;
}

function eye(bytes: Uint8ClampedArray, i: number, x: number, y: number, covered: number, hue: RGB, seed: number) {
  const r = Math.hypot((x - .16) * 1.13, y * .85 - .025);
  const ray = Math.atan2(y, x - .16);
  const iris = r < .79 && r > .40 ? 1 : 0;
  const striation = .56 + .28 * Math.sin(ray * 32 + r * 13) + .16 * Math.sin(ray * 17);
  const glint = Math.exp(-((x + .33) ** 2 + (y + .36) ** 2) * 54);
  const pin = Math.exp(-((x - .38) ** 2 + (y + .19) ** 2) * 138);
  const foot = Math.exp(-((x - .18) ** 2 + (y - .61) ** 2) * 19);
  const wet = clamp(-y * .15 + .09);
  const line = clamp((.87 - r) * 14) * striation;
  const darkness = 7 + wet * 43 + (.8 - r) * 6 + seed % 3;
  for (let c = 0; c < 3; c++) bytes[i + c] = darkness + hue[c] * (iris * line * .72 + foot * .28) + 247 * glint + 112 * pin;
  bytes[i + 3] = covered;
}

function bodyPixel(bytes: Uint8ClampedArray, i: number, covered: number, z: number, slopeX: number, slopeY: number,
  light: number, grain: number, pattern: number, material: Material, base: RGB, jewel: RGB, edge: RGB, hollow: boolean) {
  const nz = 1 / Math.sqrt(slopeX * slopeX + slopeY * slopeY + 1);
  const nx = slopeX * nz;
  const ny = slopeY * nz;
  const warm = clamp(-.47 * nx - .49 * ny + .73 * nz);
  const cold = clamp(.65 * nx + .42 * ny + .53 * nz);
  const half = clamp(-.26 * nx - .27 * ny + .927 * nz);
  const shine = Math.pow(half, 9 + (1 - material.roughness) * 23) * material.specular;
  const back = Math.pow(clamp(.42 * nx + .26 * ny + .864 * nz), 19) * material.specular * .24;
  const rim = Math.pow(clamp(1 - nz), 1.9);
  const colored = (material.translucence * .52 + (hollow ? .22 : .035)) * rim + pattern * (hollow ? .34 : .25);
  const shadow = 9 + 10 * cold;
  const luma = material.base * (.21 + .68 * warm + .19 * cold) + .15 * z + grain * .075 + light;
  for (let c = 0; c < 3; c++) {
    bytes[i + c] = shadow + (base[c] + (jewel[c] - base[c]) * colored) * luma + (shine + rim * .11) * (c === 0 ? 234 : 247)
      + (cold * material.translucence * .25 + back) * edge[c];
  }
  bytes[i + 3] = covered * clamp(1 - material.translucence * (.76 - .77 * rim - .28 * pattern - .37 * shine));
}

export function materialStamp(model: Blueprint, part: Part, quality: Quality) {
  const key = model.genome + ":" + part.shape + ":" + part.surface + ":" + part.tone + ":" + quality;
  const cached = textureCache.get(key);
  if (cached) {
    textureCache.delete(key);
    textureCache.set(key, cached);
    return cached;
  }
  const size = resolution[quality];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const data = ctx.createImageData(size, size);
  const { alpha, distance } = shapeMask(part.shape, size);
  const seed = model.pattern;
  const mat = materials[part.surface];
  const hue = model.palette[part.tone];
  const hollow = model.variant === "hollow";
  const base = rgb(hue, mat.saturation, part.surface === "porcelain" ? .63 : part.surface === "lantern" ? .53 : .43);
  const jewel = rgb(model.palette[(part.tone + 1) % 3], .59, .62);
  const edge = rgb(hue + (hollow ? 88 : 33), .76, .71);
  const ribs = 5 + seed % 9;
  const isFin = /^(fin|scythe|ribbon|lattice|petal|tendril)$/.test(part.shape);
  const spiral = part.shape === "shell" && model.kind === "shell";
  const relief = new Float32Array(alpha.length);
  const texture = new Float32Array(alpha.length);
  const center = size / 2;
  const units = (size - 4) / 2;
  for (let row = 1; row < size - 1; row++) for (let col = 1; col < size - 1; col++) {
    const j = row * size + col;
    if (alpha[j] === 0) continue;
    const x = (col - center) / units;
    const y = (row - center) / units;
    const z = clamp(distance[j] / (size * (isFin ? .145 : .32)));
    const bowl = Math.sqrt(z * (2 - z));
    const angle = isFin ? Math.atan2(y - .08 * Math.sin(x * 4), x + 1.26) : Math.atan2(y + .22, x + .27) * .52;
    const coordinate = spiral ? Math.atan2(y + .05, x - .04) * 1.7 + Math.hypot(x - .04, y + .05) * 14 :
      angle * ribs * (isFin ? 3.31 : 2.33) + Math.hypot(x + .55, y) * (isFin ? 2.8 : 13.7);
    const ripple = Math.sin(coordinate + seed * .016);
    const taper = Math.sin(y * 11 + Math.sin(x * 5) * 2.5 + seed * .003) * .5 + .5;
    const skin = noise(col, row, seed) - .5;
    const fibers = Math.pow(clamp((ripple + 1) * .5), isFin ? 7 : 3);
    const crown = Math.max(0, 1 - (x + .18) ** 2 * .23 - (y + .13) ** 2 * .56);
    relief[j] = bowl * mat.relief * (.59 + crown * .54)
      + (fibers * (isFin ? .037 : .022) + taper * .014 + skin * (size > 48 ? .008 : .004)) * clamp(z * 6);
    texture[j] = fibers * .64 + taper * .16 + clamp(1 - z * 2.6) * (isFin ? .19 : .08);
  }
  for (let row = 1; row < size - 1; row++) for (let col = 1; col < size - 1; col++) {
    const j = row * size + col;
    const covered = alpha[j];
    if (covered === 0) continue;
    const x = (col - center) / units;
    const y = (row - center) / units;
    if (part.surface === "eye") {
      eye(data.data, j * 4, x, y, covered, jewel, seed);
      continue;
    }
    const bumpX = (relief[j - 1] - relief[j + 1]) * size * .27;
    const bumpY = (relief[j - size] - relief[j + size]) * size * .28;
    const lobe = part.surface === "lantern" ? .48 * Math.exp(-((x + .19) ** 2 + (y + .17) ** 2) * 2.5) : 0;
    const grain = noise(col, row, seed + 7) - .5;
    const pore = Math.pow(clamp(.5 + .5 * Math.sin(49 * x + Math.sin(y * 29) * 1.7) * Math.sin(43 * y)), 8);
    const caustic = Math.max(0, Math.sin((x - y * .8) * 8 + seed * .004)) * .1 * (hollow ? 1.5 : .55);
    bodyPixel(data.data, j * 4, covered, relief[j], bumpX, bumpY, lobe + caustic - pore * .06,
      grain, texture[j], mat, base, jewel, edge, hollow);
  }
  ctx.putImageData(data, 0, 0);
  textureCache.set(key, canvas);
  textureBytes += bytesFor(canvas);
  while (textureBytes > maximumBytes) {
    const oldest = textureCache.entries().next().value;
    if (!oldest) break;
    textureCache.delete(oldest[0]);
    textureBytes -= bytesFor(oldest[1]);
  }
  return canvas;
}
