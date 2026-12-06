import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Canvas, Circle, Path, Skia } from '@shopify/react-native-skia'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, Pressable, Text, View, useWindowDimensions } from 'react-native'
import Animated, {
  Easing, cancelAnimation, runOnJS, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withRepeat,
  withSequence, withSpring, withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CreatureArt, useCreature } from '@/features/creatures/creature-canvas'
import { api, ApiError, isOffline, type Grant } from '@/features/game/api'
import { flags, useGame } from '@/features/game/game-provider'
import { play, stop } from '@/features/look/sound'
import { showTab } from '@/features/game/navigation'
import { look } from '@/features/look/tokens'
import { Display, sceneText } from '@/features/look/ui'
import { HabitatScene } from '@/features/world/habitat-scene'
import { world as habitatWorld } from '@/features/world/world'

const HOLD_MS = 1400
const RING = 220

/**
 * 00:10. One real creature, one target, one instruction: press and hold the ring until it closes.
 * The server issued a single-use grant when the encounter opened; the catch only counts through it.
 * A ghost finger shows the gesture until the first catch; letting go early drains the ring and invites a retry.
 */
export default function Encounter() {
  const { encounter, caught, nextSighting, begin, slipped, collection } = useGame()
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const sighting = encounter?.sighting ?? null
  const creature = useCreature(sighting?.mint)
  const [grant, setGrant] = useState<Grant | null>(encounter?.grant ?? null)
  const [message, setMessage] = useState<string | null>(null)
  const [escaped, setEscaped] = useState(false)
  const [busy, setBusy] = useState(false)
  const [guide, setGuide] = useState(() => !flags.get('holdLearned'))
  const fill = useSharedValue(0)
  const pulse = useSharedValue(0)
  const wobble = useSharedValue(0)
  const ghost = useSharedValue(0)
  const snap = useSharedValue(0)
  const holding = useRef(false)
  const opened = useRef<string | null>(null)

  const openGrant = useCallback(async (mint: string, habitat: Grant['habitat']) => {
    setEscaped(false)
    try {
      setGrant(await api.grant(habitat, mint))
    } catch (error) {
      if (isOffline(error)) setMessage("You're offline. Reconnect and it'll still be here.")
      else {
        slipped(mint)
        setEscaped(true)
        setMessage(error instanceof ApiError && error.code === 'rate_limited' ? 'Easy there! Wait a moment and try again.' : 'It swam off before you got close.')
      }
    }
  }, [slipped])

  useEffect(() => {
    if (!sighting || opened.current === sighting.mint) return
    opened.current = sighting.mint
    fill.value = 0
    snap.value = 0
    setMessage(null)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new encounter resets its grant
    if (encounter?.grant && encounter.grant.mint === sighting.mint) setGrant(encounter.grant)
    else {
      setGrant(null)
      void openGrant(sighting.mint, sighting.habitat)
    }
  }, [sighting, encounter?.grant, openGrant, fill, snap])

  // The target ring breathes; the ghost finger demonstrates press-and-hold on a loop until it is learned.
  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(1, { duration: 1000, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 0 })), -1)
  }, [pulse])
  useEffect(() => {
    ghost.value = guide && grant ? withDelay(500, withRepeat(withSequence(
      withTiming(0, { duration: 0 }), withTiming(1, { duration: 450, easing: Easing.out(Easing.quad) }),
      withTiming(2, { duration: 1100, easing: Easing.linear }), withTiming(3, { duration: 350 }), withTiming(3, { duration: 500 }),
    ), -1)) : withTiming(0, { duration: 150 })
  }, [guide, grant, ghost])

  // Let go of the hold if the app goes to the background mid-press (a phone call, the home button).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && holding.current) release(true)
    })
    return () => sub.remove()
  })

  const ring = useMemo(() => Skia.PathBuilder.Make().addArc(Skia.XYWHRect(18, 18, RING - 36, RING - 36), -90, 359.9).build(), [])
  const end = useDerivedValue(() => fill.value)
  const ghostEnd = useDerivedValue(() => (ghost.value <= 1 ? 0 : Math.min(1, ghost.value - 1) * 0.72))
  const ghostRing = useDerivedValue(() => (ghost.value > 1 && ghost.value < 2.6 && fill.value === 0 ? 0.45 : 0))
  const pulseStyle = useAnimatedStyle(() => ({ opacity: (1 - pulse.value) * 0.65 * (1 - fill.value), transform: [{ scale: 1 + pulse.value * 0.32 }] }))
  // On a catch the creature is pulled toward the player (grows, lifts) so the reveal reads as the same creature arriving.
  const body = useAnimatedStyle(() => ({ transform: [{ translateY: -snap.value * 40 }, { rotate: `${wobble.value * 4 * (1 - snap.value)}deg` }, { scale: 1 - fill.value * 0.08 + snap.value * 0.3 }] }))
  const finger = useAnimatedStyle(() => {
    const down = Math.min(1, ghost.value)
    const lift = ghost.value > 2 ? Math.min(1, ghost.value - 2) : 0
    return {
      opacity: ghost.value === 0 ? 0 : 1 - lift * 0.9,
      transform: [{ translateX: 34 }, { translateY: 70 - down * 40 + lift * 30 }, { scale: ghost.value > 1 && ghost.value < 2 ? 0.9 : 1 }],
    }
  })

  // A light tick at each quarter of the hold, so the press feels like it's working.
  useAnimatedReaction(() => Math.floor(fill.value * 4), (quarter, previous) => {
    if (previous !== null && quarter > previous && quarter > 0 && quarter < 4) runOnJS(Haptics.selectionAsync)()
  })

  async function complete() {
    if (!grant || busy) return
    holding.current = false
    setBusy(true)
    try {
      const result = await api.capture(grant.grant)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
      stop('hold')
      play('catch')
      flags.set('holdLearned', true)
      caught(result)
      cancelAnimation(wobble)
      snap.value = withTiming(1, { duration: 240, easing: Easing.in(Easing.cubic) })
      setTimeout(() => showTab('/reveal'), 220)
    } catch (error) {
      setBusy(false)
      fill.value = withTiming(0, { duration: 300 })
      wobble.value = withSpring(0)
      if (error instanceof ApiError && error.code === 'hold_incomplete') setMessage('Hold a little longer.')
      else if (isOffline(error)) setMessage("Couldn't reach the wild. Hold again to retry.")
      else if (error instanceof ApiError && error.code === 'grant_invalid' && sighting) {
        // The grant expired (5 min) or was used: ask for a fresh one and let the player hold again.
        setMessage('It moved! Hold again.')
        await openGrant(sighting.mint, sighting.habitat)
      } else setMessage('It got away. Try again.')
    }
  }

  const hold = () => {
    if (!grant || busy || escaped) return
    holding.current = true
    setMessage(null)
    setGuide(false)
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    play('hold', 0.7)
    wobble.value = withRepeat(withSequence(withTiming(1, { duration: 90 }), withTiming(-1, { duration: 90 })), -1, true)
    fill.value = withTiming(1, { duration: HOLD_MS * (1 - fill.value), easing: Easing.linear }, (done) => {
      if (done) runOnJS(complete)()
    })
  }
  function release(background = false) {
    if (busy || !holding.current) return
    holding.current = false
    cancelAnimation(fill)
    cancelAnimation(wobble)
    wobble.value = withSpring(0)
    if (fill.value < 1) {
      stop('hold')
      fill.value = withTiming(0, { duration: 450 })
      setMessage(background ? 'You let go. Hold again when ready.' : 'So close! Keep holding until the ring closes.')
      if (!flags.get('holdLearned')) setGuide(true)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    }
  }

  const leave = () => {
    if (router.canGoBack()) router.back()
    else router.replace((collection?.collected ?? 0) > 0 ? '/catch' : '/welcome')
  }

  if (!sighting) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: look.paper, padding: 24, gap: 16 }}>
        <Display size={30}>Nothing nearby yet.</Display>
        <Pressable onPress={leave} style={{ minHeight: 48, justifyContent: 'center' }}>
          <Text style={{ fontFamily: look.textHeavy, fontSize: 16, color: look.ink }}>Back</Text>
        </Pressable>
      </View>
    )
  }

  const habitat = look.habitats[sighting.habitat]
  const art = Math.min(width * 0.8, 330)
  const another = () => {
    const next = nextSighting(sighting.mint)
    if (next) begin(next)
    else leave()
  }
  const prompt = message ?? (grant ? (guide ? 'Press and hold the ring' : 'Press and hold to catch') : 'Getting closer…')
  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      <HabitatScene habitat={sighting.habitat} width={width} height={height} mood="encounter" focus={{ x: 0.5, y: 0.44 }} />
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
        <Pressable onPress={leave} accessibilityRole="button" accessibilityLabel="Leave this encounter"
          style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: look.card, borderWidth: 2, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={24} color={look.ink} />
          </View>
        </Pressable>
        <View style={{ flex: 1, paddingTop: 6, gap: 2 }}>
          <Text style={[{ fontFamily: look.textHeavy, fontSize: 13, letterSpacing: 1 }, sceneText]}>
            {encounter?.grant ? ((encounter.grant as { source?: string }).source === 'friend' ? 'FROM A FRIEND' : 'FROM YOUR SCAN') : habitat.label.toUpperCase()} · {habitat.plain.toUpperCase()}
          </Text>
          <Display size={32} style={sceneText}>A wild creature appeared!</Display>
        </View>
      </View>
      <Pressable onPressIn={hold} onPressOut={() => release()} accessible={false} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={body}>
          <CreatureArt creature={creature} size={art} heading={-1} light={{ rim: habitatWorld[sighting.habitat].rim, bounce: habitatWorld[sighting.habitat].bounce.color, bounceAmount: habitatWorld[sighting.habitat].bounce.amount }} />
        </Animated.View>
      </Pressable>
      <View style={{ alignItems: 'center', paddingBottom: insets.bottom + 18, gap: 6 }}>
        <Text accessibilityLiveRegion="polite" style={[{ fontFamily: look.textHeavy, fontSize: 19, minHeight: 26, textAlign: 'center', paddingHorizontal: 20 }, sceneText]}>
          {prompt}
        </Text>
        {escaped ? (
          <Pressable onPress={another} accessibilityRole="button" style={{ minHeight: 56, justifyContent: 'center', paddingHorizontal: 24, borderRadius: 28, backgroundColor: look.primary, borderWidth: look.outline, borderColor: look.ink, marginVertical: 60 }}>
            <Text style={{ fontFamily: look.display, fontSize: 20, color: look.primaryInk }}>Find another</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Press and hold to catch" accessibilityHint="Keep holding until the ring closes"
            onPressIn={hold} onPressOut={() => release()} disabled={!grant}
            style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center', opacity: grant ? 1 : 0.55 }}>
            <Animated.View style={[{ position: 'absolute', width: RING - 50, height: RING - 50, borderRadius: RING, borderWidth: 7, borderColor: look.primary }, pulseStyle]} />
            <Canvas style={{ position: 'absolute', width: RING, height: RING }} pointerEvents="none">
              <Circle cx={RING / 2} cy={RING / 2} r={RING / 2 - 18} color="rgba(0,0,0,0.35)" style="stroke" strokeWidth={20} />
              <Circle cx={RING / 2} cy={RING / 2} r={RING / 2 - 18} color="rgba(255,255,255,0.32)" style="stroke" strokeWidth={14} />
              <Path path={ring} color={look.primary} style="stroke" strokeWidth={14} strokeCap="round" start={0} end={ghostEnd} opacity={ghostRing} />
              <Path path={ring} color={look.primary} style="stroke" strokeWidth={14} strokeCap="round" start={0} end={end} />
            </Canvas>
            <View style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: look.primary, borderWidth: look.outline, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: look.display, fontSize: 24, color: look.primaryInk }}>HOLD</Text>
            </View>
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(255,255,255,0.92)', borderWidth: 2, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }, finger]}>
              <MaterialCommunityIcons name="gesture-tap-hold" size={40} color={look.ink} />
            </Animated.View>
          </Pressable>
        )}
      </View>
    </View>
  )
}
