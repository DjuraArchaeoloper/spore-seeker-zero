import {
  BlendMode, Canvas, Picture, Skia, TileMode, createPicture, useClock, type SkPicture,
} from '@shopify/react-native-skia'
import { useEffect, useMemo, useState } from 'react'
import { Image, Pressable, View } from 'react-native'
import { useDerivedValue, useReducedMotion } from 'react-native-reanimated'
import { useFocused } from '@/features/look/use-focused'
import { lookMatrix, type FieldMotion, type LivingLook } from './expression'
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
/**
 * Where creature i swims at time t. tempo and sway come from its pool's readings (features/creatures/expression.ts,
 * the web's habitatPosition rule): tempo scales its clock, sway its drift. Both are 1 when readings are missing.
 */
function fieldPosition(seed: number, i: number, count: number, time: number, width: number, height: number, top: number, bottom: number, radius: number,
  tempo = 1, sway = 1) {
  'worklet'
  const t = time * tempo
  const lane = (i + 0.5) / count
  const speed = 0.16 + fraction(seed * 7.3) * 0.12
  const drift = Math.sin(t * speed + seed * 3)
  const depth = fraction(lane * 0.61 + seed * 0.21)
  return {
    x: width * (0.1 + 0.8 * fraction(lane + seed * 0.37)) + drift * width * 0.12 * sway,
    y: height * (top + (bottom - top) * depth) + Math.sin(t * speed * 1.7 + seed) * height * 0.025,
    heading: Math.cos(t * speed + seed * 3) >= 0 ? 1 : -1,
    // Nearer (lower) creatures are larger: a depth cue that sits them in the scene instead of on a flat plane.
    size: radius * (0.82 + fraction(seed * 2.1) * 0.36) * (0.78 + depth * 0.44),
    depth,
  }
}

/** Habitat light for grounding creatures: rim from the upper left, a slight environment bounce, a contact shadow. */
/**
 * rim: false skips the rim-light pass. The rim draws the creature a second time, which doubles the UI-thread
 * recording cost, so the 12-creature field keeps only the shadow and bounce (measured on the Seeker: 92 vs 120 FPS).
 * The hero creature in encounter and reveal keeps it.
 */
export type CreatureLight = { rim: string; bounce: string; bounceAmount: number; rimPass?: boolean; shadow?: boolean }

/** Paints for grounded creatures. Built once per light; shared with the UI thread. */
export function useLightPaints(light: CreatureLight | undefined) {
  return useMemo(() => {
    if (!light) return null
    const shadow = Skia.Paint()
    shadow.setShader(Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, 1,
      [Skia.Color('rgba(0,0,0,0.42)'), Skia.Color('rgba(0,0,0,0.16)'), Skia.Color('rgba(0,0,0,0)')], [0, 0.55, 1], TileMode.Clamp))
    const rim = Skia.Paint()
    rim.setColorFilter(Skia.ColorFilter.MakeBlend(Skia.Color(light.rim), BlendMode.SrcIn))
    rim.setAlphaf(0.8)
    const body = Skia.Paint()
    const [r, g, b] = Array.from(Skia.Color(light.bounce))
    const a = light.bounceAmount
    body.setColorFilter(Skia.ColorFilter.MakeMatrix([1 - a, 0, 0, 0, a * r, 0, 1 - a, 0, 0, a * g, 0, 0, 1 - a, 0, a * b, 0, 0, 0, 1, 0]))
    return { shadow, rim, body, rimPass: light.rimPass !== false, shadowPass: light.shadow !== false }
  }, [light?.rim, light?.bounce, light?.bounceAmount, light?.rimPass, light?.shadow]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Draws one creature grounded in the scene: contact shadow below, rim light sliver behind, environment-tinted body. */
export function paintGrounded(canvas: ReturnType<ReturnType<typeof Skia.PictureRecorder>['beginRecording']>, creature: LoadedCreature,
  x: number, y: number, size: number, heading: number, t: number, plain: ReturnType<typeof Skia.Paint>,
  paints: ReturnType<typeof useLightPaints>, reduced: boolean, shadowDrop = 1.05) {
  'worklet'
  if (!paints) {
    paintCreature(canvas, creature, x, y, size, heading, t, plain, 1, 'field', reduced)
    return
  }
  if (paints.shadowPass) {
    canvas.save()
    canvas.translate(x, y + size * shadowDrop)
    canvas.scale(size * 0.95, size * 0.2)
    canvas.drawCircle(0, 0, 1, paints.shadow)
    canvas.restore()
  }
  if (paints.rimPass) {
    const rimOffset = Math.max(1.5, size * 0.045)
    paintCreature(canvas, creature, x - rimOffset, y - rimOffset, size, heading, t, paints.rim, 1, 'field', reduced)
  }
  paintCreature(canvas, creature, x, y, size, heading, t, paints.body, 1, 'field', reduced)
}

/**
 * A living field: each creature wanders on its own path (seeded from its genome), facing where it swims, drawn back
 * to front with depth scale, and (given the habitat light) grounded with a contact shadow, rim light and bounce.
 * The whole scene is one Skia picture rebuilt on the UI thread every frame. With onPick, tapping a creature picks it.
 */
export function CreatureScene({ creatures, width, height, radius = 46, top = 0.18, bottom = 0.86, onPick, light, motion }: {
  creatures: LoadedCreature[]; width: number; height: number; radius?: number; top?: number; bottom?: number
  onPick?: (creature: LoadedCreature) => void; light?: CreatureLight
  /** Per-creature tempo and sway from live readings, aligned with creatures. Missing entries move at the neutral pace. */
  motion?: FieldMotion[]
}) {
  const focused = useFocused()
  const clock = useClock()
  const reduced = useReducedMotion()
  const paint = useMemo(() => Skia.Paint(), [])
  const paints = useLightPaints(light)
  const picture = useDerivedValue(() => {
    const recorder = Skia.PictureRecorder()
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height))
    const t = reduced ? 0 : clock.value / 1000
    const count = creatures.length
    // Back to front by y. An insertion sort: callbacks passed to Array.sort are not worklets on the UI runtime.
    const order: { i: number; y: number }[] = []
    for (let i = 0; i < count; i++) {
      const m = motion?.[i]
      const at = fieldPosition(creatures[i].rig.phase, i, count, t, width, height, top, bottom, radius, m?.tempo ?? 1, m?.sway ?? 1)
      let k = order.length
      order.push({ i, y: at.y })
      while (k > 0 && order[k - 1].y > at.y) {
        order[k] = order[k - 1]
        k--
      }
      order[k] = { i, y: at.y }
    }
    for (let k = 0; k < count; k++) {
      const creature = creatures[order[k].i]
      const m = motion?.[order[k].i]
      const tempo = m?.tempo ?? 1
      const at = fieldPosition(creature.rig.phase, order[k].i, count, t, width, height, top, bottom, radius, tempo, m?.sway ?? 1)
      paintGrounded(canvas, creature, at.x, at.y, at.size, at.heading, t * tempo + creature.rig.phase, paint, paints, reduced)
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
      const m = motion?.[i]
      const at = fieldPosition(creature.rig.phase, i, creatures.length, t, width, height, top, bottom, radius, m?.tempo ?? 1, m?.sway ?? 1)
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
export function CreatureArt({ creature, size, mode = 'plain', sheen = [], silhouette = '#3A2410', animated = true, heading = 1, light, look, glow }: {
  creature: LoadedCreature | null; size: number; mode?: ArtMode; sheen?: string[]; silhouette?: string; animated?: boolean
  heading?: number; light?: CreatureLight
  /** Living expression from current vs archived readings (expression.ts); absent or neutral draws the creature as is. */
  look?: LivingLook
  /** Colour of the bloom behind the creature when it has a look. */
  glow?: string
}) {
  const focused = useFocused()
  const clock = useClock()
  const reduced = useReducedMotion()
  const active = animated && !reduced
  const paints = useLightPaints(light)
  const plain = useMemo(() => Skia.Paint(), [])
  // The web's portrait: hue/saturation/brightness filter, scale 1 + energy * 0.28, bloom max(0.12, 0.48 + energy * 0.38).
  const expressive = Boolean(look && (look.energy !== 0 || look.chroma !== 0 || look.tempo !== 1))
  const filter = useMemo(() => {
    if (!look || !expressive) return null
    const paint = Skia.Paint()
    paint.setColorFilter(Skia.ColorFilter.MakeMatrix(lookMatrix(look)))
    return paint
  }, [look, expressive])
  const bloom = useMemo(() => {
    if (!look || !expressive) return null
    const paint = Skia.Paint()
    const color = Skia.Color(glow ?? '#FFE9A8')
    paint.setShader(Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, 1, [color, Skia.Color('rgba(255,255,255,0)')], [0, 1], TileMode.Clamp))
    paint.setAlphaf(Math.max(0.12, 0.48 + look.energy * 0.38) * 0.7)
    return paint
  }, [look, expressive, glow])
  const tempo = look?.tempo ?? 1
  const scale = expressive && look ? 1 + look.energy * 0.28 : 1
  // Always a valid picture (empty until the art is loaded): Skia rejects a null picture mid-frame.
  const picture = useDerivedValue<SkPicture>(() => {
    const recorder = Skia.PictureRecorder()
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, size, size))
    const t = active ? (clock.value / 1000) * tempo : 0
    if (bloom) {
      canvas.save()
      canvas.translate(size / 2, size * 0.46)
      canvas.scale(size * 0.48 * scale, size * 0.48 * scale)
      canvas.drawCircle(0, 0, 1, bloom)
      canvas.restore()
    }
    if (filter) canvas.saveLayer(filter)
    // Room for scale up to 1.28 inside the square: the base radius shrinks a little when the creature is expressive.
    const r = (filter ? size * 0.36 : size * 0.4) * scale
    if (creature && paints && mode === 'plain') paintGrounded(canvas, creature, size / 2, size * 0.46, r, heading, t, plain, paints, !active, 1.12)
    else if (creature) {
      if (scale !== 1) {
        canvas.save()
        canvas.translate(size / 2, size / 2)
        canvas.scale(scale * 0.92, scale * 0.92)
        canvas.translate(-size / 2, -size / 2)
      }
      drawArt(canvas, creature, size, t, mode, sheen, silhouette, active, heading)
      if (scale !== 1) canvas.restore()
    }
    if (filter) canvas.restore()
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
