import { router } from 'expo-router'
import { useMemo } from 'react'
import { Text, View, useWindowDimensions } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CreatureScene, useCreatures } from '@/features/creatures/creature-canvas'
import { sightingMotion } from '@/features/creatures/expression'
import { useGame } from '@/features/game/game-provider'
import { look } from '@/features/look/tokens'
import { Card, Display, PrimaryButton, sceneText, TextButton, usePop } from '@/features/look/ui'
import { HabitatScene } from '@/features/world/habitat-scene'
import { world as habitatWorld } from '@/features/world/world'

/**
 * 00:00. One sentence, real creatures already moving, one action. No nav, no account, no wallet.
 */
export default function Welcome() {
  const { world, error, offline, nextSighting, begin, refreshWorld } = useGame()
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const sightings = useMemo(() => (world?.habitats ?? []).flatMap((habitat) => habitat.sightings.filter((s) => s.species && s.catchable)), [world])
  const daily = world?.habitats.find((habitat) => habitat.daily)
  // The first scene a player sees: today's expedition habitat, else the bright Hatchery Shoals.
  const scene = daily?.id ?? 'shoals'
  const creatures = useCreatures(sightings.slice(0, 8).map((s) => s.mint))
  const motion = useMemo(() => creatures.map((c) => sightingMotion(sightings.find((s) => s.mint === c.mint))), [creatures, sightings])
  const headline = usePop(120)
  const action = usePop(320)
  const first = nextSighting()
  const live = sightings.length

  const start = () => {
    if (!first) {
      void refreshWorld()
      return
    }
    begin(first)
    router.replace('/encounter')
  }

  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      <HabitatScene habitat={scene} width={width} height={height} />
      <View style={{ position: 'absolute', top: height * 0.16, left: 0 }}>
        <CreatureScene creatures={creatures} motion={motion} width={width} height={height * 0.5} radius={52} top={0.2} bottom={0.9} light={{ rim: habitatWorld[scene].rim, bounce: habitatWorld[scene].bounce.color, bounceAmount: habitatWorld[scene].bounce.amount, rimPass: false }} />
      </View>
      <View style={{ paddingTop: insets.top + 14, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[{ fontFamily: look.display, fontSize: 22, letterSpacing: 1.5 }, sceneText]}>SPØR WILD</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: look.card, borderWidth: 2, borderColor: look.ink, borderRadius: 14, paddingHorizontal: 10, height: 28 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: live ? look.good : '#C9B9A6' }} />
          <Text style={{ fontFamily: look.textHeavy, fontSize: 12, color: look.ink }}>{live ? `${live} out right now` : offline ? 'Offline' : 'Waking up…'}</Text>
        </View>
      </View>

      <View style={{ flex: 1 }} />

      <View style={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 12, gap: 12 }}>
        <Animated.View style={headline}>
          <Card tilt={-1.5} pad={18}>
            <Display size={44}>Every token is a creature.</Display>
            <Text style={{ fontFamily: look.textBold, fontSize: 17, lineHeight: 23, color: look.muted, marginTop: 8 }}>
              Real Solana tokens roam here as creatures. Catch them all. Free to play.
            </Text>
          </Card>
        </Animated.View>
        <Animated.View style={action}>
          <PrimaryButton label={first ? 'Catch your first creature' : error ? 'Try again' : 'Finding creatures…'} onPress={start} disabled={!first && !error} />
        </Animated.View>
        <Text style={[{ fontFamily: look.textBold, fontSize: 12, textAlign: 'center' }, sceneText]}>
          {error && !first ? (offline ? "You're offline. Creatures appear once you're back online." : `Can't reach the wild right now. ${error}`)
            : 'Live market data from CoinGecko · Catching never buys a token'}
        </Text>
        <TextButton label="Already playing? Restore with your wallet" onPress={() => router.push('/save')} color="#FFFFFF" />
      </View>
    </View>
  )
}
