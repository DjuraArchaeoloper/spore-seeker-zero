import { useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { View } from 'react-native'
import { CreatureArt, useCreature } from '@/features/creatures/creature-canvas'

/**
 * Hidden parity screen: spor-wild://parity?mint=<mint>&size=300. Draws one species still (time 0, heading 1,
 * field tier) centred on white, matching the web dev page /parity, for web-vs-Seeker screenshots.
 */
export default function Parity() {
  const { mint, size } = useLocalSearchParams<{ mint?: string; size?: string }>()
  const units = Math.min(600, Math.max(50, Number(size) || 300))
  const creature = useCreature(mint ?? null)
  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
      <StatusBar hidden />
      <View style={{ width: units, height: units, backgroundColor: '#FFFFFF' }}>
        <CreatureArt creature={creature} size={units} animated={false} />
      </View>
    </View>
  )
}
