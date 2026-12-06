import { useEffect } from 'react'
import { Text, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated'
import { CreatureArt, useCreature } from '@/features/creatures/creature-canvas'
import { look } from './tokens'

// A familiar silhouette for "something is on its way": the anglerfish (the SOL species). Any mint works.
const PLACEHOLDER = 'So11111111111111111111111111111111111111112'

/** Loading, the WILD way: a creature silhouette swimming back and forth with a breathing glow, never a bare spinner. */
export function LoadingCreature({ label, size = 96, tint = '#CDBFA8', color = look.muted }: {
  label?: string; size?: number; tint?: string; color?: string
}) {
  const creature = useCreature(PLACEHOLDER)
  const swim = useSharedValue(0)
  const breathe = useSharedValue(0)
  useEffect(() => {
    swim.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true)
    breathe.value = withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 700 })), -1)
  }, [swim, breathe])
  const style = useAnimatedStyle(() => ({ opacity: 0.45 + breathe.value * 0.4, transform: [{ translateX: (swim.value - 0.5) * size * 0.6 }] }))
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label ?? 'Loading'} style={{ alignItems: 'center', gap: 6, paddingVertical: 8 }}>
      <Animated.View style={style}>
        <CreatureArt creature={creature} size={size} mode="silhouette" silhouette={tint} />
      </Animated.View>
      {label ? <Text style={{ fontFamily: look.textBold, fontSize: 14, color }}>{label}</Text> : null}
    </View>
  )
}
