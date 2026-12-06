import { router } from 'expo-router'
import { useEffect } from 'react'
import { Linking, Pressable, Text, View, useWindowDimensions } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CreatureArt, useCreature } from '@/features/creatures/creature-canvas'
import { useGame } from '@/features/game/game-provider'
import { relativeTime, type Look } from '@/features/look/tokens'
import { useLook } from '@/features/look/use-look'
import { Backdrop, Chip, Display, OutlinedTitle, PrimaryButton, StampBadge, usePop } from '@/features/look/ui'

const symbolOf = (symbol: string) => (symbol.startsWith('$') ? symbol : `$${symbol}`)

/**
 * 00:20 – 00:30. The catch, named by the real token, as a collectible worth a screenshot; then the next objective.
 */
export default function Reveal() {
  const look = useLook()
  const { lastCatch, nextSighting, begin } = useGame()
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const creature = useCreature(lastCatch?.species.mint)
  const card = useSharedValue(0)
  const title = usePop(80)
  const footer = usePop(520)
  useEffect(() => {
    card.value = withDelay(180, withSpring(1, { damping: 13, stiffness: 170, mass: 0.8 }))
  }, [card])
  const cardStyle = useAnimatedStyle(() => ({
    opacity: card.value,
    transform: [{ translateY: (1 - card.value) * 120 }, { rotate: `${(1 - card.value) * 9 + (look.variant === 'A' ? -2.5 : 0)}deg` }, { scale: 0.85 + card.value * 0.15 }],
  }))

  if (!lastCatch) {
    return <View style={{ flex: 1, backgroundColor: look.paper }} />
  }
  const { species, progress } = lastCatch
  const rarity = look.rarity[species.rarity]
  const habitat = look.habitats[lastCatch.habitat]
  const total = progress.total
  const dailyLeft = Math.max(0, progress.daily.goal - progress.daily.seen.length)
  const objective = progress.daily.goal > 0 && dailyLeft > 0
    ? `Catch ${dailyLeft} more in ${look.habitats[progress.daily.habitat].label} today`
    : `Catch ${Math.max(1, 3 - total)} more to fill your first page`
  const status = lastCatch.worldFirst
    ? 'World first! No explorer had caught this one.'
    : `First found ${relativeTime(lastCatch.firstDiscovery.discoveredAt)}${lastCatch.firstDiscovery.handle ? ` by @${lastCatch.firstDiscovery.handle}` : ''}`
  const next = () => {
    const sighting = nextSighting()
    if (sighting) {
      begin(sighting)
      router.replace('/encounter')
    } else router.replace('/catch')
  }
  const art = Math.min(width - 120, 250)

  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      <Backdrop look={look} width={width} height={height} accent={habitat.color} horizon={0.78} />
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, alignItems: 'center' }}>
        <Animated.View style={title}>
          {look.variant === 'A'
            ? <Display look={look} size={38} lines={1} style={{ textAlign: 'center' }}>{`You caught ${symbolOf(species.symbol)}!`}</Display>
            : <OutlinedTitle lines={[`You caught ${symbolOf(species.symbol)}!`]} size={32} fill={look.primary} ink={look.ink} width={width - 40} />}
        </Animated.View>
      </View>

      <Animated.View style={[{ marginHorizontal: 20, marginTop: 10 }, cardStyle]}>
        <RevealCard look={look} art={art} rarityFill={rarity.fill} rarityInk={rarity.ink} sheen={rarity.sheen} habitatColor={habitat.color}
          creature={creature} name={species.name} symbol={symbolOf(species.symbol)} rarityLabel={species.rarity} status={status}
          worldFirst={lastCatch.worldFirst} fact={species.fact?.text ?? null} factTime={species.fact ? relativeTime(species.fact.observedAt) : null}
          attribution={lastCatch.attribution.url} />
      </Animated.View>

      <View style={{ flex: 1 }} />
      <Animated.View style={[{ paddingHorizontal: 20, paddingBottom: insets.bottom + 18, gap: 10 }, footer]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: look.card, borderWidth: 2, borderColor: look.ink, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: look.textHeavy, fontSize: 15, color: look.ink }}>{total === 1 ? '1 creature collected' : `${total} creatures collected`}</Text>
            <Text style={{ fontFamily: look.text, fontSize: 13, color: look.muted }} numberOfLines={1}>Next: {objective}</Text>
          </View>
          <Pressable onPress={() => router.replace('/collect')} accessibilityRole="link" hitSlop={10} style={{ minHeight: 48, justifyContent: 'center', paddingLeft: 10 }}>
            <Text style={{ fontFamily: look.textHeavy, fontSize: 14, color: look.primary === '#FFB627' ? look.ink : look.primary }}>Album ›</Text>
          </Pressable>
        </View>
        <PrimaryButton look={look} label="Catch another" onPress={next} />
      </Animated.View>
    </View>
  )
}

function RevealCard(props: {
  look: Look; art: number; rarityFill: string; rarityInk: string; sheen: string[]; habitatColor: string
  creature: ReturnType<typeof useCreature>; name: string; symbol: string; rarityLabel: string; status: string; worldFirst: boolean
  fact: string | null; factTime: string | null; attribution: string
}) {
  const { look } = props
  const meta = (
    <View style={{ gap: 10, width: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: look.displayAlt, fontSize: 24, color: look.ink, includeFontPadding: false }}>{props.name}</Text>
        <View style={{ backgroundColor: look.ink, borderRadius: 10, paddingHorizontal: 9, height: 28, justifyContent: 'center' }}>
          <Text style={{ fontFamily: look.textHeavy, fontSize: 14, color: '#FFFFFF' }}>{props.symbol}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip look={look} label={props.rarityLabel} fill={props.rarityFill} ink={props.rarityInk} />
        {props.worldFirst ? <Chip look={look} label="World first" fill={look.primary} ink={look.primaryInk} /> : null}
      </View>
      <Text style={{ fontFamily: look.textBold, fontSize: 14, color: look.ink }}>{props.status}</Text>
      {props.fact ? (
        <View style={{ backgroundColor: look.variant === 'A' ? '#FFF4DC' : '#EAF7DF', borderRadius: 14, padding: 12, gap: 4 }}>
          <Text style={{ fontFamily: look.textBold, fontSize: 15, lineHeight: 20, color: look.ink }}>{props.fact}</Text>
          <Pressable onPress={() => void Linking.openURL(props.attribution)} accessibilityRole="link" hitSlop={8}>
            <Text style={{ fontFamily: look.text, fontSize: 12, color: look.muted }}>{props.factTime} · Data: CoinGecko</Text>
          </Pressable>
        </View>
      ) : null}
      <Text style={{ fontFamily: look.text, fontSize: 12, color: look.muted }}>Collecting doesn&apos;t buy or own the token.</Text>
    </View>
  )
  if (look.variant === 'A') {
    return (
      <View style={{ backgroundColor: look.card, borderWidth: look.outline, borderColor: look.ink, borderRadius: look.radius, padding: 16, alignItems: 'center', gap: 6,
        shadowColor: look.ink, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: look.shadow }, elevation: 0 }}>
        <View style={{ position: 'absolute', top: -14, alignSelf: 'center', width: 90, height: 26, backgroundColor: 'rgba(255,228,92,0.85)', transform: [{ rotate: '3deg' }] }} />
        <View style={{ width: props.art, height: props.art, borderRadius: look.radius - 6, backgroundColor: props.habitatColor, alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
          <CreatureArt creature={props.creature} size={props.art * 1.08} mode="sticker" sheen={props.sheen} />
        </View>
        {meta}
      </View>
    )
  }
  return (
    <View style={{ backgroundColor: look.card, borderWidth: look.outline, borderColor: look.ink, borderRadius: look.radius, paddingHorizontal: 16, paddingBottom: 16, paddingTop: 8, alignItems: 'center', gap: 4 }}>
      <View style={{ marginTop: -8 }}>
        <StampBadge size={props.art} fill={props.habitatColor} ink={look.ink}>
          <View style={{ marginTop: -props.art * 0.18 }}>
            <CreatureArt creature={props.creature} size={props.art * 1.12} sheen={props.sheen} />
          </View>
        </StampBadge>
      </View>
      {meta}
    </View>
  )
}
