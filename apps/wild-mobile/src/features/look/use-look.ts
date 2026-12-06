import { useLocalSearchParams } from 'expo-router'
import { useEffect } from 'react'
import { useGame } from '@/features/game/game-provider'
import { looks } from './tokens'

/** The active design variant. A `?look=A|B` deep-link parameter switches it (used to capture both variants). */
export function useLook() {
  const { variant, setVariant } = useGame()
  const { look } = useLocalSearchParams<{ look?: string }>()
  useEffect(() => {
    if ((look === 'A' || look === 'B') && look !== variant) setVariant(look)
  }, [look, variant, setVariant])
  return looks[(look === 'A' || look === 'B') ? look : variant]
}
