import type { Anatomy } from "../app/dive/anatomy";

export const MENAGERIE_VERSION = "wild-menagerie-v1";

export const contours = {
  lance: "M -.97,.17 Q -.84,-.43 -.62,-.66 C -.14,-.92 .55,-.78 .99,.03 Q .45,.46 .07,.48 Q -.34,.86 -.7,.66 Q -.86,.53 -.97,.17 Z",
  shield: "M -.97,.52 Q -.72,-.24 -.46,-.39 Q -.3,-.83 .06,-.93 Q .47,-.9 .63,-.51 L .88,-.39 L .97,.4 Q .7,.75 .42,.61 Q .1,.93 -.34,.76 Z",
  tendril: "M -.98,-.27 C -.38,-.86 -.08,-.67 .19,-.06 C .4,.54 .56,.58 .98,.24 C .75,.77 .43,.98 .08,.53 C -.22,.05 -.58,.19 -.98,.5 Z",
  pearl: "M 0,-.94 C .61,-.96 .98,-.62 .97,-.05 C .98,.62 .49,.95 -.04,.96 C -.64,.98 -.96,.56 -.98,.04 C -.98,-.52 -.56,-.96 0,-.94 Z",
  keel: "M -.94,.25 C -.75,-.43 -.4,-.83 .15,-.89 C .62,-.92 .97,-.29 .86,.14 C .73,.68 .18,.96 -.35,.79 C -.65,.68 -.8,.53 -.94,.25 Z",
  mantle: "M -.95,.45 C -.87,-.12 -.57,-.93 -.06,-.95 C .43,-.97 .78,-.5 .96,.48 C .73,.84 .47,.64 .25,.81 C .08,.97 -.19,.86 -.38,.77 C -.55,.65 -.79,.81 -.95,.45 Z",
  shell: "M -.53,.84 C -.99,.51 -.94,-.25 -.59,-.74 C -.28,-1 .45,-1 .78,-.61 C 1,-.37 .99,.17 .7,.51 C .54,.68 .38,.58 .2,.79 C .02,.98 -.31,1 -.53,.84 Z",
  armor: "M -.97,.31 Q -.88,-.42 -.65,-.57 L -.47,-.56 Q -.28,-.91 -.05,-.95 L .08,-.82 Q .42,-.81 .58,-.59 L .78,-.66 Q .86,-.37 .98,.36 Q .9,.61 .65,.84 L .23,.83 L .03,.98 L -.23,.81 L -.68,.87 Q -.78,.67 -.97,.31 Z",
  mask: "M -.96,-.12 Q -.79,-.81 -.37,-.87 L .01,-.6 L .34,-.88 Q .76,-.8 .96,-.12 L .77,.47 Q .3,.62 .05,.91 L -.18,.82 Q -.49,.56 -.82,.48 Z",
  fin: "M -.98,.01 C -.67,-.34 -.51,-.64 -.14,-.66 Q .48,-.63 .9,-.91 Q 1,-.66 .8,-.33 Q .74,-.1 .83,.08 C .56,-.02 .67,.38 .45,.43 Q .25,.37 .22,.69 Q -.08,.69 -.17,.9 C -.38,.67 -.71,.54 -.98,.01 Z",
  scythe: "M -.97,.23 Q -.38,-.67 .28,-.71 Q .69,-.72 .98,-.92 Q .74,-.31 .48,-.13 L .61,.14 Q .38,.06 .23,.29 L .4,.48 Q .06,.31 -.13,.53 L -.58,.7 Z",
  petal: "M -.99,.07 C -.5,-.39 -.15,-.84 .35,-.78 C .63,-.82 .99,-.61 .97,-.12 C .96,.35 .66,.49 .34,.56 C -.09,.52 -.68,.52 -.99,.07 Z",
  barb: "M -1,-.42 Q -.48,-.68 -.06,-.38 Q .38,-.22 .98,-.51 Q .58,.22 .24,.33 L .1,.65 L -.07,.44 Q -.49,.68 -1,.33 Z",
  ribbon: "M -1,-.4 C -.65,-.79 -.17,-.81 .27,-.26 C .55,.12 .75,.34 .99,-.05 C .75,.77 .48,.69 .14,.38 C -.29,-.02 -.64,-.12 -1,.38 Z",
  pod: "M -.99,0 C -.56,-.6 .09,-.95 .64,-.81 C 1,-.73 1,.13 .74,.51 C .33,.96 -.37,.69 -.99,0 Z",
  ring: "M -1,.07 C -.94,-.61 -.61,-.88 .01,-.93 C .56,-.99 .94,-.65 1,-.02 C .98,.55 .68,.89 .04,.96 C -.49,.96 -.97,.59 -1,.07 Z M -.66,.09 C -.62,.45 -.39,.61 .03,.62 C .45,.59 .6,.38 .63,-.03 C .59,-.41 .41,-.61 .03,-.58 C -.44,-.56 -.55,-.38 -.66,.09 Z",
  lattice: "M -1,.06 Q -.27,-.89 .19,-.68 Q .56,-.66 .97,-.89 Q .67,-.24 .6,.34 Q .36,.61 .14,.42 Q -.46,.78 -1,.06 Z M -.66,.04 Q -.39,.27 -.21,.06 Q -.06,-.18 -.08,-.37 Q -.37,-.39 -.66,.04 Z M .11,-.34 Q .02,-.05 .17,.08 Q .34,.17 .5,-.36 Q .28,-.49 .11,-.34 Z",
  tooth: "M -.95,-.54 Q -.33,-.81 .58,-.12 L .97,.35 Q .34,.21 .06,.36 Q -.19,.47 -.95,.51 Z",
  mouth: "M -1,-.06 Q -.66,-.71 -.08,-.62 Q .38,-.63 .98,-.23 Q .46,.7 -.05,.64 Q -.64,.52 -1,-.06 Z",
} as const;

export type Shape = keyof typeof contours;
export type Surface = "chitin" | "vesicle" | "opal" | "skin" | "porcelain" | "eye" | "shadow" | "lantern";
export type Motion = "fixed" | "fin" | "curl" | "stride" | "breath" | "drift" | "blink";
type Pose = { x: number; y: number; angle: number; flip?: boolean; motion: Motion; phase: number; travel: number };
export type Part = Pose & {
  shape: Shape;
  w: number;
  h: number;
  surface: Surface;
  tone: number;
  children: Part[];
};
type Mode = [motion: Motion, travel: number, phase?: number];
const fixed: Mode = ["fixed", 0];
const TAU = Math.PI * 2;
const palette = [
  [176, 344, 38], [218, 169, 36], [29, 180, 355], [340, 37, 170],
  [166, 45, 281], [273, 160, 43], [14, 53, 200], [50, 158, 318],
] as const;

export type Blueprint = {
  version: typeof MENAGERIE_VERSION;
  genome: string;
  kind: Anatomy["kind"];
  variant: "crested" | "ribbed" | "hollow";
  palette: [number, number, number];
  pattern: number;
  scale: number;
  cadence: number;
  phase: number;
  parts: Part[];
};

function joint(shape: Shape, surface: Surface, x: number, y: number, w: number, h: number, angle = 0,
  tone = 0, [motion, travel, phase = 0]: Mode = fixed, children: Part[] = []): Part {
  return { shape, surface, x, y, w, h, angle, tone, motion, travel, phase, children };
}

function eyes(x: number, y: number, size: number, phase: number) {
  return [
    joint("keel", "skin", x, y, size * 1.78, size * 1.38, -.23, 0),
    joint("pearl", "eye", x + size * .10, y - size * .085, size, size * .79, -.16, 1, ["blink", 1, phase]),
  ];
}

function tail(x: number, y: number, span: number, width: number, angle: number, phase: number, solid = false): Part {
  const root = joint(solid ? "barb" : width > 15 ? "tendril" : "ribbon", solid ? "chitin" : "opal", 0, 0, span * .42, width, 0, 0);
  const middle = joint("ribbon", solid ? "skin" : "vesicle", span * .34, 0, span * .39, width * .82, .22, 1,
    ["curl", .39, phase - .9]);
  middle.children = [joint(solid ? "tooth" : "fin", "opal", span * .29, 0, span * .34, width * .62, -.25, 2,
    ["curl", .38, phase - 1.7])];
  root.children = [middle];
  return { ...root, x, y, angle, motion: "curl", travel: .29, phase };
}

function sail(a: Anatomy, variant: Blueprint["variant"], g: number[]) {
  const kite = a.kind === "kite";
  const open = variant === "hollow";
  const crest = variant === "crested";
  const sweep = (g[11] - 128) / 232;
  const w = (kite ? (crest ? 111 : 93) : 105) * a.breadth;
  const h = (kite ? 46 : (crest ? 55 : 79)) * a.length;
  const wing = (side: number) => {
    const fore = joint(open ? "lattice" : kite || crest ? "scythe" : "fin", open ? "opal" : "vesicle",
      side * 8, kite ? -9 : -12, w, h, side > 0 ? sweep : Math.PI - sweep, 0,
      ["fin", side * (.17 + g[2] * .0004), side > 0 ? .1 : -.16], []);
    fore.flip = side < 0;
    fore.children = [
      joint("lance", "chitin", w * .28, -h * .13, w * .76, h * (kite ? .19 : .24), -.20, 0),
      ...(crest ? [joint("scythe", "porcelain", w * .22, h * .21, w * .61, h * .53, .46, 1, ["fin", .33, 1.3])] : []),
    ];
    return fore;
  };
  const ribbon = kite ? 74 + g[10] * .14 : 45 + g[10] * .10;
  return [
    tail(kite ? -10 : -3, 21, ribbon, kite ? 18 : 9, kite ? 2.14 : 1.62, .1),
    ...(kite || open ? [tail(8, 21, ribbon * .93, kite ? 18 : 8, 1.02, 1.35)] : []),
    wing(-1), wing(1),
    joint(open ? "ring" : "lance", open ? "opal" : "chitin", 0, -6, (kite ? 54 : 64) * a.length,
      (kite ? 23 : 38) * a.breadth, 1.61, 0, ["breath", .063], [
        joint("lance", "porcelain", -13, 0, kite ? 28 : 38, kite ? 9 : 22, -.07, 2),
        ...eyes(-20, -8, kite ? 7 : 8, 2),
        ...(!kite ? eyes(-20, 8, 7, 2.1) : []),
      ]),
  ];
}

function medusa(a: Anatomy, variant: Blueprint["variant"], g: number[]) {
  const open = variant === "hollow";
  const w = (variant === "crested" ? 100 : 124) * a.breadth;
  const h = (variant === "crested" ? 105 : 80) * a.length;
  const count = 5 + (g[5] % 4);
  const arms = Array.from({ length: count }, (_, index) => {
    const fan = index / (count - 1) - .5;
    return tail(fan * w * .8, 10 - 9 * Math.abs(fan), (66 + g[(index + 5) % 16] * .12) * a.length,
      9 + (index % 3) * 2.9, Math.PI / 2 - fan * .8, index * .69);
  });
  const hood = joint("mantle", "vesicle", 0, -30, w, h, -.055, 0, ["breath", .10], [
    joint("pearl", "lantern", 2, 6, 35 + g[1] * .08, 34, 0, 2, ["breath", .095, .6]),
    joint(open ? "ring" : "mantle", open ? "opal" : "vesicle", -1, open ? 19 : -17, w * .89, h * (open ? .43 : .70), .07, 1, ["drift", .05, -1]),
    ...(variant === "crested" ? [joint("mantle", "porcelain", -2, -28, w * .56, h * .39, -.07, 2)] : []),
  ]);
  return [...arms, hood];
}

function colony(a: Anatomy, variant: Blueprint["variant"], g: number[]) {
  const count = 4 + (g[10] % 5);
  const stride = (variant === "ribbed" ? 154 : 134) / count;
  const open = variant === "hollow";
  function chamber(index: number): Part {
    const t = index / (count - 1);
    const scale = .64 + (1 - t) * (index === 0 ? .80 : .45) + Math.sin(index * 2) * .08;
    const w = (31 + g[3] * .045) * scale;
    const h = w * (variant === "crested" ? 1.13 : .75);
    const ax = index % 2 ? -1 : 1;
    const curve = variant === "crested" ? Math.cos((index + g[1] * .035) * .73) : ax * .9;
    const links = index + 1 < count ? [chamber(index + 1)] : [
      joint("scythe", "opal", stride * .72, -3, 32, 25, -.32, 1, ["fin", .4, -.8]),
    ];
    return joint(open && index % 2 === 0 ? "ring" : index === 0 ? "shield" : variant === "ribbed" ? "pearl" : "keel",
      index === 0 ? "chitin" : index % 3 === 1 ? "opal" : "vesicle",
      index === 0 ? -62 : stride, index === 0 ? 10 : curve * (7 + g[index] * .035), w, h,
      index === 0 ? -.21 : curve * (.28 + g[2] * .001), index % 3,
      ["curl", .15, -index * .63], [
        ...links,
        joint(variant === "crested" ? "scythe" : "pod", "opal", -6, ax * h * .25, (variant === "crested" ? 35 : 30) * scale,
          (index % 2 ? 18 : 22) * scale, ax * 1.58, 1, ["fin", .32, ax * index]),
        joint("pearl", "lantern", 1, 1, w * .37, h * .41, 0, 2, ["breath", .10, -index * .6]),
        ...(index === 0 ? eyes(-12, -3, 7, 2) : []),
      ]);
  }
  return [chamber(0)];
}

function shell(a: Anatomy, variant: Blueprint["variant"], g: number[]) {
  const w = (variant === "ribbed" ? 101 : 87) * a.breadth;
  const count = 5 + (g[5] % 3);
  return [
    ...Array.from({ length: count }, (_, i) => tail(18 - i * 3, 23 + i * 1.4, (variant === "crested" ? 58 : 43) + (i % 3) * 10, 11,
      .20 + i * .29, i * .68)),
    joint("keel", "skin", 20, 11, 79, 42, .16, 0, ["breath", .08], eyes(24, -10, 9 + g[9] % 3, 1)),
    joint(variant === "hollow" ? "ring" : "shell", variant === "ribbed" ? "chitin" : "porcelain", -17, -10, w, w * 1.06, -.24,
      1, ["drift", .038], Array.from({ length: variant === "hollow" ? 7 : 6 }, (_, index) => {
        const angle = index * .89;
        const r = 5 + 4.25 * index;
        return joint(variant === "hollow" ? "ring" : "pod", index % 3 === 0 ? "opal" : "chitin", Math.cos(angle) * r,
          Math.sin(angle) * r, (14 + index * 2.3) * a.breadth, 11 + index * 1.2, angle + 1.65, variant === "hollow" ? 2 : 0);
      }).concat(joint("pearl", "lantern", -1, 1, 12, 11, 0, 2))),
  ];
}

function swimmer(a: Anatomy, variant: Blueprint["variant"], g: number[]) {
  const open = variant === "hollow";
  const h = (variant === "crested" ? 103 : open ? 76 : 85) * a.breadth;
  const w = (variant === "crested" ? 96 : open ? 127 : 113) * a.length;
  const tailFin = joint(variant === "ribbed" ? "fin" : "scythe", "vesicle", -51, 1, 48, 58, Math.PI - .24, 0, ["fin", .45, 1]);
  const lure = tail(14, -30, 53 + g[10] * .07, open ? 11 : 7, open ? -.74 : -1.06, 1.32, true);
  lure.children[0].children = [joint("pearl", "lantern", 21, -.6, variant === "crested" ? 20 : 15, 18, .2, 2, ["breath", .28, 2.8])];
  const jaws = joint(open ? "ring" : "mouth", "shadow", 29, 11, w * .66, h * .42, -.16, 2, ["breath", .23, -1],
    Array.from({ length: 7 }, (_, i) => joint("tooth", "porcelain", i * 7.3 - 22, i * .35 - 10 + (i % 2) * 10,
      13, 5.8, i % 2 ? -1 : 1.24, 2)));
  return [
    tailFin,
    lure,
    joint(variant === "crested" ? "armor" : "keel", "chitin", -3, 0, w, h, -.16, 0, ["drift", .054]),
    joint(open ? "lattice" : "scythe", "opal", -26, -28, 67, 38, -2.78, 0, ["fin", .20, 1.2]),
    joint("lance", "skin", 10, -9, w * .74, h * .56, -.29, 0),
    jaws,
    ...eyes(22, -16, 10 + g[11] * .023, 3.4),
    joint("fin", "vesicle", -20, 11, 56, 28, 2.91, 1, ["fin", .31, 1.7]),
  ];
}

function flower(a: Anatomy, variant: Blueprint["variant"], g: number[]) {
  const open = variant === "hollow";
  const count = 5 + (g[1] % 4);
  const offset = g[6] * .012;
  return [
    ...Array.from({ length: count }, (_, index) => {
      const angle = index * TAU / count + offset;
      const length = (51 + g[(index + 2) % 16] * (open ? .15 : .106)) * a.length;
      const w = ((variant === "crested" ? 55 : 42) + g[(index + 4) % 16] * .07) * a.breadth;
      return joint(open ? "lattice" : variant === "ribbed" ? "scythe" : "petal", open ? "vesicle" : "porcelain",
        Math.cos(angle) * 11, Math.sin(angle) * 11, length, w, angle + (index % 2 === 0 ? .12 : -.18), index % 2 === 0 ? 1 : 0,
        ["fin", .13, -index * .7], [joint("pod", "opal", length * .39, 0, length * .54, w * .48, .02, 2, ["curl", -.2, index])]);
    }),
    joint(open ? "ring" : "armor", "chitin", 0, 0, 52, 46, -.1, 0, ["breath", .11], [
      joint("pearl", "skin", 0, 0, 36, 29, 0, 1),
      joint("pearl", "lantern", 1, -1, 16, 14, .1, 2, ["breath", .17, 1.3]),
    ]),
  ];
}

function walker(a: Anatomy, variant: Blueprint["variant"], g: number[]) {
  const open = variant === "hollow";
  const legCount = 3 + (g[10] % 2);
  const legs = [-1, 1].flatMap((side) => Array.from({ length: legCount }, (_, index) => {
    const x = (14 + index * 9) * side;
    const y = -8 + index * 8;
    const spread = variant === "crested" ? .65 : .44 + g[9] * .0006;
    const turn = side > 0 ? -.58 + index * spread : Math.PI - (-.58 + index * spread);
    const span = ((variant === "crested" ? 43 : 52) - index * 4 + g[(index + 8) % 16] * .043) * a.length;
    const width = ((variant === "crested" ? 21 : 15) + g[5] * .031) * (index === 1 ? 1.15 : 1);
    const leg = joint(open && index % 2 === 0 ? "lattice" : "barb", "chitin", x, y, span, width, turn, index % 2,
      ["stride", side * .23, index * 1.5 + side], [
        joint("barb", "chitin", span * .70, -1, span * .95, width * .76, side * .91, 1, ["stride", side * .31, index * 1.5 + side - .6],
          [joint("tooth", "chitin", span * .66, 0, span * .57, width * .47, side * .28, 2, ["stride", side * .25, index])]),
      ]);
    leg.flip = side < 0;
    return leg;
  }));
  return [
    ...legs,
    joint(open ? "ring" : variant === "crested" ? "armor" : "shield", "porcelain", 0, -7, 108 * a.breadth, 76 * a.length, -.06, 1, ["breath", .053], [
      joint(variant === "crested" ? "armor" : "shell", "chitin", -4, -18, 73 * a.breadth, 47, -.1, 0),
      joint(open ? "ring" : "mask", "skin", 2, 13, 62, 29, .04, 0),
      ...eyes(-17, 10, 8, 2), ...eyes(20, 8, 10, 2.35),
      ...(variant === "crested" ? [-1, 1].map((side, index) => tail(side * 31, -29, 39, 8, -Math.PI * .5 + side * .42, index)) : []),
    ]),
  ];
}

const forms = { ray: sail, kite: sail, bell: medusa, chain: colony, shell, angler: swimmer, bloom: flower, walker };

export function blueprint(anatomy: Anatomy): Blueprint {
  const g = anatomy.genome.match(/../g)!.map((pair) => Number.parseInt(pair, 16));
  const variant = anatomy.iridescent || g[10] % 5 === 0 ? "hollow"
    : ((g[5] ^ g[11]) % 3 === 0 ? "crested" : "ribbed");
  const colors = palette[(g[4] + g[6]) % palette.length];
  const cadence = { Curious: 1.22, Drifting: .74, Quick: 1.61, Cautious: .91 }[anatomy.temperament];
  return { genome: anatomy.genome, kind: anatomy.kind, variant, version: MENAGERIE_VERSION,
    palette: [colors[0] + (g[4] % 33) - 16, colors[1] + (g[6] % 27) - 13, colors[2] + (g[3] % 23) - 11],
    pattern: g[12] * 256 + g[13], cadence, phase: (anatomy.seed % 743) / 98, scale: anatomy.kind === "walker" ? .90 : anatomy.kind === "bell" ? .96 : 1,
    parts: forms[anatomy.kind](anatomy, variant, g) };
}

// Limbs extend along their local x axis. Centered organs rotate around their centers.
export const isAppendage = (shape: Shape) => ["fin", "scythe", "petal", "barb", "ribbon", "tendril", "pod", "lattice", "tooth"].includes(shape);
