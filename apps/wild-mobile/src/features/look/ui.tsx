import { Canvas, Circle, LinearGradient, Path, Rect, Skia, vec } from '@shopify/react-native-skia'
import * as Haptics from 'expo-haptics'
import { useEffect, useMemo, type ReactNode } from 'react'
import { Dimensions, Linking, Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated'
import { play } from './sound'
import { ATTRIBUTION_TEXT, ATTRIBUTION_URL, look } from './tokens'
import { useFocused } from './use-focused'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

/** The one big action on a screen. Squashes under the thumb and springs back. 60dp tall. */
export function PrimaryButton({ label, onPress, disabled, icon, color = look.primary, ink = look.primaryInk, small }: {
  label: string; onPress: () => void; disabled?: boolean; icon?: ReactNode; color?: string; ink?: string; small?: boolean
}) {
  const press = useSharedValue(0)
  const height = small ? 52 : 60
  const body = useAnimatedStyle(() => ({
    transform: [{ translateY: press.value * look.shadow }, { scaleX: 1 + press.value * 0.03 }, { scaleY: 1 - press.value * 0.05 }],
  }))
  return (
    <View style={{ height: height + look.shadow, opacity: disabled ? 0.5 : 1 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: look.shadow, height, borderRadius: look.radius, backgroundColor: look.ink }} />
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: Boolean(disabled) }}
        disabled={disabled}
        onPressIn={() => { press.value = withTiming(1, { duration: 70 }) }}
        onPressOut={() => { press.value = withSpring(0, { damping: 9, stiffness: 320 }) }}
        onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); play('tap', 0.6); onPress() }}
        style={[{
          height, borderRadius: look.radius, backgroundColor: color, borderWidth: look.outline, borderColor: look.ink,
          alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, overflow: 'hidden',
        }, body]}
      >
        {icon}
        <Text style={{ fontFamily: look.display, fontSize: small ? 19 : 22, color: ink, letterSpacing: 0.2, includeFontPadding: false }}>{label}</Text>
      </AnimatedPressable>
    </View>
  )
}

/** A quieter text button with a 48dp target. */
export function TextButton({ label, onPress, color = look.ink, align = 'center' }: {
  label: string; onPress: () => void; color?: string; align?: 'center' | 'flex-start' | 'flex-end'
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={{ minHeight: 48, justifyContent: 'center', alignItems: align, paddingHorizontal: 8 }}>
      <Text style={{ fontFamily: look.textHeavy, fontSize: 16, color }}>{label}</Text>
    </Pressable>
  )
}

/** Plain display type. */
export function Display({ children, size = 40, color, style, lines, fit }: {
  children: string; size?: number; color?: string; style?: StyleProp<TextStyle>; lines?: number; fit?: boolean
}) {
  return (
    <Text numberOfLines={lines} adjustsFontSizeToFit={fit} minimumFontScale={0.6}
      style={[{ fontFamily: look.display, fontSize: size, lineHeight: size * 1.08, color: color ?? look.ink, includeFontPadding: false }, style]}>
      {children}
    </Text>
  )
}

export function Body({ children, size = 15, color = look.muted, bold, style, lines }: {
  children: ReactNode; size?: number; color?: string; bold?: boolean; style?: StyleProp<TextStyle>; lines?: number
}) {
  return (
    <Text numberOfLines={lines} style={[{ fontFamily: bold ? look.textHeavy : look.text, fontSize: size, lineHeight: size * 1.35, color }, style]}>
      {children}
    </Text>
  )
}

/** A white sticker-card with an ink outline and a hard shadow. */
export function Card({ children, style, tilt = 0, color = look.card, pad = 14 }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; tilt?: number; color?: string; pad?: number
}) {
  return (
    <View style={[{
      backgroundColor: color, borderWidth: look.outline, borderColor: look.ink, borderRadius: look.radius - 6, padding: pad,
      shadowColor: look.ink, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 3 }, elevation: 0,
      transform: tilt ? [{ rotate: `${tilt}deg` }] : undefined,
    }, style]}>
      {children}
    </View>
  )
}

export function Chip({ label, fill, ink = look.ink, style, small }: { label: string; fill: string; ink?: string; style?: StyleProp<ViewStyle>; small?: boolean }) {
  return (
    <View style={[{
      paddingHorizontal: small ? 8 : 12, height: small ? 22 : 30, borderRadius: 15, backgroundColor: fill, borderWidth: 2, borderColor: look.ink,
      alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start',
    }, style]}>
      <Text style={{ fontFamily: look.textHeavy, fontSize: small ? 11 : 13, color: ink, letterSpacing: 0.4, includeFontPadding: false }}>{label.toUpperCase()}</Text>
    </View>
  )
}

/** A selectable filter pill with a 48dp target. */
export function Pill({ label, selected, onPress, color = look.primary }: { label: string; selected: boolean; onPress: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={label} onPress={onPress}
      style={{ minHeight: 48, justifyContent: 'center' }}>
      <View style={{ paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 2, borderColor: look.ink, justifyContent: 'center',
        backgroundColor: selected ? color : look.card }}>
        <Text style={{ fontFamily: look.textHeavy, fontSize: 14, color: selected ? (color === look.primary ? look.primaryInk : look.ink) : look.ink }}>{label}</Text>
      </View>
    </Pressable>
  )
}

/** "Data provided by CoinGecko", linked, wherever market data appears (CoinGecko API Terms, attribution). */
export function Attribution({ time, color = look.muted, align = 'left' }: { time?: string | null; color?: string; align?: 'left' | 'center' }) {
  return (
    <Pressable onPress={() => void Linking.openURL(ATTRIBUTION_URL)} accessibilityRole="link" accessibilityLabel={ATTRIBUTION_TEXT} hitSlop={10}
      style={{ minHeight: 28, justifyContent: 'center' }}>
      <Text style={{ fontFamily: look.text, fontSize: 12, color, textAlign: align }}>
        {time ? `${time} · ` : ''}<Text style={{ textDecorationLine: 'underline' }}>{ATTRIBUTION_TEXT}</Text>
      </Text>
    </Pressable>
  )
}

export const DISCLAIMER = "Collecting a creature doesn't buy, own or recommend the token."

/** A springy entrance: pops in with a little overshoot, the way a sticker slaps onto a page. */
export function usePop(delay = 0) {
  const scale = useSharedValue(0.6)
  const opacity = useSharedValue(0)
  useEffect(() => {
    scale.value = withSequence(withTiming(0.6, { duration: delay }), withSpring(1, { damping: 7, stiffness: 180, mass: 0.8 }))
    opacity.value = withSequence(withTiming(0, { duration: delay }), withTiming(1, { duration: 160 }))
  }, [delay, opacity, scale])
  return useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }))
}

/** A gentle repeating throb, for "look here" moments (one-time hints). */
export function useThrob(active: boolean) {
  const value = useSharedValue(0)
  useEffect(() => {
    value.value = active ? withRepeat(withSequence(withTiming(1, { duration: 650 }), withTiming(0, { duration: 650 })), -1) : withTiming(0)
  }, [active, value])
  return useAnimatedStyle(() => ({ transform: [{ scale: 1 + value.value * 0.12 }], opacity: active ? 1 : 0 }))
}

/** The sunlit world behind every screen: flat, saturated paper cut-outs (sun, two hills in the habitat colour). */
export function Backdrop({ width, height: windowHeight, accent, horizon = 0.62 }: { width: number; height: number; accent: string; horizon?: number }) {
  // Edge to edge: the window height stops above the gesture bar, so paint down to the physical screen edge.
  const height = Math.max(windowHeight, Dimensions.get('screen').height)
  const focused = useFocused()
  const hills = useMemo(() => {
    const y = height * horizon
    const back = Skia.PathBuilder.Make()
    back.moveTo(0, y + 30)
    back.cubicTo(width * 0.25, y - 50, width * 0.45, y - 40, width * 0.62, y + 4)
    back.cubicTo(width * 0.78, y + 40, width * 0.9, y - 30, width, y - 10)
    back.lineTo(width, height)
    back.lineTo(0, height)
    back.close()
    const front = Skia.PathBuilder.Make()
    front.moveTo(0, y + 70)
    front.cubicTo(width * 0.3, y + 20, width * 0.6, y + 110, width, y + 50)
    front.lineTo(width, height)
    front.lineTo(0, height)
    front.close()
    return { back: back.build(), front: front.build() }
  }, [width, height, horizon])
  if (!focused) return <View style={{ position: 'absolute', width, height, backgroundColor: look.sky[1] }} />
  return (
    <Canvas style={{ position: 'absolute', width, height }} pointerEvents="none">
      <Rect x={0} y={0} width={width} height={height}>
        <LinearGradient start={vec(0, 0)} end={vec(0, height * horizon)} colors={look.sky} />
      </Rect>
      <Circle cx={width * 0.82} cy={height * 0.12} r={64} color="#FFE45C" />
      <Circle cx={width * 0.82} cy={height * 0.12} r={88} color="rgba(255,228,92,0.25)" />
      <Path path={hills.back} color={accent} opacity={0.55} />
      <Path path={hills.front} color={look.ground} />
    </Canvas>
  )
}

/** The scalloped postage-stamp frame (kept from "Field Trip" for Compete badges and achievements only). */
export function StampBadge({ size, fill, children, empty }: { size: number; fill: string; children?: ReactNode; empty?: boolean }) {
  const shape = useMemo(() => {
    const path = Skia.PathBuilder.Make()
    const teeth = 18
    const outer = size / 2 - 3
    const inner = outer - Math.max(3, size * 0.05)
    for (let i = 0; i <= teeth * 2; i++) {
      const angle = (i / (teeth * 2)) * Math.PI * 2 - Math.PI / 2
      const r = i % 2 === 0 ? outer : inner
      const x = size / 2 + Math.cos(angle) * r
      const y = size / 2 + Math.sin(angle) * r
      if (i === 0) path.moveTo(x, y)
      else path.lineTo(x, y)
    }
    path.close()
    return path.build()
  }, [size])
  const ring = size / 2 - Math.max(10, size * 0.16)
  return (
    <View style={{ width: size, height: size }}>
      <Canvas style={{ position: 'absolute', width: size, height: size }} pointerEvents="none">
        <Path path={shape} color={look.ink} style="stroke" strokeWidth={Math.max(3, size * 0.05)} strokeJoin="round" opacity={empty ? 0.35 : 1} />
        <Path path={shape} color={empty ? '#EFE6D4' : fill} />
        <Circle cx={size / 2} cy={size / 2} r={ring} color="rgba(255,255,255,0.55)" />
        <Circle cx={size / 2} cy={size / 2} r={ring} color={look.ink} style="stroke" strokeWidth={2} opacity={empty ? 0.15 : 0.35} />
      </Canvas>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  )
}

/** A full-width notice strip for offline / stale / session states. */
export function Notice({ text, action, onAction, tone = 'info' }: { text: string; action?: string; onAction?: () => void; tone?: 'info' | 'warn' }) {
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: tone === 'warn' ? '#FFE0D6' : '#E3F6FF',
      borderWidth: 2, borderColor: look.ink, borderRadius: 14, paddingLeft: 12, paddingRight: action ? 4 : 12, paddingVertical: 4, minHeight: 48 }}>
      <Text style={{ flex: 1, fontFamily: look.textBold, fontSize: 13, lineHeight: 18, color: look.ink }}>{text}</Text>
      {action && onAction ? <TextButton label={action} onPress={onAction} color={look.primary} /> : null}
    </View>
  )
}

/** Type set directly on a painted scene: light, with a soft dark halo so it holds on any part of the plate. */
export const sceneText: TextStyle = { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 2 } }
