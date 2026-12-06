import { router } from 'expo-router'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLook } from '@/features/look/use-look'
import { Display } from '@/features/look/ui'

/** Explorer identity. Run 2 adds the wallet-verified explorer link and the SPØR Seeker companion here. */
export default function Me() {
  const look = useLook()
  const insets = useSafeAreaInsets()
  return (
    <ScrollView style={{ flex: 1, backgroundColor: look.paper }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, gap: 12 }}>
      <Display look={look} size={36}>Me</Display>
      <View style={{ backgroundColor: look.card, borderWidth: look.outline, borderColor: look.ink, borderRadius: look.radius - 6, padding: 14, gap: 6 }}>
        <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>Guest explorer</Text>
        <Text style={{ fontFamily: look.text, fontSize: 14, color: look.muted }}>Your collection is saved to this phone&apos;s explorer. No wallet needed to play.</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/wallet')} style={{ minHeight: 56, justifyContent: 'center' }}>
        <Text style={{ fontFamily: look.textHeavy, fontSize: 15, color: look.ink }}>Wallet (Mobile Wallet Adapter) ›</Text>
      </Pressable>
    </ScrollView>
  )
}
