import {
  Canvas, Circle, Group, LinearGradient, Path, Rect, RoundedRect, Skia, Text as SkiaText, useFont, vec,
} from '@shopify/react-native-skia'
import * as Haptics from 'expo-haptics'
import { useEffect, useMemo, type ReactNode } from 'react'
import { Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withSequence, withTiming } from 'react-native-reanimated'
import type { Look } from './tokens'
import { useFocused } from './use-focused'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

/** The one big action on a screen. Squashes under the thumb and springs back. 60dp tall. */
export function PrimaryButton({ look, label, onPress, disabled, icon }: {
  look: Look; label: string; onPress: () => void; disabled?: boolean; icon?: ReactNode
}) {
  const press = useSharedValue(0)
  const body = useAnimatedStyle(() => ({
    transform: [{ translateY: press.value * look.shadow }, { scaleX: 1 + press.value * 0.03 }, { scaleY: 1 - press.value * 0.05 }],
  }))
  const pill = look.variant === 'B'
  return (
    <View style={{ height: 60 + look.shadow, opacity: disabled ? 0.5 : 1 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: look.shadow, height: 60, borderRadius: pill ? 30 : look.radius, backgroundColor: look.ink }} />
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPressIn={() => { press.value = withTiming(1, { duration: 70 }) }}
        onPressOut={() => { press.value = withSpring(0, { damping: 9, stiffness: 320 }) }}
        onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onPress() }}
        style={[{
          height: 60, borderRadius: pill ? 30 : look.radius, backgroundColor: look.primary,
          borderWidth: look.outline, borderColor: look.ink, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10,
          overflow: 'hidden',
        }, body]}
      >
        {pill ? <View style={{ position: 'absolute', top: 4, left: 28, right: 28, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' }} /> : null}
        {icon}
        <Text style={{ fontFamily: look.display, fontSize: 22, color: look.primaryInk, letterSpacing: look.variant === 'A' ? 0.2 : 0.6, includeFontPadding: false }}>
          {label}
        </Text>
      </AnimatedPressable>
    </View>
  )
}

/** Plain display type in the look's face. */
export function Display({ look, children, size = 40, color, style, lines }: {
  look: Look; children: string; size?: number; color?: string; style?: StyleProp<TextStyle>; lines?: number
}) {
  return (
    <Text numberOfLines={lines} style={[{ fontFamily: look.display, fontSize: size, lineHeight: size * (look.variant === 'A' ? 1.08 : 1.12), color: color ?? look.ink, includeFontPadding: false }, style]}>
      {children}
    </Text>
  )
}

const titanFont = require('../../../assets/fonts/TitanOne_400Regular.ttf')

/** Field Trip's poster headline: a thick ink outline around bright fill, like a sticker on a lunchbox. */
export function OutlinedTitle({ lines, size, fill, ink, width, align = 'center', stroke = 4.5 }: {
  lines: string[]; size: number; fill: string; ink: string; width: number; align?: 'center' | 'left'; stroke?: number
}) {
  const font = useFont(titanFont, size)
  const lineHeight = size * 1.12
  const height = lineHeight * lines.length + stroke * 2
  if (!font) return <View style={{ height }} />
  return (
    <Canvas style={{ width, height }} accessibilityRole="header" accessibilityLabel={lines.join(' ')}>
      {lines.map((line, index) => {
        const measured = font.measureText(line).width
        const x = align === 'center' ? (width - measured) / 2 : stroke
        const y = stroke + size * 0.92 + index * lineHeight
        return (
          <Group key={index}>
            <SkiaText x={x} y={y + stroke * 0.55} text={line} font={font} color={ink} style="stroke" strokeWidth={stroke * 2} strokeJoin="round" />
            <SkiaText x={x} y={y} text={line} font={font} color={ink} style="stroke" strokeWidth={stroke * 2} strokeJoin="round" />
            <SkiaText x={x} y={y} text={line} font={font} color={fill} />
          </Group>
        )
      })}
    </Canvas>
  )
}

export function Chip({ look, label, fill, ink, style }: { look: Look; label: string; fill: string; ink: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{
      paddingHorizontal: 12, height: 30, borderRadius: 15, backgroundColor: fill, borderWidth: 2, borderColor: look.ink,
      alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start',
    }, style]}>
      <Text style={{ fontFamily: look.textHeavy, fontSize: 13, color: ink, letterSpacing: 0.4, includeFontPadding: false }}>{label.toUpperCase()}</Text>
    </View>
  )
}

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

/**
 * The sunlit world behind every screen. A: flat, saturated paper cut-outs (sun, two hills in the habitat colour).
 * B: a toy diorama (puffy outlined clouds, rolling grass, round bushes) that creatures can pop out of.
 */
export function Backdrop({ look, width, height, accent, horizon = 0.62 }: {
  look: Look; width: number; height: number; accent: string; horizon?: number
}) {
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
  const bushes = useMemo(() => {
    const y = height * horizon + 64
    return [
      { x: width * 0.08, y, r: 30 }, { x: width * 0.16, y: y - 14, r: 24 }, { x: width * 0.86, y: y + 16, r: 34 },
      { x: width * 0.95, y: y - 6, r: 24 }, { x: width * 0.52, y: y + 40, r: 22 }, { x: width * 0.59, y: y + 30, r: 28 },
    ]
  }, [width, height, horizon])
  if (!focused) return <View style={{ position: 'absolute', width, height, backgroundColor: look.sky[1] }} />
  if (look.variant === 'A') {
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
  const cloud = (cx: number, cy: number, s: number, key: string) => (
    <Group key={key}>
      {[[-0.9, 0.15, 0.55], [-0.3, -0.2, 0.75], [0.4, -0.05, 0.65], [0.95, 0.2, 0.45]].map(([dx, dy, r], i) => (
        <Circle key={`o${i}`} cx={cx + dx * s} cy={cy + dy * s} r={r * s + 4} color={look.ink} />
      ))}
      {[[-0.9, 0.15, 0.55], [-0.3, -0.2, 0.75], [0.4, -0.05, 0.65], [0.95, 0.2, 0.45]].map(([dx, dy, r], i) => (
        <Circle key={`f${i}`} cx={cx + dx * s} cy={cy + dy * s} r={r * s} color="#FFFFFF" />
      ))}
      <RoundedRect x={cx - 1.4 * s} y={cy + 0.12 * s} width={2.8 * s} height={0.5 * s} r={0.25 * s} color="#FFFFFF" />
    </Group>
  )
  return (
    <Canvas style={{ position: 'absolute', width, height }} pointerEvents="none">
      <Rect x={0} y={0} width={width} height={height}>
        <LinearGradient start={vec(0, 0)} end={vec(0, height * horizon)} colors={look.sky} />
      </Rect>
      {cloud(width * 0.24, height * 0.2, 30, 'c1')}
      {cloud(width * 0.8, height * 0.28, 24, 'c2')}
      <Path path={hills.back} color={look.ink} style="stroke" strokeWidth={8} />
      <Path path={hills.back} color={accent} />
      <Path path={hills.front} color={look.ink} style="stroke" strokeWidth={8} />
      <Path path={hills.front} color={look.ground} />
      {bushes.map((bush, i) => <Circle key={`bo${i}`} cx={bush.x} cy={bush.y} r={bush.r + 4} color={look.ink} />)}
      {bushes.map((bush, i) => <Circle key={`bf${i}`} cx={bush.x} cy={bush.y} r={bush.r} color="#3FB34F" />)}
      {bushes.map((bush, i) => <Circle key={`bh${i}`} cx={bush.x - bush.r * 0.3} cy={bush.y - bush.r * 0.35} r={bush.r * 0.28} color="#7FE08A" />)}
    </Canvas>
  )
}

/** Field Trip's collectible frame: a scalloped postage-stamp badge with an ink rim. */
export function StampBadge({ size, fill, ink, children, empty }: { size: number; fill: string; ink: string; children?: ReactNode; empty?: boolean }) {
  const shape = useMemo(() => {
    const path = Skia.PathBuilder.Make()
    const teeth = 18
    const outer = size / 2 - 3
    const inner = outer - 6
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
  return (
    <View style={{ width: size, height: size }}>
      <Canvas style={{ position: 'absolute', width: size, height: size }} pointerEvents="none">
        <Path path={shape} color={ink} style="stroke" strokeWidth={6} strokeJoin="round" />
        <Path path={shape} color={empty ? '#E6EEDD' : fill} />
        <Circle cx={size / 2} cy={size / 2} r={size / 2 - 18} color="rgba(255,255,255,0.55)" />
        <Circle cx={size / 2} cy={size / 2} r={size / 2 - 18} color={ink} style="stroke" strokeWidth={2} opacity={0.35} />
      </Canvas>
      <View style={{ ...StyleFill, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  )
}

const StyleFill = { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 }
