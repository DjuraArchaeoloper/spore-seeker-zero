import {
  Canvas, Group, Image, LinearGradient, Path, Picture, RadialGradient, Rect, Skia, useClock, useImage, vec,
} from '@shopify/react-native-skia'
import { useMemo } from 'react'
import { View } from 'react-native'
import { useDerivedValue, useReducedMotion } from 'react-native-reanimated'
import type { HabitatId } from '@/features/game/api'
import { useFocused } from '@/features/look/use-focused'
import { world } from './world'

/* eslint-disable @typescript-eslint/no-require-imports */
const PLATES: Record<HabitatId, number> = {
  shoals: require('../../../assets/habitats/shoals.webp'),
  reef: require('../../../assets/habitats/reef.webp'),
  storm: require('../../../assets/habitats/storm.webp'),
  deep: require('../../../assets/habitats/deep.webp'),
}
const FRONTS: Record<HabitatId, number> = {
  shoals: require('../../../assets/habitats/shoals-front.webp'),
  reef: require('../../../assets/habitats/reef-front.webp'),
  storm: require('../../../assets/habitats/storm-front.webp'),
  deep: require('../../../assets/habitats/deep-front.webp'),
}
/* eslint-enable @typescript-eslint/no-require-imports */

const PLATE_W = 720
const PLATE_H = 1600
const MOTES = 34

export type SceneMood = 'field' | 'encounter' | 'reveal'

/**
 * A habitat as a lit, layered painted scene (docs/design/POLISH.md): the graded plate (far, slow drift), light shafts
 * from the upper left, drifting motes, the foreground ledge (near, faster parallax), a vignette that frames the
 * middle, and per-habitat accents (Storm Belt flickers). Everything is drawn on the UI thread; nothing allocates per
 * frame except the mote picture. `encounter` dims the edges around a spotlight; `reveal` brightens and widens rays.
 */
export function HabitatScene({ habitat, width, height, mood = 'field', focus = { x: 0.5, y: 0.42 } }: {
  habitat: HabitatId; width: number; height: number; mood?: SceneMood; focus?: { x: number; y: number }
}) {
  const focused = useFocused()
  const clock = useClock()
  const reduced = useReducedMotion()
  const plate = useImage(PLATES[habitat])
  const front = useImage(FRONTS[habitat])
  const look = world[habitat]

  // Cover-fit the 720x1600 plate, with a little overscan so the drift never shows an edge.
  const scale = Math.max(width / PLATE_W, height / PLATE_H) * 1.06
  const plateW = PLATE_W * scale
  const plateH = PLATE_H * scale
  const baseX = (width - plateW) / 2
  const baseY = height - plateH + 6

  const drift = useDerivedValue(() => {
    const t = reduced ? 0 : clock.value / 1000
    return [{ translateX: Math.sin(t * 0.07) * 9 }, { translateY: Math.sin(t * 0.05 + 1) * 6 }]
  })
  const near = useDerivedValue(() => {
    const t = reduced ? 0 : clock.value / 1000
    return [{ translateX: Math.sin(t * 0.07 + 0.4) * 20 }, { translateY: Math.sin(t * 0.05 + 1.4) * 4 }]
  })

  // Three soft shafts from the upper left, each breathing on its own period.
  const shafts = useMemo(() => [0.08, 0.3, 0.55].map((start, i) => {
    const path = Skia.PathBuilder.Make()
    const top = width * start
    const spread = width * (0.16 + i * 0.05)
    path.moveTo(top, -20)
    path.lineTo(top + spread, -20)
    path.lineTo(top + spread * 2.6 + width * 0.35, height * 0.95)
    path.lineTo(top + width * 0.35, height * 0.95)
    path.close()
    return path.build()
  }), [width, height])
  const shaftBase = look.shaft.strength * (mood === 'reveal' ? 1.5 : mood === 'encounter' ? 0.7 : 1)
  const shaftAlpha = [useShaft(clock, 0, shaftBase, reduced), useShaft(clock, 1, shaftBase, reduced), useShaft(clock, 2, shaftBase, reduced)]

  const motes = useMemo(() => Array.from({ length: MOTES }, (_, i) => {
    const r = (n: number) => { const x = Math.sin(i * 91.17 + n * 13.3) * 43758.5453; return x - Math.floor(x) }
    return { x: r(1), y: r(2), speed: 0.006 + r(3) * 0.014, size: 1 + r(4) * 2.6, sway: r(5) * 6.28, depth: r(6) }
  }), [])
  const motePaint = useMemo(() => Skia.Paint(), [])
  const moteColor = useMemo(() => Skia.Color(look.mote), [look.mote])
  const motePicture = useDerivedValue(() => {
    const recorder = Skia.PictureRecorder()
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height))
    const t = reduced ? 0 : clock.value / 1000
    motePaint.setColor(moteColor)
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i]
      const y = ((m.y - t * m.speed) % 1 + 1) % 1
      const x = m.x + Math.sin(t * 0.4 + m.sway) * 0.012
      motePaint.setAlphaf((0.18 + m.depth * 0.5) * (y < 0.1 ? y * 10 : 1))
      canvas.drawCircle(x * width, y * height, m.size * (0.6 + m.depth), motePaint)
    }
    return recorder.finishRecordingAsPicture()
  })

  // Storm Belt: rare double flashes of sheet lightning across the top of the scene.
  const flicker = useDerivedValue(() => {
    if (!look.lightning || reduced) return 0
    const t = clock.value / 1000
    const phase = t % 9
    if (phase > 6.2 && phase < 6.32) return 0.32
    if (phase > 6.42 && phase < 6.5) return 0.2
    return 0
  })

  if (!focused) return <View style={{ position: 'absolute', width, height, backgroundColor: look.base }} />
  const spot = vec(width * focus.x, height * focus.y)
  return (
    <Canvas style={{ position: 'absolute', width, height }} pointerEvents="none">
      <Rect x={0} y={0} width={width} height={height} color={look.base} />
      {plate ? (
        <Group transform={drift}>
          <Image image={plate} x={baseX} y={baseY} width={plateW} height={plateH} fit="fill" />
        </Group>
      ) : null}
      {shafts.map((path, i) => (
        <Group key={i} blendMode="screen" opacity={shaftAlpha[i]}>
          <Path path={path}>
            <LinearGradient start={vec(width * 0.2, 0)} end={vec(width * 0.7, height * 0.9)} colors={[look.shaft.color, 'transparent']} />
          </Path>
        </Group>
      ))}
      <Picture picture={motePicture} />
      {front ? (
        <Group transform={near}>
          <Image image={front} x={baseX - 12} y={height - front.height() * scale + 10} width={plateW + 24} height={front.height() * scale} fit="fill" />
        </Group>
      ) : null}
      {look.lightning ? <Rect x={0} y={0} width={width} height={height * 0.6} color={look.shaft.color} opacity={flicker} blendMode="screen" /> : null}
      {mood === 'encounter' ? (
        <Rect x={0} y={0} width={width} height={height}>
          <RadialGradient c={spot} r={Math.max(width, height) * 0.62} colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.05)', look.vignette]} positions={[0, 0.38, 1]} />
        </Rect>
      ) : (
        <Rect x={0} y={0} width={width} height={height}>
          <RadialGradient c={vec(width / 2, height * 0.46)} r={Math.max(width, height) * 0.72} colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0)', look.vignette]} positions={[0, 0.55, 1]} />
        </Rect>
      )}
      {mood === 'reveal' ? (
        <Rect x={0} y={0} width={width} height={height} blendMode="screen">
          <RadialGradient c={vec(width / 2, height * 0.32)} r={width * 0.9} colors={[look.glow, 'rgba(0,0,0,0)']} />
        </Rect>
      ) : null}
    </Canvas>
  )
}

/** One shaft's breathing opacity: each on its own period so the light never pulses in sync. */
function useShaft(clock: ReturnType<typeof useClock>, i: number, base: number, reduced: boolean) {
  return useDerivedValue(() => {
    const t = reduced ? 0 : clock.value / 1000
    return base * (0.55 + 0.45 * Math.sin(t * (0.21 + i * 0.07) + i * 2.1))
  })
}
