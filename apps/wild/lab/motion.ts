import { motionFor, motionForm, type Specimen } from "./studies";

export const stopAt = 1.34;

export type Size = { width: number; height: number; density: number };
export type Draw = (seconds: number, size: Size) => void;

export function imagePlane(size: Size) {
  const side = Math.min(size.width * .96, size.height * .94);
  return { side, left: (size.width - side) / 2, top: (size.height - side) / 2 };
}

export function photoMotion(context: CanvasRenderingContext2D, image: HTMLImageElement, specimen: Specimen): Draw {
  const vertical = motionForm(specimen) === 1;
  const grounded = motionForm(specimen) === 2;
  const { phase, cadence, breadth } = motionFor(specimen);
  const slices = 24;
  return (seconds, size) => {
    const { width, height, density } = size;
    const { side, left, top } = imagePlane(size);
    const t = seconds * cadence + phase;
    const drift = Math.sin(t * .91) * side * (grounded ? .008 : .027);
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, width, height);
    context.save();
    context.translate(width / 2 + Math.sin(t * .59) * side * .025, height / 2 + drift);
    context.rotate(Math.sin(t * .83) * (grounded ? .018 : .044));
    context.translate(-width / 2, -height / 2);
    for (let i = 0; i < slices; i++) {
      const u = i / slices;
      const step = side / slices;
      const flex = Math.sin(t * 2.1 - u * 5.7) * side * .047 * breadth;
      if (vertical) {
        const scale = 1 + Math.sin(t * 1.9 - u * 4.4) * .086 * Math.sin(u * Math.PI);
        context.drawImage(image, 0, u * image.height, image.width, image.height / slices,
          left + (side - side * scale) / 2 + flex * Math.pow(u, 2), top + i * step, side * scale, step + .42);
      } else {
        const amplitude = Math.pow(Math.abs(u - .53) * 1.7, 1.65);
        context.drawImage(image, u * image.width, 0, image.width / slices, image.height,
          left + i * step, top + flex * amplitude * (grounded ? .72 : 1.55), step + .42, side);
      }
    }
    const band = left + side * (.47 + Math.sin(t * .67) * .31);
    const glow = context.createLinearGradient(band - side * .29, top, band + side * .23, top + side * .47);
    glow.addColorStop(0, "transparent");
    glow.addColorStop(.45, "rgba(126,227,221,.21)");
    glow.addColorStop(.53, "rgba(199,247,239,.11)");
    glow.addColorStop(1, "transparent");
    context.restore();
    context.globalCompositeOperation = "source-atop";
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "source-over";
  };
}

type Linkage = { mask: string; origin: string; travel: number; offset: number; swing?: number; lift?: number };

const segment = (mask: string, origin: string, travel: number, offset: number, swing = 0, lift = 0): Linkage =>
  ({ mask: `polygon(${mask})`, origin, travel, offset, swing, lift });

const ribbons = [
  segment("0 0, 36% 0, 41% 100%, 0 100%", "37% 53%", -13, 1.7, -1),
  segment("34% 0, 68% 0, 68% 100%, 39% 100%", "53% 50%", 4.5, .65),
  segment("66% 0, 100% 0, 100% 100%, 66% 100%", "67% 53%", 9, 0, 1),
];

const fins = [
  segment("0 0, 49% 0, 49% 59%, 0 59%", "48% 48%", -10, .28, -1, .35),
  segment("51% 0, 100% 0, 100% 59%, 51% 59%", "53% 48%", 10, -.28, 1, .35),
  segment("0 55%, 100% 55%, 100% 100%, 0 100%", "50% 55%", 7, 1.3),
  segment("42% 0, 58% 0, 61% 63%, 39% 63%", "50% 48%", 1, 0),
];

const umbrella = [
  segment("0 0, 100% 0, 100% 55%, 0 56%", "50% 42%", 2, 0, 0, 1.05),
  segment("0 52%, 52% 54%, 50% 100%, 0 100%", "41% 52%", 11, 1.3),
  segment("49% 53%, 100% 52%, 100% 100%, 48% 100%", "60% 52%", -10, .72),
];

const legs = [
  segment("0 0, 42% 0, 43% 56%, 0 55%", "42% 45%", -9, 0, -.4),
  segment("0 53%, 43% 53%, 44% 100%, 0 100%", "42% 59%", -8, 1.3, -.55),
  segment("59% 0, 100% 0, 100% 56%, 57% 56%", "59% 44%", 9, 1.3, .45),
  segment("58% 53%, 100% 54%, 100% 100%, 58% 100%", "59% 59%", 8, 0, .6),
  segment("40% 0, 61% 0, 63% 100%, 39% 100%", "50% 51%", 2, .6),
];

const bloom = [
  segment("0 0, 53% 0, 53% 53%, 0 53%", "47% 48%", -8, 0, -.5, -.44),
  segment("50% 0, 100% 0, 100% 53%, 50% 53%", "54% 46%", 9, .88, .51, -.44),
  segment("0 50%, 53% 50%, 53% 100%, 0 100%", "46% 53%", 9, 1.8, -.46, .62),
  segment("51% 50%, 100% 50%, 100% 100%, 51% 100%", "56% 54%", -8, 2.6, .46, .61),
  segment("43% 41%, 57% 39%, 63% 55%, 52% 63%, 40% 55%", "50% 50%", 1, .6, 0, -1),
];

const lure = [
  segment("0 0, 100% 0, 100% 32%, 0 42%", "52% 38%", -11, .92, .31),
  segment("0 39%, 34% 34%, 38% 100%, 0 100%", "35% 56%", -10, 1.4, -.4),
  segment("32% 35%, 100% 29%, 100% 100%, 36% 100%", "52% 51%", 3, 0),
];

export function rigFor(specimen: Specimen) {
  switch (specimen.anatomy.kind) {
    case "ray": return fins;
    case "bell": return umbrella;
    case "bloom": return bloom;
    case "walker": return legs;
    case "angler": return lure;
    default: return ribbons;
  }
}

export function puppetMotion(stage: HTMLDivElement, parts: HTMLElement[], specimen: Specimen): Draw {
  const { phase, cadence, length } = motionFor(specimen);
  const pose = rigFor(specimen);
  let previousSide = -1;
  return (seconds, size) => {
    const { side, left, top } = imagePlane(size);
    const t = seconds * cadence + phase;
    const bounce = Math.sin(t * 1.77) * side * .029;
    if (side !== previousSide) {
      stage.style.width = `${side}px`;
      stage.style.height = `${side}px`;
      stage.style.left = `${left}px`;
      stage.style.top = `${top}px`;
      previousSide = side;
    }
    stage.style.transform = `translate3d(${Math.sin(t * .79) * side * .035}px,${bounce}px,0) rotate(${Math.sin(t) * 4}deg)`;
    for (const [index, node] of parts.entries()) {
      const joint = pose[index];
      const pulse = Math.sin(t * 2.03 - joint.offset);
      const swing = (joint.swing ?? 0) * (1 + pulse) * side * .012;
      const lift = (joint.lift ?? 0) * pulse * side * .024;
      node.style.transform = `translate3d(${swing}px,${lift}px,0) rotate(${pulse * joint.travel * length}deg)`;
    }
  };
}
