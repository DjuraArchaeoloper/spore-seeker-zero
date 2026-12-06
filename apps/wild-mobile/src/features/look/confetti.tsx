import { Canvas, Picture, Skia, useClock } from '@shopify/react-native-skia'
import { useMemo } from 'react'
import { useDerivedValue, useReducedMotion, useSharedValue } from 'react-native-reanimated'

const COLORS = ['#FF5A36', '#FFD23F', '#3DD6A0', '#3E8BFF', '#FF5FA2', '#FFFFFF']
const LIFETIME = 3.2

/** A one-shot burst of paper confetti from the top of the screen (world-firsts only). Draws nothing once settled. */
export function Confetti({ width, height, count = 90 }: { width: number; height: number; count?: number }) {
  const clock = useClock()
  const reduced = useReducedMotion()
  const born = useSharedValue(-1)
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => {
    const r = (n: number) => {
      const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453
      return x - Math.floor(x)
    }
    return {
      x: r(1) * width, vx: (r(2) - 0.5) * 160, vy: 120 + r(3) * 260, delay: r(4) * 0.5,
      w: 7 + r(5) * 7, h: 10 + r(6) * 8, spin: (r(7) - 0.5) * 12, sway: r(8) * Math.PI * 2, color: Skia.Color(COLORS[i % COLORS.length]),
    }
  }), [count, width])
  const paint = useMemo(() => Skia.Paint(), [])
  const picture = useDerivedValue(() => {
    const recorder = Skia.PictureRecorder()
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height))
    if (born.value < 0) born.value = clock.value
    const t = (clock.value - born.value) / 1000
    if (!reduced && t < LIFETIME + 0.6) {
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i]
        const age = t - p.delay
        if (age <= 0) continue
        const x = p.x + p.vx * age + Math.sin(age * 3 + p.sway) * 18
        const y = -20 + p.vy * age + 140 * age * age
        if (y > height + 20) continue
        paint.setColor(p.color)
        paint.setAlphaf(Math.max(0, Math.min(1, (LIFETIME - age) / 0.6)))
        canvas.save()
        canvas.translate(x, y)
        canvas.rotate((p.spin * age * 180) / Math.PI, 0, 0)
        canvas.scale(1, Math.cos(age * 6 + p.sway))
        canvas.drawRect(Skia.XYWHRect(-p.w / 2, -p.h / 2, p.w, p.h), paint)
        canvas.restore()
      }
    }
    return recorder.finishRecordingAsPicture()
  })
  return (
    <Canvas style={{ position: 'absolute', left: 0, top: 0, width, height }} pointerEvents="none">
      <Picture picture={picture} />
    </Canvas>
  )
}
