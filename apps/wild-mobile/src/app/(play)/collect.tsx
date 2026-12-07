import Ionicons from '@expo/vector-icons/Ionicons'
import { Canvas, LinearGradient, RadialGradient, Rect, vec } from '@shopify/react-native-skia'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { FlatList, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CreatureStill, useCreature } from '@/features/creatures/creature-canvas'
import { api, type CollectionItem, type HabitatId, type Rarity, type Sighting } from '@/features/game/api'
import { flags, useGame } from '@/features/game/game-provider'
import { HABITAT_ORDER, look, symbolOf } from '@/features/look/tokens'
import { Body, Card, Display, Pill, PrimaryButton } from '@/features/look/ui'
import { world as habitatWorld } from '@/features/world/world'

type Slot = { mint: string; name: string; symbol: string; rarity: Rarity; habitat: HabitatId; favorite: boolean; owned: boolean; sighting?: Sighting }
type Filter = { habitat: HabitatId | null; rarity: Rarity | null; favorites: boolean }
const RARITIES: Rarity[] = ['Elusive', 'Uncommon', 'Common']
/** The catch whose landing already played, so it plays once per catch, not on every album visit. */
let landed = ''

/**
 * The album: what you own as die-cut stickers, and the species out in the wild right now as silhouettes to chase.
 */
export default function Collect() {
  const { collection, world, refreshCollection, nextSighting, begin, lastCatch } = useGame()
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [more, setMore] = useState<CollectionItem[]>([])
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<Filter>({ habitat: null, rarity: null, favorites: false })
  const [fresh, setFresh] = useState<string | null>(null)
  useFocusEffect(useCallback(() => {
    flags.set('collectHint', false)
    void refreshCollection()
    const key = lastCatch ? `${lastCatch.species.mint}:${lastCatch.progress.total}` : ''
    if (key && key !== landed) {
      landed = key
      setFresh(lastCatch?.species.mint ?? null)
    } else setFresh(null)
  }, [refreshCollection, lastCatch]))

  const loadMore = async () => {
    if (!collection?.more || page > 50) return
    try {
      const next = await api.collection(page + 1)
      setMore((items) => [...items, ...next.items.filter((item) => !items.some((have) => have.mint === item.mint))])
      setPage(page + 1)
    } catch { /* stays as is; scrolling again retries */ }
  }

  const slots = useMemo<Slot[]>(() => {
    const items = [...(collection?.items ?? []), ...more.filter((item) => !collection?.items.some((have) => have.mint === item.mint))]
    const owned: Slot[] = items.map((item) => ({ mint: item.mint, name: item.name, symbol: item.symbol, rarity: item.rarity, habitat: item.habitat,
      favorite: item.favorite, owned: true }))
    const have = new Set(owned.map((slot) => slot.mint))
    const missing: Slot[] = (world?.habitats ?? []).flatMap((habitat) => habitat.sightings)
      .filter((sighting) => sighting.species && !have.has(sighting.mint))
      .filter((sighting, index, all) => all.findIndex((other) => other.mint === sighting.mint) === index)
      .map((sighting) => ({ mint: sighting.mint, name: sighting.species!.name, symbol: sighting.species!.symbol, rarity: sighting.rarity,
        habitat: sighting.habitat, favorite: false, owned: false, sighting }))
    return [...owned, ...missing].filter((slot) => (!filter.habitat || slot.habitat === filter.habitat)
      && (!filter.rarity || slot.rarity === filter.rarity) && (!filter.favorites || slot.favorite))
  }, [collection, more, world, filter])

  const collected = collection?.collected ?? 0
  const catalogue = Math.max(collection?.catalogue ?? 0, collected)
  const columns = 3
  const gap = 12
  const cell = (width - 40 - gap * (columns - 1)) / columns
  const share = catalogue ? collected / catalogue : 0
  const open = (slot: Slot) => {
    if (slot.owned) router.push(`/species/${slot.mint}`)
    else if (slot.sighting?.catchable) {
      begin(slot.sighting)
      router.push('/encounter')
    }
  }
  const toggle = <K extends keyof Filter>(key: K, value: Filter[K]) => setFilter((current) => ({ ...current, [key]: current[key] === value ? (key === 'favorites' ? false : null) : value }))

  // The page is lit from the upper left like the habitats, and its top carries the colour of your last catch's habitat.
  const tint = habitatWorld[lastCatch?.habitat ?? 'shoals'].accent
  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      <Canvas pointerEvents="none" style={{ position: 'absolute', width, height: 520 }}>
        <Rect x={0} y={0} width={width} height={520}>
          <LinearGradient start={vec(0, 0)} end={vec(0, 520)} colors={[`${tint}38`, `${tint}00`]} />
        </Rect>
        <Rect x={0} y={0} width={width} height={520}>
          <RadialGradient c={vec(width * 0.15, 0)} r={width * 0.9} colors={['rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']} />
        </Rect>
      </Canvas>
      <FlatList
        data={slots}
        keyExtractor={(slot) => slot.mint}
        numColumns={columns}
        columnWrapperStyle={{ gap }}
        onEndReached={() => void loadMore()}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 60, gap }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 2 }}>
            <Display size={38}>My Album</Display>
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                <Text accessibilityLabel={`${collected} of ${catalogue} species found`} style={{ fontFamily: look.display, fontSize: 40, color: look.ink, includeFontPadding: false }}>
                  {collected}<Text style={{ fontSize: 24, color: look.muted }}> / {catalogue}</Text>
                </Text>
                <Text style={{ fontFamily: look.textBold, fontSize: 13, color: look.muted, marginBottom: 6 }}>species found</Text>
              </View>
              <View style={{ height: 14, borderRadius: 7, borderWidth: 2, borderColor: look.ink, backgroundColor: look.paper, overflow: 'hidden' }}>
                <View style={{ width: `${Math.max(4, share * 100)}%`, height: '100%', backgroundColor: look.primary }} />
              </View>
              <Body size={13}>Silhouettes are out in the wild right now. Tap one to go after it.</Body>
            </Card>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <Pill label="★ Favourites" selected={filter.favorites} onPress={() => toggle('favorites', true)} color="#FFD23F" />
              {HABITAT_ORDER.map((id) => (
                <Pill key={id} label={look.habitats[id].short} selected={filter.habitat === id} onPress={() => toggle('habitat', id)} color={look.habitats[id].color} />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {RARITIES.map((rarity) => (
                <Pill key={rarity} label={rarity} selected={filter.rarity === rarity} onPress={() => toggle('rarity', rarity)} color={look.rarity[rarity].fill} />
              ))}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <Card style={{ alignItems: 'center', gap: 6 }}>
            <Text style={{ fontFamily: look.textHeavy, fontSize: 16, color: look.ink }}>{filter.favorites ? 'No favourites yet' : 'Nothing matches'}</Text>
            <Body size={13} style={{ textAlign: 'center' }}>{filter.favorites ? 'Open a species and tap the star to keep it here.' : 'Try another filter.'}</Body>
          </Card>
        }
        renderItem={({ item }) => <AlbumSlot slot={item} size={cell} onPress={() => open(item)} fresh={item.owned && item.mint === fresh} />}
        ListFooterComponent={collected === 0 ? (
          <View style={{ marginTop: 10 }}>
            <PrimaryButton label="Catch your first" onPress={() => { const s = nextSighting(); if (s) { begin(s); router.push('/encounter') } }} />
          </View>
        ) : undefined}
      />
    </View>
  )
}

/** The sticker you just caught drops into its slot with weight and a brief glow: the last beat of encounter -> reveal -> album. */
function useLanding(fresh: boolean) {
  const drop = useSharedValue(fresh ? 0 : 1)
  const glow = useSharedValue(0)
  useEffect(() => {
    if (!fresh) return
    drop.value = 0
    drop.value = withDelay(220, withSpring(1, { damping: 11, stiffness: 180, mass: 0.9 }))
    glow.value = withDelay(380, withSequence(withTiming(1, { duration: 160 }), withTiming(0, { duration: 1400, easing: Easing.out(Easing.quad) })))
  }, [fresh, drop, glow])
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, drop.value * 2), transform: [{ translateY: (1 - drop.value) * -60 }, { scale: 1.25 - drop.value * 0.25 }, { rotate: `${(1 - drop.value) * -8}deg` }] }))
  const ring = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 1 + (1 - glow.value) * 0.12 }] }))
  return { style, ring }
}

function AlbumSlot({ slot, size, onPress, fresh = false }: { slot: Slot; size: number; onPress: () => void; fresh?: boolean }) {
  const creature = useCreature(slot.mint)
  const landing = useLanding(fresh)
  const rarity = look.rarity[slot.rarity]
  const label = slot.owned ? symbolOf(slot.symbol) : '???'
  const catchable = !slot.owned && slot.sighting?.catchable
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      accessibilityLabel={slot.owned ? `${slot.name}, ${symbolOf(slot.symbol)}, ${slot.rarity}${slot.favorite ? ', favourite' : ''}` : `Not caught yet, out in ${look.habitats[slot.habitat].label}`}
      style={{ width: size, height: size * 1.22, borderRadius: 18, backgroundColor: slot.owned ? look.card : 'rgba(255,255,255,0.45)',
        borderWidth: slot.owned ? look.outline : 2, borderColor: slot.owned ? look.ink : '#D8C3A3', borderStyle: slot.owned ? 'solid' : 'dashed',
        alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
      {fresh ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -5, left: -5, right: -5, bottom: -5, borderRadius: 22, borderWidth: 4, borderColor: '#FFC21A' }, landing.ring]} /> : null}
      <Animated.View style={landing.style}>
        <CreatureStill creature={creature} size={size * 0.98} mode={slot.owned ? 'sticker' : 'silhouette'} sheen={slot.owned ? rarity.sheen : []} silhouette="#E2CFAF" />
      </Animated.View>
      <View style={{ position: 'absolute', bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {slot.owned ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: rarity.fill, borderWidth: 1.5, borderColor: look.ink }} /> : null}
        <Text numberOfLines={1} style={{ fontFamily: look.textHeavy, fontSize: 13, color: slot.owned ? look.ink : '#B89F7C', maxWidth: size - 26 }}>{label}</Text>
      </View>
      {slot.favorite ? <Ionicons name="star" size={20} color="#FFC21A" style={{ position: 'absolute', top: 6, right: 6 }} /> : null}
      {catchable ? <View style={{ position: 'absolute', top: 6, left: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: look.habitats[slot.habitat].color, borderWidth: 1.5, borderColor: look.ink }} /> : null}
    </Pressable>
  )
}
