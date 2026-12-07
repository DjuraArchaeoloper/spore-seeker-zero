import { useEffect } from 'react'

/**
 * Whether a sheet (a transparent modal such as Save your collection) is open. The screen underneath stays visible
 * behind a sheet, so its Skia scenes must keep rendering instead of unmounting like screens that are fully covered.
 */
let open = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())

export const sheetOpen = () => open > 0

export function onSheetChange(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Call from a sheet screen: marks a sheet as open for as long as the screen is mounted. */
export function useSheetPresence() {
  useEffect(() => {
    open++
    emit()
    return () => {
      open--
      emit()
    }
  }, [])
}
