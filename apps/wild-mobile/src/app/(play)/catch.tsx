import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Pressable, Text, View, useWindowDimensions } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { OrganismRenderer } from '@/features/companion/organism-renderer'
import { CreatureScene, CreatureStill, useCreature, useCreatures } from '@/features/creatures/creature-canvas'
import { sightingMotion } from '@/features/creatures/expression'
import { useUiFps } from '@/features/creatures/use-fps'
import type { Habitat, HabitatId, Sighting } from '@/features/game/api'
import { flags, useGame } from '@/features/game/game-provider'
import { nextObjective } from '@/features/game/objective'
import { HABITAT_ORDER, look, relativeTime, symbolOf } from '@/features/look/tokens'
import { Attribution, Body, Card, Display, Notice, sceneText } from '@/features/look/ui'
import { HabitatScene } from '@/features/world/habitat-scene'
import { world as habitatWorld } from '@/features/world/world'

function freshness(habitat: Habitat | undefined, cached: boolean) {
  if (!habitat) return 'Looking for creatures…'
  if (cached) return `Offline · what you saw ${relativeTime(habitat.observedAt ?? habitat.lastSeenAt)}`
  if ((habitat.status === 'live' || habitat.status === 'cached') && habitat.observedAt) return `Updated ${relativeTime(habitat.observedAt)}`
  if (habitat.lastSeenAt) return `Last seen ${relativeTime(habitat.lastSeenAt)} · no fresh sightings right now`
  return 'No sightings right now'
}

/** The habitats, alive. Tap a creature (in the water or in the tray) to start its encounter. */
export default function Catch() {
  const { world, worldCached, me, offline, refreshWorld, nextSighting, begin } = useGame()
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const progress = world?.progress
  const objective = nextObjective(progress)
  const daily = world?.habitats.find((h) => h.daily)?.id
  const [chosen, setChosen] = useState<HabitatId | null>(null)
  const selected = chosen ?? objective.habitat ?? daily ?? 'reef'
  const habitat = world?.habitats.find((h) => h.id === selected)
  const sightings = useMemo(() => (habitat?.sightings ?? []).filter((s) => s.species), [habitat])
  const swimming = useMemo(() => sightings.filter((s) => s.catchable).slice(0, 8), [sightings])
  const creatures = useCreatures(swimming.map((s) => s.mint))
  // Living expression: each creature's tempo and sway follow its pool's current reading (neutral when missing).
  const motion = useMemo(() => creatures.map((c) => sightingMotion(swimming.find((s) => s.mint === c.mint))), [creatures, swimming])
  const colour = look.habitats[selected]
  const [expired, setExpired] = useState(() => flags.get('sessionExpired'))
  // ?fps=N renders N creatures and reports UI-thread frame rate (performance check on the Seeker).
  // Probe switches to cost each layer in one build: &lit=rim|flat|none, &bg=flat.
  const { fps, lit, bg } = useLocalSearchParams<{ fps?: string; lit?: string; bg?: string }>()
  const probe = /^\d+$/.test(fps ?? '') ? Math.min(24, Number(fps)) : 0
  const light = habitatWorld[selected]
  const fieldLight = probe && lit === 'none' ? undefined : {
    rim: light.rim, bounce: light.bounce.color, bounceAmount: light.bounce.amount,
    rimPass: probe > 0 && lit === 'rim', shadow: !(probe && lit === 'flat'),
  }
  const all = useMemo(() => (world?.habitats ?? []).flatMap((h) => h.sightings).filter((s) => s.species), [world])
  const crowd = useCreatures(probe ? all.slice(0, probe).map((s) => s.mint) : [])
  const crowdMotion = useMemo(() => crowd.map((c) => sightingMotion(all.find((s) => s.mint === c.mint))), [crowd, all])
  const report = useUiFps(probe > 0, `${probe} creatures${me?.companion ? ' + companion' : ''} lit=${lit ?? 'field'} bg=${bg ?? 'scene'}`)

  // An empty world on arrival (cold server cache) gets one more look; never a loop.
  const retried = useRef(false)
  useEffect(() => {
    if (world && !retried.current && world.habitats.every((h) => !h.sightings.length)) {
      retried.current = true
      void refreshWorld()
    }
  }, [world, refreshWorld])

  const start = (sighting: Sighting) => {
    if (sighting.collected) {
      router.push(`/species/${sighting.mint}`)
      return
    }
    if (!sighting.catchable) return
    begin(sighting)
    router.push('/encounter')
  }
  const startObjective = () => {
    const match = objective.habitat ? world?.habitats.find((h) => h.id === objective.habitat)?.sightings
      .find((s) => s.catchable && s.species && !s.collected) : null
    const sighting = match ?? nextSighting()
    if (sighting) start(sighting)
  }
  const scene = Math.max(190, height * 0.3)
  const tile = (width - 40 - 3 * 8) / 4

  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      {probe && bg === 'flat' ? <View style={{ position: 'absolute', width, height, backgroundColor: light.base }} />
        : <HabitatScene habitat={selected} width={width} height={height} />}
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 20, gap: 10 }}>
        <Pressable onPress={startObjective} accessibilityRole="button" accessibilityLabel={`Next objective: ${objective.title}`}>
          <Card pad={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: habitatWorld[selected].accent, borderWidth: 2, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="flag" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: look.textHeavy, fontSize: 16, color: look.ink }}>{objective.title}</Text>
              <Text numberOfLines={1} style={{ fontFamily: look.textBold, fontSize: 12, color: look.muted }}>{objective.detail}</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color={look.ink} />
          </Card>
        </Pressable>
        {expired ? (
          <Notice tone="warn" text="Your session ended, so this phone started a fresh album. Saved to a wallet? Sign in to get yours back."
            action="Restore" onAction={() => { flags.set('sessionExpired', false); setExpired(false); router.push('/save') }} />
        ) : offline ? <Notice text="You're offline. You can look around; catching needs a connection." action="Retry" onAction={() => void refreshWorld()} /> : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {HABITAT_ORDER.map((id) => {
            const h = world?.habitats.find((entry) => entry.id === id)
            const here = h?.sightings.filter((s) => s.species && s.catchable).length ?? 0
            const caught = progress?.habitats[id] ?? 0
            const on = id === selected
            return (
              <Pressable key={id} onPress={() => setChosen(id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                accessibilityLabel={`${look.habitats[id].label}, ${look.habitats[id].plain}. ${here} here, ${caught} caught`}
                style={{ width: tile, minHeight: 72, borderRadius: 16, borderWidth: on ? look.outline : 2, padding: 8,
                  borderColor: on ? look.ink : 'rgba(255,255,255,0.45)',
                  backgroundColor: on ? look.habitats[id].color : 'rgba(8,14,28,0.42)', justifyContent: 'space-between' }}>
                <Text numberOfLines={1} style={{ fontFamily: look.display, fontSize: 16, color: on ? look.ink : '#FFFFFF', includeFontPadding: false }}>{look.habitats[id].short}</Text>
                <View>
                  <Text style={{ fontFamily: look.textHeavy, fontSize: 12, color: on ? look.ink : '#FFFFFF' }}>{here} here</Text>
                  <Text style={{ fontFamily: look.textBold, fontSize: 11, color: on ? look.ink : '#FFFFFF', opacity: 0.8 }}>✓ {caught} caught</Text>
                </View>
                {h?.daily ? <View style={{ position: 'absolute', top: -7, right: -5, backgroundColor: look.primary, borderRadius: 8, borderWidth: 1.5, borderColor: look.ink, paddingHorizontal: 5 }}>
                  <Text style={{ fontFamily: look.textHeavy, fontSize: 9, color: '#FFFFFF' }}>TODAY</Text>
                </View> : null}
              </Pressable>
            )
          })}
        </View>
        <View>
          <Display size={30} lines={1} fit style={sceneText}>{colour.label}</Display>
          <Body size={14} bold style={sceneText}>{colour.plain}</Body>
          <Body size={12} style={[sceneText, { opacity: 0.85 }]}>
            {probe ? `${crowd.length} creatures · ${report ? `${report.fps} fps, worst ${report.worstMs} ms` : 'measuring…'}` : freshness(habitat, worldCached)}
          </Body>
        </View>
      </View>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        <CreatureScene creatures={probe ? crowd : creatures} motion={probe ? crowdMotion : motion} width={width} height={scene} radius={46} top={0.15} bottom={0.85}
          light={fieldLight}
          onPick={(picked) => { const s = swimming.find((entry) => entry.mint === picked.mint); if (s) start(s) }} />
        {me?.companion ? <Companion genome={me.companion.genome} number={me.companion.organismNumber} width={width} /> : null}
      </View>

      <View style={{ paddingBottom: 10, gap: 4 }}>
        {sightings.length ? (
          <FlatList horizontal data={sightings} keyExtractor={(s) => s.mint} showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
            renderItem={({ item }) => <TrayCard sighting={item} onPress={() => start(item)} />} />
        ) : (
          <Body size={14} style={[sceneText, { paddingHorizontal: 20 }]}>
            {worldCached || offline ? 'Nothing to show offline yet.'
              : world?.habitats.every((h) => !h.sightings.length)
                // Every habitat empty means the market data feed is down, not that this habitat is quiet. Never invent creatures.
                ? "The wild is quiet: we can't reach live market data right now. Check back in a few minutes."
                : 'Nothing out in this habitat right now. Try another one.'}
          </Body>
        )}
        <View style={{ paddingHorizontal: 20 }}><Attribution color="#FFFFFF" /></View>
      </View>
    </View>
  )
}

function TrayCard({ sighting, onPress }: { sighting: Sighting; onPress: () => void }) {
  const creature = useCreature(sighting.mint)
  const fresh = !sighting.collected
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      accessibilityLabel={`${sighting.species!.name}, ${symbolOf(sighting.species!.symbol)}${fresh ? ', new' : ', already caught'}`}
      style={{ width: 88, height: 104, borderRadius: 16, backgroundColor: 'rgba(8,14,28,0.5)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.32)', alignItems: 'center', opacity: sighting.catchable || !fresh ? 1 : 0.55 }}>
      <CreatureStill creature={creature} size={72} mode={fresh ? 'plain' : 'sticker'} />
      <Text numberOfLines={1} style={{ fontFamily: look.textHeavy, fontSize: 13, color: '#FFFFFF', maxWidth: 80 }}>{symbolOf(sighting.species!.symbol)}</Text>
      {fresh ? (
        <View style={{ position: 'absolute', top: -6, right: -6, backgroundColor: look.primary, borderRadius: 9, borderWidth: 2, borderColor: look.ink, paddingHorizontal: 6, height: 20, justifyContent: 'center' }}>
          <Text style={{ fontFamily: look.textHeavy, fontSize: 10, color: '#FFFFFF' }}>NEW</Text>
        </View>
      ) : (
        <View style={{ position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: look.good, borderWidth: 2, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="checkmark" size={13} color="#FFFFFF" />
        </View>
      )}
    </Pressable>
  )
}

/** Your SPØR Seeker organism, drifting along the bottom of the water beside you. */
function Companion({ genome, number, width }: { genome: string; number: number; width: number }) {
  const swim = useSharedValue(0)
  useEffect(() => {
    swim.value = withRepeat(withTiming(1, { duration: 16000, easing: Easing.inOut(Easing.sin) }), -1, true)
  }, [swim])
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: 12 + swim.value * (width - 140) }] }))
  return (
    <Animated.View pointerEvents="none" accessibilityLabel={`Your companion, organism number ${number}`} style={[{ position: 'absolute', bottom: -8, left: 0 }, style]}>
      <OrganismRenderer genome={genome} size={112} />
    </Animated.View>
  )
}
