import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, Text, View, useWindowDimensions } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CreatureArt, useCreature } from '@/features/creatures/creature-canvas'
import { flags, useGame } from '@/features/game/game-provider'
import { nextObjective } from '@/features/game/objective'
import { Confetti } from '@/features/look/confetti'
import { look, relativeTime, symbolOf } from '@/features/look/tokens'
import { Attribution, Backdrop, Body, Card, Chip, DISCLAIMER, Display, PrimaryButton, TextButton, usePop } from '@/features/look/ui'

/**
 * 00:20 – 00:30. The catch, named by the real token, as a die-cut holo sticker slapped into the album; then the
 * count, the next objective from the server's progression, and one button: Catch another. The nav is visible from here.
 */
export default function Reveal() {
  const { lastCatch, nextSighting, begin, me } = useGame()
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const creature = useCreature(lastCatch?.species.mint)
  const slap = useSharedValue(0)
  const fold = useSharedValue(1)
  const title = usePop(60)
  const footer = usePop(700)
  const [askSave, setAskSave] = useState(false)
  const key = lastCatch ? `${lastCatch.species.mint}:${lastCatch.progress.total}` : ''

  useEffect(() => {
    if (!lastCatch) return
    // Peel and pop: the sticker comes in lifted and tilted, slaps flat onto the page (heavy tick), its corner settles.
    slap.value = 0
    fold.value = 1
    slap.value = withDelay(160, withSpring(1, { damping: 11, stiffness: 210, mass: 0.7 }))
    fold.value = withDelay(620, withTiming(0, { duration: 380, easing: Easing.out(Easing.back(2)) }))
    const thud = setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), 330)
    // After the third catch, offer once to save the collection to a wallet.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-free: derived once per catch
    setAskSave(lastCatch.progress.total >= 3 && !me?.wallet && !flags.get('savePrompted'))
    return () => clearTimeout(thud)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  const cardStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, slap.value * 3),
    transform: [
      { translateY: (1 - slap.value) * -40 }, { rotate: `${-2 + (1 - slap.value) * -10}deg` }, { scale: 1 + (1 - slap.value) * 0.2 },
    ],
  }))
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: 0.18 + (1 - slap.value) * 0.2,
    transform: [{ translateY: 6 + (1 - slap.value) * 30 }, { scale: 1 - (1 - slap.value) * 0.08 }],
  }))
  const cornerStyle = useAnimatedStyle(() => ({ transform: [{ scale: fold.value }], opacity: fold.value }))

  if (!lastCatch) {
    return (
      <View style={{ flex: 1, backgroundColor: look.paper, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
        <Display size={28}>Nothing caught just now.</Display>
        <PrimaryButton label="Go catch one" onPress={() => router.navigate('/catch')} />
      </View>
    )
  }
  const { species, progress } = lastCatch
  const rarity = look.rarity[species.rarity]
  const habitat = look.habitats[lastCatch.habitat]
  const objective = nextObjective(progress)
  const finder = lastCatch.firstDiscovery
  const status = lastCatch.worldFirst
    ? 'World first! No explorer had caught this one before you.'
    : `First found by ${finder.handle ? `@${finder.handle}` : 'another explorer'} ${relativeTime(finder.discoveredAt)}.`
  const sheen = rarity.sheen
  const art = Math.min(width - 170, 176)

  const another = () => {
    const sighting = nextSighting(species.mint)
    if (sighting) {
      begin(sighting)
      router.push('/encounter')
    } else router.navigate('/catch')
  }
  const dismissSave = () => {
    flags.set('savePrompted', true)
    setAskSave(false)
  }

  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      <Backdrop width={width} height={height} accent={habitat.color} horizon={0.72} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingHorizontal: 20, paddingBottom: 12 }}>
        <Animated.View style={[{ alignItems: 'center' }, title]}>
          <Display size={38} lines={1} fit style={{ textAlign: 'center' }}>{`You caught ${symbolOf(species.symbol)}!`}</Display>
        </Animated.View>

        <View style={{ marginTop: 14 }}>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 8, right: 8, top: 0, bottom: 0, borderRadius: look.radius, backgroundColor: look.ink }, shadowStyle]} />
          <Animated.View style={cardStyle}>
            <Card pad={16} style={{ alignItems: 'center', gap: 8 }}>
              <View style={{ position: 'absolute', top: -14, alignSelf: 'center', width: 92, height: 26, backgroundColor: 'rgba(255,228,92,0.88)', transform: [{ rotate: '3deg' }] }} />
              <View style={{ width: art, height: art, borderRadius: look.radius - 6, backgroundColor: habitat.color, alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
                <CreatureArt creature={creature} size={art * 1.1} mode="sticker" sheen={sheen} />
                <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: -4, top: -4, width: 34, height: 34, backgroundColor: '#FFFFFF',
                  borderBottomLeftRadius: 10, borderWidth: 2, borderColor: look.ink, shadowColor: look.ink, elevation: 2 }, cornerStyle]} />
              </View>
              <View style={{ width: '100%', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: look.displayAlt, fontSize: 24, color: look.ink, includeFontPadding: false }}>{species.name}</Text>
                  <View style={{ backgroundColor: look.ink, borderRadius: 10, paddingHorizontal: 9, height: 28, justifyContent: 'center', flexShrink: 0 }}>
                    <Text numberOfLines={1} style={{ fontFamily: look.textHeavy, fontSize: 14, color: '#FFFFFF' }}>{symbolOf(species.symbol)}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Chip label={species.rarity} fill={rarity.fill} ink={rarity.ink} />
                  {lastCatch.worldFirst ? <Chip label="World first" fill={look.primary} ink={look.primaryInk} /> : null}
                  <Chip label={habitat.short} fill={habitat.color} />
                </View>
                <Body size={14} color={look.ink}>{lastCatch.rarityWords}</Body>
                <Body size={14} bold color={look.ink}>{status}</Body>
                {species.fact ? (
                  <View style={{ backgroundColor: look.paper, borderRadius: 14, padding: 12, gap: 2 }}>
                    <Body size={15} bold color={look.ink}>{species.fact.text}</Body>
                    <Attribution time={`Seen ${relativeTime(species.fact.observedAt)}`} />
                  </View>
                ) : null}
                <Body size={12}>{DISCLAIMER}</Body>
              </View>
            </Card>
          </Animated.View>
        </View>
      </ScrollView>

      {/* Bottom padding keeps the raised Scan button clear of the primary button. */}
      <Animated.View style={[{ paddingHorizontal: 20, paddingBottom: 46, gap: 10 }, footer]}>
        {askSave ? (
          <Card color="#E3F6FF" style={{ gap: 6 }}>
            <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>Save your {progress.total} creatures?</Text>
            <Body size={13}>Sign a free message with your wallet so your album comes back on any phone. No transaction, no fee.</Body>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <PrimaryButton small label="Save to wallet" onPress={() => { dismissSave(); router.push('/save') }} />
              </View>
              <TextButton label="Not now" onPress={dismissSave} />
            </View>
          </Card>
        ) : (
          <>
            <Card pad={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: look.textHeavy, fontSize: 16, color: look.ink }}>
                  {progress.total === 1 ? '1 creature collected' : `${progress.total} creatures collected`}
                </Text>
                <Text numberOfLines={2} style={{ fontFamily: look.textBold, fontSize: 13, lineHeight: 17, color: look.muted }}>Next: {objective.title}</Text>
              </View>
            </Card>
            <PrimaryButton label="Catch another" onPress={another} />
          </>
        )}
      </Animated.View>
      {lastCatch.worldFirst ? <Confetti key={key} width={width} height={height} /> : null}
    </View>
  )
}
