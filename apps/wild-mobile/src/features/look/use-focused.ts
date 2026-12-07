import { useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { onSheetChange, sheetOpen } from './sheets'

/** How long after losing focus to check whether a sheet opened on top (the sheet mounts just after the blur). */
const SHEET_SETTLE_MS = 150

/**
 * Whether this screen's Skia canvases should render. Canvases on screens underneath are unmounted: each canvas holds a
 * GPU surface, and an animated scene left running on a hidden screen keeps rebuilding pictures for nothing. The one
 * exception is a screen covered only by a sheet (a transparent modal): it is still visible, so it keeps rendering
 * until the sheet closes, instead of going blank behind it.
 */
export function useFocused() {
  const [visible, setVisible] = useState(true)
  const focused = useRef(true)
  const unsubscribe = useRef<(() => void) | undefined>(undefined)
  useFocusEffect(useCallback(() => {
    focused.current = true
    unsubscribe.current?.()
    unsubscribe.current = undefined
    setVisible(true)
    return () => {
      focused.current = false
      setTimeout(() => {
        if (focused.current) return
        if (!sheetOpen()) {
          setVisible(false)
          return
        }
        // Covered by a sheet: stay visible; once every sheet is gone and focus did not come back, unmount.
        unsubscribe.current = onSheetChange(() => {
          if (sheetOpen()) return
          unsubscribe.current?.()
          unsubscribe.current = undefined
          setTimeout(() => { if (!focused.current) setVisible(false) }, SHEET_SETTLE_MS)
        })
      }, SHEET_SETTLE_MS)
    }
  }, []))
  return visible
}
