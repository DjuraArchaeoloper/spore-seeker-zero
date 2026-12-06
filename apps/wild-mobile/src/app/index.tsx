import { Redirect } from 'expo-router'
import { View } from 'react-native'
import { useGame } from '@/features/game/game-provider'

/** First launch goes to Welcome. Once anything is collected, the app opens on Catch. */
export default function Entry() {
  const { collection, error } = useGame()
  if (!collection && !error) return <View style={{ flex: 1, backgroundColor: '#FFF4DC' }} />
  return <Redirect href={collection && collection.collected > 0 ? '/catch' : '/welcome'} />
}
