import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'

/**
 * Whether this screen is on top. Skia canvases on screens underneath are unmounted: each canvas holds a GPU surface,
 * and an animated scene left running on a hidden screen keeps rebuilding pictures for nothing.
 */
export function useFocused() {
  const [focused, setFocused] = useState(true)
  useFocusEffect(useCallback(() => {
    setFocused(true)
    return () => setFocused(false)
  }, []))
  return focused
}
