import Ionicons from '@expo/vector-icons/Ionicons'
import { parseScan } from '@spore/shared/wild/scan'
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import * as Clipboard from 'expo-clipboard'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { KeyboardAvoidingView, Linking, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { api, isOffline, type ScanResult } from '@/features/game/api'
import { useGame } from '@/features/game/game-provider'
import { play } from '@/features/look/sound'
import { LoadingCreature } from '@/features/look/loading'
import { useFocused } from '@/features/look/use-focused'
import { look } from '@/features/look/tokens'
import { Body, Card, Display, PrimaryButton, TextButton } from '@/features/look/ui'

type Outcome = { kind: 'busy' } | { kind: 'message'; title: string; text: string } | { kind: 'water' }

/**
 * Scan to Discover. Point at a Solana token QR (a mint address or a Solana Pay link) and its creature surfaces.
 * Scanning never opens links, builds transactions or signs anything, and never adds to the album by itself: a found
 * token only opens an encounter (a single-use grant from the server); the player still has to catch it.
 */
export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions()
  const focused = useFocused()
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const { begin } = useGame()
  const [torch, setTorch] = useState(false)
  const [manual, setManual] = useState(false)
  const [text, setText] = useState('')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const locked = useRef(false)
  const sweep = useSharedValue(0)
  const box = Math.min(width - 80, 280)

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain && permission.status === 'undetermined') void requestPermission()
  }, [permission, requestPermission])
  useEffect(() => {
    sweep.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true)
  }, [sweep])
  const line = useAnimatedStyle(() => ({ transform: [{ translateY: sweep.value * (box - 8) }] }))

  const resolve = async (raw: string) => {
    if (locked.current) return
    locked.current = true
    void Haptics.selectionAsync()
    play('scanLock')
    // Refuse what is clearly not a token here, without a network call; the server re-checks everything anyway.
    const parsed = parseScan(raw)
    if (parsed.kind === 'refused') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      setOutcome({ kind: 'message', title: "That's not a creature", text: parsed.message })
      return
    }
    if (parsed.kind === 'share' && parsed.expires * 1000 < Date.now()) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      setOutcome({ kind: 'message', title: 'That code went stale', text: 'Creature codes last 10 minutes. Ask your friend to show it again.' })
      return
    }
    setOutcome({ kind: 'busy' })
    try {
      const result: ScanResult = await api.scan(raw)
      if (result.status === 'found') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        setOutcome({ kind: 'water' })
        const species = result.species
        begin({ mint: result.mint, habitat: result.habitat, rarity: species?.rarity ?? 'Unclassified', species, collected: false, daily: false, weekly: false, catchable: true }, result)
        setTimeout(() => router.replace('/encounter'), 1400)
        return
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      if (result.status === 'refused') setOutcome({ kind: 'message', title: "That's not a creature", text: result.message })
      else if (result.status === 'unsupported') setOutcome({ kind: 'message', title: 'Nothing in the water', text: result.message })
      else setOutcome({ kind: 'message', title: 'Coming soon', text: result.message })
    } catch (error) {
      setOutcome({ kind: 'message', title: isOffline(error) ? "You're offline" : 'Try again in a moment',
        text: error instanceof Error ? error.message : 'The wild is busy right now.' })
    }
  }
  const reset = () => {
    setOutcome(null)
    locked.current = false
  }
  const onScanned = ({ data }: BarcodeScanningResult) => { if (!outcome && !manual) void resolve(data) }
  const paste = async () => setText((await Clipboard.getStringAsync()).trim())
  const close = () => (router.canGoBack() ? router.back() : router.replace('/catch'))

  const denied = permission && !permission.granted && !permission.canAskAgain
  const camera = permission?.granted && focused && !manual

  return (
    <View style={{ flex: 1, backgroundColor: '#0B1A24' }}>
      {camera ? (
        <CameraView style={{ position: 'absolute', width, height }} facing="back" enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={outcome ? undefined : onScanned} />
      ) : null}
      {/* Viewfinder: dim everything but the square, with sticker-style corner brackets and a sweeping line. */}
      <View pointerEvents="none" style={{ position: 'absolute', width, height, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: box, height: box, borderRadius: 28, borderWidth: 2000, borderColor: 'rgba(11,26,36,0.6)', boxSizing: 'content-box', position: 'absolute' }} />
        <View style={{ width: box, height: box }}>
          {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => (
            <View key={`${x}${y}`} style={{ position: 'absolute', width: 44, height: 44, left: x ? undefined : -4, right: x ? -4 : undefined, top: y ? undefined : -4, bottom: y ? -4 : undefined,
              borderColor: '#FFFFFF', borderLeftWidth: x ? 0 : 6, borderRightWidth: x ? 6 : 0, borderTopWidth: y ? 0 : 6, borderBottomWidth: y ? 6 : 0,
              borderTopLeftRadius: !x && !y ? 22 : 0, borderTopRightRadius: x && !y ? 22 : 0, borderBottomLeftRadius: !x && y ? 22 : 0, borderBottomRightRadius: x && y ? 22 : 0 }} />
          ))}
          {camera && !outcome ? <Animated.View style={[{ position: 'absolute', left: 12, right: 12, top: 4, height: 4, borderRadius: 2, backgroundColor: look.primary, opacity: 0.9 }, line]} /> : null}
        </View>
      </View>

      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <RoundButton icon="close" label="Close scanner" onPress={close} />
        <Text style={{ fontFamily: look.display, fontSize: 22, color: '#FFFFFF' }}>Scan a token</Text>
        {permission?.granted ? <RoundButton icon={torch ? 'flash' : 'flash-off'} label={torch ? 'Turn torch off' : 'Turn torch on'} onPress={() => setTorch(!torch)} /> : <View style={{ width: 52 }} />}
      </View>

      <View style={{ flex: 1 }} />

      <KeyboardAvoidingView behavior="padding" style={{ paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 24) + 24, gap: 10 }}>
        {outcome?.kind === 'busy' ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <LoadingCreature size={56} />
            <Body size={15} bold color={look.ink}>Looking for it in the wild…</Body>
          </Card>
        ) : outcome?.kind === 'message' ? (
          <Card style={{ gap: 8 }}>
            <Text style={{ fontFamily: look.textHeavy, fontSize: 18, color: look.ink }}>{outcome.title}</Text>
            <Body size={15} color={look.ink}>{outcome.text}</Body>
            <PrimaryButton small label="Scan again" onPress={reset} />
          </Card>
        ) : manual || denied || (permission && !permission.granted) ? (
          <Card style={{ gap: 10 }}>
            {denied ? (
              <>
                <Text style={{ fontFamily: look.textHeavy, fontSize: 18, color: look.ink }}>Camera is off for WILD</Text>
                <Body size={14} color={look.ink}>Turn it on in Settings to scan, or paste a token address below.</Body>
                <TextButton label="Open Settings" align="flex-start" color={look.primary} onPress={() => void Linking.openSettings()} />
              </>
            ) : !manual && permission && !permission.granted ? (
              <>
                <Text style={{ fontFamily: look.textHeavy, fontSize: 18, color: look.ink }}>Allow the camera</Text>
                <Body size={14} color={look.ink}>WILD only uses it to read token QR codes. Or paste an address below.</Body>
                <TextButton label="Allow camera" align="flex-start" color={look.primary} onPress={() => void requestPermission()} />
              </>
            ) : <Text style={{ fontFamily: look.textHeavy, fontSize: 18, color: look.ink }}>Paste a token address</Text>}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput value={text} onChangeText={setText} placeholder="Mint address or solana: link" placeholderTextColor={look.muted}
                autoCapitalize="none" autoCorrect={false} accessibilityLabel="Token address"
                style={{ flex: 1, minHeight: 52, borderWidth: 2, borderColor: look.ink, borderRadius: 14, paddingHorizontal: 12, fontFamily: look.textBold, fontSize: 15, color: look.ink, backgroundColor: look.paper }} />
              <RoundButton icon="clipboard" label="Paste from clipboard" onPress={() => void paste()} light />
            </View>
            <PrimaryButton small label="Look it up" disabled={!text.trim()} onPress={() => void resolve(text.trim())} />
            {permission?.granted ? <TextButton label="Use the camera instead" onPress={() => setManual(false)} /> : null}
          </Card>
        ) : (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Body size={15} bold color="#FFFFFF" style={{ textAlign: 'center' }}>Point at a Solana token QR code</Body>
            <Pressable onPress={() => setManual(true)} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.16)' }}>
              <Text style={{ fontFamily: look.textHeavy, fontSize: 15, color: '#FFFFFF' }}>Paste an address instead</Text>
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
      {outcome?.kind === 'water' ? <SomethingInTheWater width={width} height={height} /> : null}
    </View>
  )
}

function RoundButton({ icon, label, onPress, light }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; light?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: light ? look.paper : 'rgba(255,255,255,0.92)', borderWidth: 2, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={22} color={look.ink} />
      </View>
    </Pressable>
  )
}

/** The transition: the screen floods with water, ripples spread, and the words surface. */
function SomethingInTheWater({ width, height }: { width: number; height: number }) {
  const flood = useSharedValue(0)
  const ripples = [useSharedValue(0), useSharedValue(0), useSharedValue(0)]
  useEffect(() => {
    flood.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.quad) })
    ripples.forEach((ripple, i) => { ripple.value = withDelay(250 + i * 260, withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) })) })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const water = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - flood.value) * height }] }))
  const size = Math.max(width, height)
  const [a, b, c] = ripples
  const r0 = useAnimatedStyle(() => ({ opacity: 1 - a.value, transform: [{ scale: 0.1 + a.value * 1.2 }] }))
  const r1 = useAnimatedStyle(() => ({ opacity: 1 - b.value, transform: [{ scale: 0.1 + b.value * 1.2 }] }))
  const r2 = useAnimatedStyle(() => ({ opacity: 1 - c.value, transform: [{ scale: 0.1 + c.value * 1.2 }] }))
  return (
    <Animated.View accessibilityLiveRegion="assertive" style={[{ position: 'absolute', width, height, backgroundColor: '#3E8BFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, water]}>
      {[r0, r1, r2].map((style, i) => (
        <Animated.View key={i} style={[{ position: 'absolute', width: size, height: size, borderRadius: size, borderWidth: 10, borderColor: 'rgba(255,255,255,0.7)' }, style]} />
      ))}
      <Display size={36} color="#FFFFFF" style={{ textAlign: 'center', paddingHorizontal: 30 }}>Something&apos;s in the water…</Display>
    </Animated.View>
  )
}
