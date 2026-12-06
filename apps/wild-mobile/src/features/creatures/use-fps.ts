import { useEffect, useState } from 'react'
import { useFrameCallback, useSharedValue } from 'react-native-reanimated'

/**
 * Measures UI-thread frames (the thread that rebuilds the creature pictures). Reports the mean FPS and the slowest
 * frame of each 5-second window to the console (`adb logcat -s ReactNativeJS`) and to the caller.
 */
export function useUiFps(enabled: boolean, label: string) {
  const frames = useSharedValue(0)
  const worst = useSharedValue(0)
  const [report, setReport] = useState<{ fps: number; worstMs: number } | null>(null)
  useFrameCallback((frame) => {
    'worklet'
    frames.value += 1
    if (frame.timeSincePreviousFrame !== null && frame.timeSincePreviousFrame > worst.value) worst.value = frame.timeSincePreviousFrame
  }, enabled)
  useEffect(() => {
    if (!enabled) return
    const window = 5000
    const timer = setInterval(() => {
      const next = { fps: Math.round((frames.value / window) * 10000) / 10, worstMs: Math.round(worst.value) }
      frames.value = 0
      worst.value = 0
      setReport(next)
      console.log(`[wild-fps] ${label} fps=${next.fps} worst=${next.worstMs}ms`)
    }, window)
    return () => clearInterval(timer)
  }, [enabled, frames, worst, label])
  return report
}
