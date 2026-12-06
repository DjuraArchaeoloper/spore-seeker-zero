import { router, useFocusEffect } from 'expo-router'
import { useCallback, useMemo } from 'react'
import { FlatList, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CreatureStill, useCreature } from '@/features/creatures/creature-canvas'
import type { Rarity } from '@/features/game/api'
import { useGame } from '@/features/game/game-provider'
import type { Look } from '@/features/look/tokens'
import { useLook } from '@/features/look/use-look'
import { Display, OutlinedTitle, PrimaryButton, StampBadge } from '@/features/look/ui'

type Slot = { mint: string; name: string; symbol: string; rarity: Rarity; owned: boolean }

/**
 * The album: what you own as stickers or stamps, and the species out in the wild right now as silhouettes to chase.
 */
export default function Collect() {
  const look = useLook()
  const { collection, world, refreshCollection, nextSighting, begin } = useGame()
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  useFocusEffect(useCallback(() => { void refreshCollection() }, [refreshCollection]))

  const slots = useMemo<Slot[]>(() => {
    const owned = (collection?.items ?? []).map((item) => ({ mint: item.mint, name: item.name, symbol: item.symbol, rarity: item.rarity, owned: true }))
    const have = new Set(owned.map((slot) => slot.mint))
    const missing = (world?.habitats ?? []).flatMap((habitat) => habitat.sightings)
      .filter((sighting) => sighting.species && !have.has(sighting.mint))
      .filter((sighting, index, all) => all.findIndex((other) => other.mint === sighting.mint) === index)
      .slice(0, Math.max(9, 15 - owned.length))
      .map((sighting) => ({ mint: sighting.mint, name: sighting.species!.name, symbol: sighting.species!.symbol, rarity: sighting.rarity, owned: false }))
    return [...owned, ...missing]
  }, [collection, world])

  const collected = collection?.collected ?? 0
  const catalogue = Math.max(collection?.catalogue ?? 0, collected)
  const columns = 3
  const gap = 12
  const cell = (width - 40 - gap * (columns - 1)) / columns
  const share = catalogue ? collected / catalogue : 0
  const start = () => {
    const sighting = nextSighting()
    if (sighting) {
      begin(sighting)
      router.push('/encounter')
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      <FlatList
        data={slots}
        keyExtractor={(slot) => slot.mint}
        numColumns={columns}
        columnWrapperStyle={{ gap }}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 120, gap }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 6 }}>
            {look.variant === 'A'
              ? <Display look={look} size={38}>My Album</Display>
              : <OutlinedTitle lines={['Field Journal']} size={32} fill="#FFFFFF" ink={look.ink} width={width - 40} align="left" />}
            <View style={{ backgroundColor: look.card, borderWidth: look.outline, borderColor: look.ink, borderRadius: look.radius - 6, padding: 14, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: look.display, fontSize: 40, color: look.ink, includeFontPadding: false }}>
                  {collected}<Text style={{ fontSize: 24, color: look.muted }}> / {catalogue}</Text>
                </Text>
                <Text style={{ fontFamily: look.textBold, fontSize: 13, color: look.muted, marginBottom: 6 }}>species found</Text>
              </View>
              <View style={{ height: 14, borderRadius: 7, borderWidth: 2, borderColor: look.ink, backgroundColor: look.paper, overflow: 'hidden' }}>
                <View style={{ width: `${Math.max(4, share * 100)}%`, height: '100%', backgroundColor: look.primary }} />
              </View>
              <Text style={{ fontFamily: look.text, fontSize: 13, color: look.muted }}>Silhouettes are out in the wild right now. Catch them before they swim off.</Text>
            </View>
          </View>
        }
        renderItem={({ item }) => <AlbumSlot look={look} slot={item} size={cell} />}
        ListFooterComponent={<View style={{ marginTop: 10 }}><PrimaryButton look={look} label="Catch more" onPress={start} /></View>}
      />
    </View>
  )
}

function AlbumSlot({ look, slot, size }: { look: Look; slot: Slot; size: number }) {
  const creature = useCreature(slot.mint)
  const rarity = look.rarity[slot.rarity]
  const label = slot.owned ? (slot.symbol.startsWith('$') ? slot.symbol : `$${slot.symbol}`) : '???'
  if (look.variant === 'B') {
    return (
      <View style={{ width: size, alignItems: 'center', gap: 4 }} accessibilityLabel={slot.owned ? `${slot.name}, ${slot.rarity}` : 'Not caught yet'}>
        <StampBadge size={size} fill={slot.owned ? rarity.fill : '#E6EEDD'} ink={look.ink} empty={!slot.owned}>
          <CreatureStill creature={creature} size={size * 0.92} mode={slot.owned ? 'plain' : 'silhouette'} silhouette="#9DB59A" />
        </StampBadge>
        <Text numberOfLines={1} style={{ fontFamily: look.textHeavy, fontSize: 13, color: slot.owned ? look.ink : look.muted }}>{label}</Text>
      </View>
    )
  }
  return (
    <View style={{ width: size, height: size * 1.22, borderRadius: 18, backgroundColor: slot.owned ? look.card : 'rgba(255,255,255,0.45)',
      borderWidth: slot.owned ? look.outline : 2, borderColor: slot.owned ? look.ink : '#D8C3A3', borderStyle: slot.owned ? 'solid' : 'dashed',
      alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}
      accessibilityLabel={slot.owned ? `${slot.name}, ${slot.rarity}` : 'Not caught yet'}>
      <CreatureStill creature={creature} size={size * 0.98} mode={slot.owned ? 'sticker' : 'silhouette'} sheen={slot.owned ? rarity.sheen : []} silhouette="#E2CFAF" />
      <View style={{ position: 'absolute', bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {slot.owned ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: rarity.fill, borderWidth: 1.5, borderColor: look.ink }} /> : null}
        <Text numberOfLines={1} style={{ fontFamily: look.textHeavy, fontSize: 13, color: slot.owned ? look.ink : '#B89F7C', maxWidth: size - 26 }}>{label}</Text>
      </View>
    </View>
  )
}
