import Ionicons from '@expo/vector-icons/Ionicons'
import { router, Tabs } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { flags } from '@/features/game/game-provider'
import { play } from '@/features/look/sound'
import { look } from '@/features/look/tokens'
import { useThrob } from '@/features/look/ui'

type TabProps = { state: { index: number; routes: { key: string; name: string }[] } }

/** The game HUD: a deep night-water bar under every tab, so the chrome belongs to the world, not to a form. */
const HUD = '#0F1726'
const HUD_MUTED = '#8C9AB3'

const items = {
  catch: { label: 'Catch', icon: 'paw' },
  collect: { label: 'Collect', icon: 'albums' },
  compete: { label: 'Compete', icon: 'trophy' },
  me: { label: 'Me', icon: 'person-circle' },
} as const

/** A pulsing dot on Collect after the very first catch, until the album is opened once. */
function CollectHint({ active }: { active: boolean }) {
  const throb = useThrob(active)
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 6, right: '26%', width: 14, height: 14, borderRadius: 7,
      backgroundColor: look.primary, borderWidth: 2, borderColor: look.ink }, throb]} />
  )
}

/**
 * Catch / Collect · Scan · Compete / Me. Scan is raised dead centre. Every target is at least 56dp.
 * The bar first appears with the first reveal (Welcome and the first encounter have no nav).
 */
function GameTabs({ state }: TabProps) {
  const insets = useSafeAreaInsets()
  const current = state.routes[state.index]?.name
  const hint = flags.get('collectHint') && current !== 'collect'
  const route = (name: keyof typeof items) => {
    const focused = current === name
    const item = items[name]
    return (
      <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={item.label}
        onPress={() => {
          if (name === 'collect') flags.set('collectHint', false)
          play('tap', 0.45)
          router.navigate(`/${name}`)
        }}
        style={{ flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
        <Ionicons name={focused ? item.icon : (`${item.icon}-outline` as 'paw')} size={26} color={focused ? '#FFFFFF' : HUD_MUTED} />
        <Text style={{ fontFamily: focused ? look.textHeavy : look.textBold, fontSize: 12, color: focused ? '#FFFFFF' : HUD_MUTED }}>{item.label}</Text>
        {name === 'collect' ? <CollectHint active={hint} /> : null}
      </Pressable>
    )
  }
  return (
    <View style={{ backgroundColor: HUD, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.14)', paddingBottom: insets.bottom }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 68, paddingHorizontal: 6 }}>
        {route('catch')}
        {route('collect')}
        <View style={{ width: 88, height: 68, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 }}>
          <Text style={{ fontFamily: look.textHeavy, fontSize: 12, color: '#FFFFFF' }}>Scan</Text>
        </View>
        {route('compete')}
        {route('me')}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Scan a token QR code" onPress={() => router.push('/scan')}
        style={{ position: 'absolute', top: -34, alignSelf: 'center', width: 76, height: 76, borderRadius: 38, backgroundColor: look.primary,
          borderWidth: look.outline + 1, borderColor: look.ink, alignItems: 'center', justifyContent: 'center',
          shadowColor: look.ink, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
        <Ionicons name="scan" size={34} color={look.primaryInk} />
      </Pressable>
    </View>
  )
}

export default function PlayLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <GameTabs state={(props as unknown as TabProps).state} />}>
      <Tabs.Screen name="catch" />
      <Tabs.Screen name="collect" />
      <Tabs.Screen name="compete" />
      <Tabs.Screen name="me" />
      {/* Not in the bar (GameTabs draws only the four tabs). `href: null` would make it unreachable in this router. */}
      <Tabs.Screen name="reveal" />
    </Tabs>
  )
}
