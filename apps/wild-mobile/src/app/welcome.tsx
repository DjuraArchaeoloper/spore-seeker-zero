import { router } from 'expo-router'
import { Text, View, useWindowDimensions } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CreatureScene, useCreatures } from '@/features/creatures/creature-canvas'
import { useGame } from '@/features/game/game-provider'
import { useLook } from '@/features/look/use-look'
import { Backdrop, Display, OutlinedTitle, PrimaryButton, usePop } from '@/features/look/ui'

/**
 * 00:00. One sentence, real creatures already moving, one action. No menus, no account, no wallet.
 */
export default function Welcome() {
  const look = useLook()
  const { world, error, nextSighting, begin, refreshWorld } = useGame()
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const sightings = (world?.habitats ?? []).flatMap((habitat) => habitat.sightings.filter((s) => s.species))
  const daily = world?.habitats.find((habitat) => habitat.daily)
  const accent = look.habitats[daily?.id ?? 'reef'].color
  const creatures = useCreatures(sightings.slice(0, 8).map((s) => s.mint))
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
    router.push('/encounter')
  }

  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      <Backdrop look={look} width={width} height={height} accent={accent} horizon={0.6} />
      <View style={{ position: 'absolute', top: height * 0.16, left: 0 }}>
        <CreatureScene creatures={creatures} width={width} height={height * 0.5} radius={52} top={0.2} bottom={0.9} />
      </View>
      <View style={{ paddingTop: insets.top + 14, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: look.display, fontSize: 20, color: look.ink, letterSpacing: 1 }}>SPØR WILD</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: look.card, borderWidth: 2, borderColor: look.ink, borderRadius: 14, paddingHorizontal: 10, height: 28 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: live ? '#2BD46A' : '#C9B9A6' }} />
          <Text style={{ fontFamily: look.textHeavy, fontSize: 12, color: look.ink }}>{live ? `${live} out right now` : 'Waking up…'}</Text>
        </View>
      </View>

      <View style={{ flex: 1 }} />

      <View style={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 22, gap: 14 }}>
        <Animated.View style={headline}>
          {look.variant === 'A' ? (
            <View style={{ backgroundColor: look.card, borderWidth: look.outline, borderColor: look.ink, borderRadius: look.radius, padding: 18, transform: [{ rotate: '-1.5deg' }] }}>
              <Display look={look} size={44}>Every token is a creature.</Display>
              <Text style={{ fontFamily: look.textBold, fontSize: 17, lineHeight: 23, color: look.muted, marginTop: 8 }}>
                Real Solana tokens roam here as creatures. Catch them all. Free to play.
              </Text>
            </View>
          ) : (
            <View style={{ alignItems: 'center', gap: 6 }}>
              <OutlinedTitle lines={['Every token', 'is a creature.']} size={40} fill="#FFFFFF" ink={look.ink} width={width - 44} />
              <View style={{ backgroundColor: look.card, borderWidth: 3, borderColor: look.ink, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 }}>
                <Text style={{ fontFamily: look.textBold, fontSize: 16, lineHeight: 22, color: look.ink, textAlign: 'center' }}>
                  Real Solana tokens roam here as creatures. Catch them all. Free to play.
                </Text>
              </View>
            </View>
          )}
        </Animated.View>
        <Animated.View style={action}>
          <PrimaryButton look={look} label={first || !world ? 'Catch your first creature' : 'Find creatures'} onPress={start} disabled={!world && !error} />
        </Animated.View>
        <Text style={{ fontFamily: look.text, fontSize: 12, color: look.ink, opacity: 0.7, textAlign: 'center' }}>
          {error ? `Can't reach the wild right now. ${error}` : 'Live market data: CoinGecko · Catching never buys a token'}
        </Text>
      </View>
    </View>
  )
}
