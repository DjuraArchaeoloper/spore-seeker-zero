import { FilterMode, MipmapMode, Skia, type SkCanvas, type SkPaint } from '@shopify/react-native-skia'
import type { Tier } from '@spore/shared/wild/plan'
import { draws, motion, place } from '@spore/shared/wild/rig'
import type { LoadedCreature } from './loader'

/**
 * React Native Skia adapter for the shared authored rig. Runs on the UI thread. It executes exactly the draw list
 * the web Canvas adapter executes (proven equal in apps/wild/test/parity.test.mjs), so a species looks the same on
 * the Seeker as on the web.
 */
export function paintCreature(
  canvas: SkCanvas,
  creature: LoadedCreature,
  x: number,
  y: number,
  radius: number,
  heading: number,
  seconds: number,
  paint: SkPaint,
  effort = 1,
  tier: Tier = 'field',
  reduced = false,
) {
  'worklet'
  const frame = motion(creature.rig, radius, heading, reduced ? 0 : seconds, effort, reduced)
  const base = place({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, x, y + frame.lift, frame.rotation, frame.scaleX, frame.scale)
  const list = draws(creature.rig, creature.sizes, frame.phase, frame.active, tier, base)
  for (let i = 0; i < list.length; i++) {
    const draw = list[i]
    const image = creature.images[draw.key]
    if (!image) continue
    const [a, b, c, d, e, f] = draw.m
    canvas.save()
    canvas.concat(Skia.Matrix([a, c, e, b, d, f, 0, 0, 1]))
    const src = draw.src
      ? Skia.XYWHRect(draw.src[0], draw.src[1], draw.src[2], draw.src[3])
      : Skia.XYWHRect(0, 0, image.width(), image.height())
    const dst = Skia.XYWHRect(draw.dst[0], draw.dst[1], draw.dst[2], draw.dst[3])
    canvas.drawImageRectOptions(image, src, dst, FilterMode.Linear, MipmapMode.None, paint)
    canvas.restore()
  }
}
