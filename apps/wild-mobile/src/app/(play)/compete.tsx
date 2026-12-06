import { router } from 'expo-router'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useGame } from '@/features/game/game-provider'
import { useLook } from '@/features/look/use-look'
import { Display } from '@/features/look/ui'

/** Compete-light lands in Run 2. For now: today's and this week's objectives, and the wallet tools. */
export default function Compete() {
  const look = useLook()
  const { world, variant, setVariant } = useGame()
  const insets = useSafeAreaInsets()
  const progress = world?.progress
  const row = (title: string, detail: string) => (
    <View style={{ backgroundColor: look.card, borderWidth: look.outline, borderColor: look.ink, borderRadius: look.radius - 6, padding: 14, gap: 4 }}>
      <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>{title}</Text>
      <Text style={{ fontFamily: look.text, fontSize: 14, color: look.muted }}>{detail}</Text>
    </View>
  )
  return (
    <ScrollView style={{ flex: 1, backgroundColor: look.paper }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 40, gap: 12 }}>
      <Display look={look} size={36}>Compete</Display>
      {row('Daily expedition', progress ? `${progress.daily.seen.length} / ${progress.daily.goal} in ${look.habitats[progress.daily.habitat].label}` : '…')}
      {row('Weekly route', progress ? `${progress.weekly.seen.length} / ${progress.weekly.goal} habitats this week` : '…')}
      <Pressable accessibilityRole="button" onPress={() => router.push('/wallet')} style={{ minHeight: 56, justifyContent: 'center' }}>
        <Text style={{ fontFamily: look.textHeavy, fontSize: 15, color: look.ink }}>Wallet (Mobile Wallet Adapter) ›</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => setVariant(variant === 'A' ? 'B' : 'A')} style={{ minHeight: 56, justifyContent: 'center' }}>
        <Text style={{ fontFamily: look.textBold, fontSize: 14, color: look.muted }}>Design preview: {look.name} (tap to switch)</Text>
      </Pressable>
    </ScrollView>
  )
}
