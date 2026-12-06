import {
  BlendMode, Canvas, Picture, Skia, TileMode, createPicture, useClock, type SkPicture,
} from '@shopify/react-native-skia'
import { useEffect, useMemo, useState } from 'react'
import { Image, Pressable, View } from 'react-native'
import { useDerivedValue, useReducedMotion } from 'react-native-reanimated'
import { useFocused } from '@/features/look/use-focused'
import { loadCreature, type LoadedCreature } from './loader'
import { paintCreature } from './paint'

export function useCreature(mint: string | null | undefined) {
  const [creature, setCreature] = useState<LoadedCreature | null>(null)
  useEffect(() => {
    let live = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new mint clears the old art
    setCreature(null)
    if (mint) loadCreature(mint).then((loaded) => { if (live) setCreature(loaded) }).catch(() => undefined)
    return () => { live = false }
  }, [mint])
  return creature
}

export function useCreatures(mints: string[]) {
  const key = mints.join(',')
  const [creatures, setCreatures] = useState<LoadedCreature[]>([])
  useEffect(() => {
    let live = true
    Promise.allSettled(key ? key.split(',').map(loadCreature) : []).then((results) => {
      if (live) setCreatures(results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])))
    })
    return () => { live = false }
  }, [key])
  return creatures
}

const fraction = (value: number) => {
  'worklet'
  return value - Math.floor(value)
}

/** Where creature i of n is at time t (seconds). Shared by the drawing worklet and the tap hit-test. */
function fieldPosition(seed: number, i: number, count: number, t: number, width: number, height: number, top: number, bottom: number, radius: number) {
  'worklet'
  const lane = (i + 0.5) / count
  const speed = 0.16 + fraction(seed * 7.3) * 0.12
  const drift = Math.sin(t * speed + seed * 3)
  return {
    x: width * (0.1 + 0.8 * fraction(lane + seed * 0.37)) + drift * width * 0.12,
    y: height * (top + (bottom - top) * fraction(lane * 0.61 + seed * 0.21)) + Math.sin(t * speed * 1.7 + seed) * height * 0.025,
    heading: Math.cos(t * speed + seed * 3) >= 0 ? 1 : -1,
    size: radius * (0.82 + fraction(seed * 2.1) * 0.36),
  }
}

/**
 * A living field: each creature wanders on its own path (seeded from its genome), facing where it swims.
 * The whole scene is one Skia picture rebuilt on the UI thread every frame. With onPick, tapping a creature picks it.
 */
export function CreatureScene({ creatures, width, height, radius = 46, top = 0.18, bottom = 0.86, onPick }: {
  creatures: LoadedCreature[]; width: number; height: number; radius?: number; top?: number; bottom?: number
  onPick?: (creature: LoadedCreature) => void
}) {
  const focused = useFocused()
  const clock = useClock()
  const reduced = useReducedMotion()
  const paint = useMemo(() => Skia.Paint(), [])
  const picture = useDerivedValue(() => {
    const recorder = Skia.PictureRecorder()
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height))
    const t = reduced ? 0 : clock.value / 1000
    const count = creatures.length
    for (let i = 0; i < count; i++) {
      const creature = creatures[i]
      const at = fieldPosition(creature.rig.phase, i, count, t, width, height, top, bottom, radius)
      paintCreature(canvas, creature, at.x, at.y, at.size, at.heading, t + creature.rig.phase, paint, 1, 'field', reduced)
    }
    return recorder.finishRecordingAsPicture()
  })
  if (!focused) return <View style={{ width, height }} />
  const canvas = (
    <Canvas style={{ width, height }} pointerEvents="none">
      <Picture picture={picture} />
    </Canvas>
  )
  if (!onPick) return canvas
  const pick = (x: number, y: number) => {
    const t = reduced ? 0 : clock.value / 1000
    let best: { creature: LoadedCreature; distance: number } | null = null
    creatures.forEach((creature, i) => {
      const at = fieldPosition(creature.rig.phase, i, creatures.length, t, width, height, top, bottom, radius)
      const distance = Math.hypot(at.x - x, at.y - y)
      // Generous: anywhere within 1.5 body radii (and at least 44 dp) counts as touching it.
      if (distance < Math.max(44, at.size * 1.5) && (!best || distance < best.distance)) best = { creature, distance }
    })
    if (best) onPick((best as { creature: LoadedCreature }).creature)
  }
  return (
    <Pressable onPress={(event) => pick(event.nativeEvent.locationX, event.nativeEvent.locationY)} accessibilityRole="button"
      accessibilityLabel="Tap a creature to start its encounter" style={{ width, height }}>
      {canvas}
    </Pressable>
  )
}

export type ArtMode = 'plain' | 'sticker' | 'silhouette'

/** Builds the paints for a die-cut sticker: a white dilated outline with a soft drop shadow beneath the art. */
function stickerEdge(border: number, shadow: string) {
  'worklet'
  const edge = Skia.Paint()
  const dilate = Skia.ImageFilter.MakeDilate(border, border, null)
  const white = Skia.ImageFilter.MakeColorFilter(Skia.ColorFilter.MakeBlend(Skia.Color('#FFFFFF'), BlendMode.SrcIn), dilate)
  edge.setImageFilter(Skia.ImageFilter.MakeDropShadow(0, border * 0.7, border * 0.6, border * 0.6, Skia.Color(shadow), white))
  return edge
}

export function drawArt(canvas: ReturnType<ReturnType<typeof Skia.PictureRecorder>['beginRecording']>, creature: LoadedCreature,
  size: number, t: number, mode: ArtMode, sheen: string[], silhouette: string, active: boolean, heading: number) {
  'worklet'
  const plain = Skia.Paint()
  const cx = size / 2
  const cy = size / 2
  const radius = size * 0.4
  if (mode === 'silhouette') {
    const tint = Skia.Paint()
    tint.setColorFilter(Skia.ColorFilter.MakeBlend(Skia.Color(silhouette), BlendMode.SrcIn))
    canvas.saveLayer(tint)
    paintCreature(canvas, creature, cx, cy, radius, heading, t, plain, 1, 'field', !active)
    canvas.restore()
    return
  }
  if (mode === 'sticker') {
    canvas.saveLayer(stickerEdge(Math.max(3, size * 0.028), 'rgba(58,36,16,0.28)'))
    paintCreature(canvas, creature, cx, cy, radius, heading, t, plain, 1, 'field', !active)
    canvas.restore()
  }
  paintCreature(canvas, creature, cx, cy, radius, heading, t, plain, 1, 'field', !active)
  if (sheen.length > 1) {
    // Holographic foil by rarity: a moving gradient clipped to the creature's own pixels.
    canvas.saveLayer()
    paintCreature(canvas, creature, cx, cy, radius, heading, t, plain, 1, 'field', !active)
    const foil = Skia.Paint()
    foil.setBlendMode(BlendMode.SrcATop)
    foil.setAlphaf(0.42)
    const sweep = (t * 0.35) % 2
    foil.setShader(Skia.Shader.MakeLinearGradient(
      { x: size * (sweep - 1), y: 0 }, { x: size * sweep, y: size },
      sheen.map((color) => Skia.Color(color)), null, TileMode.Mirror,
    ))
    canvas.drawRect(Skia.XYWHRect(0, 0, size, size), foil)
    canvas.restore()
  }
}

/** One creature, animated on the UI thread, as plain art, a die-cut sticker, or a silhouette. */
export function CreatureArt({ creature, size, mode = 'plain', sheen = [], silhouette = '#3A2410', animated = true, heading = 1 }: {
  creature: LoadedCreature | null; size: number; mode?: ArtMode; sheen?: string[]; silhouette?: string; animated?: boolean
  heading?: number
}) {
  const focused = useFocused()
  const clock = useClock()
  const reduced = useReducedMotion()
  const active = animated && !reduced
  // Always a valid picture (empty until the art is loaded): Skia rejects a null picture mid-frame.
  const picture = useDerivedValue<SkPicture>(() => {
    const recorder = Skia.PictureRecorder()
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, size, size))
    if (creature) drawArt(canvas, creature, size, active ? clock.value / 1000 : 0, mode, sheen, silhouette, active, heading)
    return recorder.finishRecordingAsPicture()
  })
  if (!focused) return <View style={{ width: size, height: size }} />
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <Picture picture={picture} />
    </Canvas>
  )
}

const stills = new Map<string, string>()

/**
 * A still creature for dense grids: rendered once into an offscreen raster surface and shown as a plain image, so a
 * grid of 50 creatures costs no live GPU surfaces. Cached per species, size and mode.
 */
export function CreatureStill({ creature, size, mode = 'plain', sheen = [], silhouette = '#3A2410' }: {
  creature: LoadedCreature | null; size: number; mode?: ArtMode; sheen?: string[]; silhouette?: string
}) {
  const uri = useMemo(() => {
    if (!creature) return null
    const key = [creature.mint, Math.round(size), mode, sheen.join(','), silhouette].join('|')
    const hit = stills.get(key)
    if (hit) return hit
    const scale = 2
    const surface = Skia.Surface.Make(Math.round(size * scale), Math.round(size * scale))
    if (!surface) return null
    const canvas = surface.getCanvas()
    canvas.scale(scale, scale)
    canvas.drawPicture(createPicture((recording) => drawArt(recording, creature, size, 0, mode, sheen, silhouette, false, 1),
      Skia.XYWHRect(0, 0, size, size)))
    const data = `data:image/png;base64,${surface.makeImageSnapshot().encodeToBase64()}`
    stills.set(key, data)
    if (stills.size > 160) stills.delete(stills.keys().next().value!)
    return data
  }, [creature, size, mode, sheen, silhouette])
  return uri
    ? <Image source={{ uri }} style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
    : <View style={{ width: size, height: size }} />
}
