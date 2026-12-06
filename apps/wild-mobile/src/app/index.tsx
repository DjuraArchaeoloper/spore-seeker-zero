import { Redirect } from 'expo-router'
import { View } from 'react-native'
import { flags, useGame } from '@/features/game/game-provider'
import { look } from '@/features/look/tokens'

/**
 * Returning players (anything caught on this phone before) skip Welcome and land on Catch at once, even offline.
 * A first launch waits for the collection check, so a reinstall that restores nothing still sees Welcome.
 */
export default function Entry() {
  const { collection, error } = useGame()
  if (flags.get('returning')) return <Redirect href="/catch" />
  if (!collection && !error) return <View style={{ flex: 1, backgroundColor: look.paper }} />
  return <Redirect href={collection && collection.collected > 0 ? '/catch' : '/welcome'} />
}
