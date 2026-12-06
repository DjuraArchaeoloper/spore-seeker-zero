import Ionicons from '@expo/vector-icons/Ionicons'
import { router, Tabs } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useGame } from '@/features/game/game-provider'
import { looks } from '@/features/look/tokens'

type TabProps = { state: { index: number; routes: { key: string; name: string }[] }; navigation: { navigate: (name: string) => void } }

const items = {
  catch: { label: 'Catch', icon: 'paw' },
  collect: { label: 'Collect', icon: 'albums' },
  compete: { label: 'Compete', icon: 'trophy' },
} as const

/** Catch / Collect / Compete, with Scan raised in the middle. Every target is at least 56dp. */
function GameTabs({ state, navigation }: TabProps) {
  const { variant } = useGame()
  const look = looks[variant]
  const insets = useSafeAreaInsets()
  const route = (name: keyof typeof items) => {
    const index = state.routes.findIndex((r) => r.name === name)
    const focused = state.index === index
    const item = items[name]
    return (
      <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={item.label}
        onPress={() => navigation.navigate(name)} style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
        <Ionicons name={focused ? item.icon : (`${item.icon}-outline` as 'paw')} size={26} color={focused ? look.ink : look.muted} />
        <Text style={{ fontFamily: focused ? look.textHeavy : look.textBold, fontSize: 12, color: focused ? look.ink : look.muted }}>{item.label}</Text>
      </Pressable>
    )
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', backgroundColor: variant === 'A' ? look.card : '#FFFDF4',
      borderTopWidth: look.outline, borderColor: look.ink, paddingBottom: insets.bottom, paddingHorizontal: 8, height: 70 + insets.bottom }}>
      {route('catch')}
      {route('collect')}
      <View style={{ width: 92, alignItems: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Scan a token" onPress={() => router.push('/scan')}
          style={{ position: 'absolute', bottom: 18, width: 76, height: 76, borderRadius: 38, backgroundColor: look.primary,
            borderWidth: look.outline + 1, borderColor: look.ink, alignItems: 'center', justifyContent: 'center',
            shadowColor: look.ink, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
          <Ionicons name="scan" size={34} color={look.primaryInk} />
        </Pressable>
        <Text style={{ fontFamily: look.textHeavy, fontSize: 12, color: look.ink, marginBottom: 10 }}>Scan</Text>
      </View>
      {route('compete')}
    </View>
  )
}

export default function PlayLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <GameTabs {...(props as unknown as TabProps)} />}>
      <Tabs.Screen name="catch" />
      <Tabs.Screen name="collect" />
      <Tabs.Screen name="compete" />
    </Tabs>
  )
}
