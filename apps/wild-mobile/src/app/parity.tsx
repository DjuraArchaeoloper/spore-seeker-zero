import { useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { View } from 'react-native'
import { OrganismRenderer } from '@/features/companion/organism-renderer'
import { CreatureArt, useCreature } from '@/features/creatures/creature-canvas'

/**
 * Hidden parity screen for web-vs-Seeker and SPØR-vs-WILD screenshots.
 *  spor-wild://parity?mint=<mint>&size=300      one WILD species still (time 0, heading 1, field tier) on white
 *  spor-wild://parity?genome=<hex>&size=300     one SPØR organism through the ported renderer, still, on SPØR's dark ground
 */
export default function Parity() {
  const { mint, genome, size } = useLocalSearchParams<{ mint?: string; genome?: string; size?: string }>()
  const units = Math.min(600, Math.max(50, Number(size) || 300))
  const creature = useCreature(genome ? null : mint ?? null)
  if (genome && /^[0-9a-f]{32}$/i.test(genome)) {
    return (
      <View style={{ flex: 1, backgroundColor: '#05070F', alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar hidden />
        <OrganismRenderer genome={genome} size={units} animated={false} />
      </View>
    )
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
      <StatusBar hidden />
      <View style={{ width: units, height: units, backgroundColor: '#FFFFFF' }}>
        <CreatureArt creature={creature} size={units} animated={false} />
      </View>
    </View>
  )
}
