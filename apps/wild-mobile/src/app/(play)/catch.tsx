import { router, useLocalSearchParams } from 'expo-router'
import { Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CreatureScene, useCreatures } from '@/features/creatures/creature-canvas'
import { useUiFps } from '@/features/creatures/use-fps'
import { useGame } from '@/features/game/game-provider'
import { relativeTime } from '@/features/look/tokens'
import { useLook } from '@/features/look/use-look'
import { Backdrop, Display, PrimaryButton } from '@/features/look/ui'

/** Today's habitat, alive. (The full habitat explorer is Run 2, after a design variant is chosen.) */
export default function Catch() {
  const look = useLook()
  const { world, nextSighting, begin } = useGame()
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const habitat = world?.habitats.find((h) => h.daily) ?? world?.habitats[0]
  const creatures = useCreatures((habitat?.sightings ?? []).filter((s) => s.species).slice(0, 10).map((s) => s.mint))
  const accent = look.habitats[habitat?.id ?? 'reef']
  const next = nextSighting()
  // ?fps=N renders N creatures and reports UI-thread frame rate (performance check on the Seeker).
  const { fps } = useLocalSearchParams<{ fps?: string }>()
  const probe = /^\d+$/.test(fps ?? '') ? Math.min(24, Number(fps)) : 0
  const all = (world?.habitats ?? []).flatMap((h) => h.sightings).filter((s) => s.species)
  const crowd = useCreatures(probe ? all.slice(0, probe).map((s) => s.mint) : [])
  const report = useUiFps(probe > 0, `${probe} creatures`)
  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      <Backdrop look={look} width={width} height={height} accent={accent.color} horizon={0.55} />
      <View style={{ position: 'absolute', top: height * 0.2, left: 0 }}>
        <CreatureScene creatures={probe ? crowd : creatures} width={width} height={height * 0.5} radius={44} />
      </View>
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 22, gap: 4 }}>
        <Text style={{ fontFamily: look.textHeavy, fontSize: 13, color: look.ink, letterSpacing: 1 }}>TODAY&apos;S HABITAT</Text>
        <Display look={look} size={36}>{accent.label}</Display>
        <Text style={{ fontFamily: look.textBold, fontSize: 14, color: look.ink, opacity: 0.75 }}>
          {probe ? `${crowd.length} creatures · ${report ? `${report.fps} fps, worst ${report.worstMs} ms` : 'measuring…'}` : habitat ? `${habitat.sightings.length} creatures · seen ${relativeTime(habitat.observedAt)} · CoinGecko` : 'Looking for creatures…'}
        </Text>
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ paddingHorizontal: 22, paddingBottom: 20 }}>
        <PrimaryButton look={look} label="Catch" disabled={!next} onPress={() => { if (next) { begin(next); router.push('/encounter') } }} />
      </View>
    </View>
  )
}
