import Ionicons from '@expo/vector-icons/Ionicons'
import * as Clipboard from 'expo-clipboard'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CreatureArt, useCreature } from '@/features/creatures/creature-canvas'
import { formName, livingLook, NEUTRAL_LOOK, previous, significantChange } from '@/features/creatures/expression'
import { world as habitatWorld } from '@/features/world/world'
import { api, isOffline, type Observation, type SpeciesDetail } from '@/features/game/api'
import { useGame } from '@/features/game/game-provider'
import { LoadingCreature } from '@/features/look/loading'
import { look, relativeTime, shortAddress, symbolOf } from '@/features/look/tokens'
import { Attribution, Body, Card, Chip, DISCLAIMER, Display, Notice, PrimaryButton } from '@/features/look/ui'
import { shareCard } from '@/features/share/share-card'
import { SealCard } from '@/features/seal/seal-card'
import { FriendQr } from '@/features/share/friend-qr'

// Hermes ignores Intl's compact notation, so dollars are compacted by hand: $14.4M, $242.4M, $9.1K.
const usd = {
  format: (value: number) => {
    const abs = Math.abs(value)
    const [div, unit] = abs >= 1e9 ? [1e9, 'B'] : abs >= 1e6 ? [1e6, 'M'] : abs >= 1e3 ? [1e3, 'K'] : [1, '']
    return `${value < 0 ? '-' : ''}$${(abs / div).toFixed(div === 1 ? 0 : 1)}${unit}`
  },
}
const count = new Intl.NumberFormat('en')
const pct = new Intl.NumberFormat('en', { maximumFractionDigits: 1, signDisplay: 'exceptZero' })
const swaps = (o: Observation | null) => o?.swaps24h ?? o?.transactions24h ?? null
const liquidity = (o: Observation | null) => o?.liquidityUsd ?? o?.reserveUsd ?? null
const age = (days: number) => days >= 1 ? `${count.format(Math.floor(days))} days` : days >= 1 / 24 ? `${Math.floor(days * 24)} h` : `${Math.max(1, Math.floor(days * 1440))} min`

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
      <Body size={14}>{label}</Body>
      <Body size={14} bold color={look.ink}>{value}</Body>
    </View>
  )
}

/** One species: identity (by mint), rarity in a sentence, where it lives, who found it, and the readings behind its mood. */
export default function Species() {
  const { mint } = useLocalSearchParams<{ mint: string }>()
  const { collection, setFavorite } = useGame()
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const creature = useCreature(mint)
  const [detail, setDetail] = useState<SpeciesDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const held = collection?.items.find((item) => item.mint === mint)
  const favorite = held?.favorite ?? false

  const load = useCallback(async () => {
    setError(null)
    try {
      setDetail(await api.species(mint))
    } catch (cause) {
      setError(isOffline(cause) ? "You're offline. Reconnect to see this species." : cause instanceof Error ? cause.message : 'Could not load this species.')
    }
  }, [mint])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- load on open
  useEffect(() => { void load() }, [load])

  const copy = async () => {
    await Clipboard.setStringAsync(mint)
    void Haptics.selectionAsync()
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }
  const share = async () => {
    if (!creature || !detail) return
    setSharing(true)
    try {
      await shareCard({ creature, name: detail.species.name, symbol: detail.species.symbol, rarity: detail.species.rarity,
        habitat: detail.habitat?.id ?? held?.habitat ?? 'reef', worldFirst: held?.first ?? false })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not share.')
    } finally {
      setSharing(false)
    }
  }

  const species = detail?.species
  const habitat = detail?.habitat ? look.habitats[detail.habitat.id] : held ? look.habitats[held.habitat] : null
  const rarity = species ? look.rarity[species.rarity] : look.rarity.Unclassified
  const current = detail?.evolution.current ?? null
  const historical = detail?.evolution.historical ?? null
  const since = detail?.sinceCaught ?? null
  // Living expression (web Evolution): latest reading vs an earlier one. No reading = the neutral, resting look.
  const baseline = previous(current, detail?.evolution.earlier ?? null, historical)
  const living = current ? livingLook(current, baseline) : NEUTRAL_LOOK
  const change = current ? significantChange(current, detail?.evolution.earlier ?? null) : null
  const mood = change?.label ?? formName(current, living)
  const habitatId = detail?.habitat?.id ?? held?.habitat ?? null
  const finder = detail?.firstDiscovery
  const art = Math.min(width - 80, 280)

  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={{ width: 52, height: 52, justifyContent: 'center' }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: look.card, borderWidth: 2, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="arrow-back" size={22} color={look.ink} />
            </View>
          </Pressable>
          {held ? (
            <Pressable onPress={() => { void Haptics.selectionAsync(); setFavorite(mint, !favorite) }} accessibilityRole="button"
              accessibilityLabel={favorite ? 'Remove from favourites' : 'Add to favourites'} accessibilityState={{ selected: favorite }}
              style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={favorite ? 'star' : 'star-outline'} size={32} color={favorite ? '#FFC21A' : look.ink} />
            </Pressable>
          ) : null}
        </View>

        <View style={{ alignItems: 'center' }}>
          <View style={{ width: art, height: art, borderRadius: look.radius, backgroundColor: habitat?.color ?? look.ground, borderWidth: look.outline, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
            <CreatureArt creature={creature} size={art * 1.06} mode={held ? 'sticker' : 'plain'} sheen={held ? rarity.sheen : []}
              look={living} glow={habitatId ? habitatWorld[habitatId].glow : undefined} />
          </View>
        </View>

        {error ? <Notice tone="warn" text={error} action="Retry" onAction={() => void load()} /> : null}
        {!detail && !error ? <LoadingCreature label="Looking it up…" /> : null}

        {species ? (
          <>
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Display size={32} lines={1} fit style={{ flex: 1 }}>{species.name}</Display>
                <View style={{ backgroundColor: look.ink, borderRadius: 10, paddingHorizontal: 10, height: 32, justifyContent: 'center', flexShrink: 0 }}>
                  <Text style={{ fontFamily: look.textHeavy, fontSize: 16, color: '#FFFFFF' }}>{symbolOf(species.symbol)}</Text>
                </View>
              </View>
              <Pressable onPress={() => void copy()} accessibilityRole="button" accessibilityLabel={`Copy mint address ${mint}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
                <Body size={14} color={look.ink}>Mint {shortAddress(mint)}</Body>
                <Ionicons name={copied ? 'checkmark-circle' : 'copy-outline'} size={18} color={copied ? look.good : look.ink} />
                <Body size={13}>{copied ? 'Copied' : 'Copy'}</Body>
              </Pressable>
            </View>

            <Card style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Chip label={species.rarity} fill={rarity.fill} ink={rarity.ink} />
                {habitat ? <Chip label={habitat.label} fill={habitat.color} /> : null}
              </View>
              <Body size={15} color={look.ink}>{detail.rarityWords}</Body>
              {habitat ? <Body size={14}>Lives in {habitat.label}: {habitat.plain.toLowerCase()}.</Body> : null}
              <Body size={14} bold color={look.ink}>
                {finder ? (held?.first ? `You found it first, ${relativeTime(finder.discoveredAt)}.`
                  : `First found by ${finder.handle ? `@${finder.handle}` : 'another explorer'} ${relativeTime(finder.discoveredAt)}.`) : 'Nobody has caught this one yet.'}
              </Body>
            </Card>
            {finder ? <SealCard key={mint} mint={mint} /> : null}

            <Card style={{ gap: 4 }}>
              <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>What sets its mood</Text>
              <Body size={13}>Its look comes from its mint and never changes. Its mood follows one monitored pool: tempo from the latest 24-hour swaps, glow from pool volume against an earlier reading, color from the 24-hour price move.</Body>
              <Text style={{ fontFamily: look.textHeavy, fontSize: 15, color: look.ink, marginTop: 4 }}>{mood}</Text>
              {current ? (
                <Body size={12}>{change ? `${change.detail}. ` : ''}{baseline
                  ? `Reading ${relativeTime(current.observedAt)} compared with ${baseline.source === 'survey' ? 'an archived survey' : 'the hourly bars of the day before'} from ${relativeTime(baseline.observedAt)}.`
                  : `Reading ${relativeTime(current.observedAt)}; no earlier reading to compare yet, so its glow and size stay at rest.`}</Body>
              ) : null}
              {current ? (
                <>
                  <Row label="Swaps (24 h)" value={swaps(current) === null ? 'not reported' : count.format(swaps(current)!)} />
                  <Row label="Liquidity" value={liquidity(current) === null ? 'not reported' : usd.format(liquidity(current)!)} />
                  <Row label="Volume (24 h)" value={current.volume24hUsd === null ? 'not reported' : usd.format(current.volume24hUsd)} />
                  <Row label="Pool price move (24 h)" value={current.priceMovement24hPct === null ? 'not reported' : `${pct.format(current.priceMovement24hPct)}%`} />
                  <Row label="Pool age" value={age(current.poolAgeDays)} />
                  <Attribution time={`Observed ${relativeTime(current.observedAt)}`} />
                </>
              ) : <Body size={14} color={look.ink}>No reading from the last 24 hours, so its mood is resting.</Body>}
              {historical ? (
                <>
                  <Body size={13} style={{ marginTop: 6 }}>The day before ({relativeTime(historical.through)}): volume {usd.format(historical.volumeUsd)}, price {pct.format(historical.movementPct)}%.</Body>
                  <Attribution time={`${historical.bars} hourly readings`} />
                </>
              ) : null}
            </Card>

            {since ? (
              <Card style={{ gap: 4 }}>
                <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>Since you caught it</Text>
                <Body size={13}>Caught {relativeTime(since.caughtAt)}.</Body>
                {since.atCatch && since.current ? (
                  <>
                    <Row label="Swaps (24 h)" value={`${count.format(swaps(since.atCatch) ?? 0)} → ${count.format(swaps(since.current) ?? 0)}`} />
                    <Row label="Liquidity" value={`${usd.format(liquidity(since.atCatch) ?? 0)} → ${usd.format(liquidity(since.current) ?? 0)}`} />
                    <Attribution time={`Then ${relativeTime(since.atCatch.observedAt)}, now ${relativeTime(since.current.observedAt)}`} />
                  </>
                ) : (
                  <Body size={14} color={look.ink}>{since.atCatch ? 'No reading from the last 24 hours to compare with.'
                    : 'Readings from when you caught it are older than 7 days and are no longer kept.'}</Body>
                )}
              </Card>
            ) : null}

            {held ? <PrimaryButton label={sharing ? 'Drawing your card…' : 'Share card'} disabled={sharing || !creature} onPress={() => void share()}
              icon={<Ionicons name="share-social" size={22} color="#FFFFFF" />} /> : null}
            {held && showQr ? <FriendQr mint={mint} name={detail?.species.name ?? held.name} onClose={() => setShowQr(false)} /> : null}
            {held && !showQr ? <PrimaryButton label="Show to a friend" color={look.card} ink={look.ink} onPress={() => setShowQr(true)}
              icon={<Ionicons name="qr-code" size={22} color={look.ink} />} /> : null}
            <Body size={12}>{DISCLAIMER}</Body>
          </>
        ) : null}
      </ScrollView>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: look.paper }} />
    </View>
  )
}
