import { Canvas, Circle, Path, Skia } from '@shopify/react-native-skia'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, Text, View, useWindowDimensions } from 'react-native'
import Animated, {
  Easing, cancelAnimation, runOnJS, useAnimatedStyle, useDerivedValue, useSharedValue, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CreatureArt, useCreature } from '@/features/creatures/creature-canvas'
import { api, ApiError, type Grant } from '@/features/game/api'
import { useGame } from '@/features/game/game-provider'
import { useLook } from '@/features/look/use-look'
import { Backdrop, Display } from '@/features/look/ui'

const HOLD_MS = 1400

/**
 * 00:10. One real creature, one target, one instruction. Press and hold the ring until it closes.
 * The server issued a single-use grant when the encounter opened; the catch only counts through it.
 */
export default function Encounter() {
  const look = useLook()
  const { encounter, caught, nextSighting, begin } = useGame()
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const creature = useCreature(encounter?.mint)
  const [grant, setGrant] = useState<Grant | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const fill = useSharedValue(0)
  const hint = useSharedValue(0)
  const wobble = useSharedValue(0)
  const opened = useRef(false)

  useEffect(() => {
    if (!encounter || opened.current) return
    opened.current = true
    api.grant(encounter.habitat, encounter.mint).then(setGrant).catch((error) => {
      setMessage(error instanceof ApiError && error.code === 'unavailable' ? 'It slipped away. Try another.' : 'The wild is out of reach. Check your connection.')
    })
  }, [encounter])

  useEffect(() => {
    hint.value = withRepeat(withSequence(withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 0 })), -1)
  }, [hint])

  const ring = useMemo(() => {
    return Skia.PathBuilder.Make().addArc(Skia.XYWHRect(14, 14, 152, 152), -90, 359.9).build()
  }, [])
  const end = useDerivedValue(() => fill.value)
  const pulse = useAnimatedStyle(() => ({ opacity: (1 - hint.value) * 0.6, transform: [{ scale: 1 + hint.value * 0.35 }] }))
  const body = useAnimatedStyle(() => ({ transform: [{ rotate: `${wobble.value * 4}deg` }, { scale: 1 - fill.value * 0.08 }] }))

  async function complete() {
    if (!grant || busy) return
    setBusy(true)
    try {
      const result = await api.capture(grant.grant)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      caught(result)
      router.replace('/reveal')
    } catch (error) {
      setBusy(false)
      fill.value = withTiming(0, { duration: 300 })
      setMessage(error instanceof ApiError && error.code === 'hold_incomplete' ? 'Hold a little longer.' : 'It got away. Try again.')
    }
  }

  const hold = () => {
    if (!grant || busy) return
    setMessage(null)
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    wobble.value = withRepeat(withSequence(withTiming(1, { duration: 90 }), withTiming(-1, { duration: 90 })), -1, true)
    fill.value = withTiming(1, { duration: HOLD_MS * (1 - fill.value), easing: Easing.linear }, (done) => {
      if (done) runOnJS(complete)()
    })
  }
  const release = () => {
    if (busy) return
    cancelAnimation(fill)
    cancelAnimation(wobble)
    wobble.value = withSpring(0)
    if (fill.value < 1) fill.value = withTiming(0, { duration: 350 })
  }

  if (!encounter) {
    const next = nextSighting()
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: look.paper, padding: 24, gap: 16 }}>
        <Display look={look} size={30}>Nothing nearby yet.</Display>
        <Pressable onPress={() => { if (next) begin(next) }} style={{ padding: 16 }}>
          <Text style={{ fontFamily: look.textBold, color: look.ink }}>Look again</Text>
        </Pressable>
      </View>
    )
  }

  const habitat = look.habitats[encounter.habitat]
  const art = Math.min(width * 0.82, 340)
  return (
    <View style={{ flex: 1, backgroundColor: look.paper }}>
      <Backdrop look={look} width={width} height={height} accent={habitat.color} horizon={0.66} />
      <View style={{ paddingTop: insets.top + 18, paddingHorizontal: 22, gap: 6 }}>
        <Text style={{ fontFamily: look.textHeavy, fontSize: 14, color: look.ink, letterSpacing: 1 }}>{habitat.label.toUpperCase()}</Text>
        <Display look={look} size={34}>A wild creature appeared!</Display>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={body}>
          <CreatureArt creature={creature} size={art} heading={-1} />
        </Animated.View>
      </View>
      <View style={{ alignItems: 'center', paddingBottom: insets.bottom + 26, gap: 12 }}>
        <Text style={{ fontFamily: look.textHeavy, fontSize: 18, color: look.ink, minHeight: 24 }}>
          {message ?? (grant ? 'Press and hold to catch' : 'Getting closer…')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Press and hold to catch"
          onPressIn={hold}
          onPressOut={release}
          style={{ width: 180, height: 180, alignItems: 'center', justifyContent: 'center' }}
        >
          <Animated.View style={[{ position: 'absolute', width: 150, height: 150, borderRadius: 75, borderWidth: 6, borderColor: look.primary }, pulse]} />
          <Canvas style={{ position: 'absolute', width: 180, height: 180 }} pointerEvents="none">
            <Circle cx={90} cy={90} r={76} color={look.ink} style="stroke" strokeWidth={18} />
            <Circle cx={90} cy={90} r={76} color={look.card} style="stroke" strokeWidth={12} />
            <Path path={ring} color={look.primary} style="stroke" strokeWidth={12} strokeCap="round" start={0} end={end} />
          </Canvas>
          <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: look.primary, borderWidth: look.outline, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: look.display, fontSize: 22, color: look.primaryInk }}>HOLD</Text>
          </View>
        </Pressable>
      </View>
    </View>
  )
}
