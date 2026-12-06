import { router } from 'expo-router'
import { Text, View } from 'react-native'
import { useLook } from '@/features/look/use-look'
import { Display, PrimaryButton } from '@/features/look/ui'

/** Scan to Discover (token QR -> server-resolved encounter) is built in Run 2. */
export default function Scan() {
  const look = useLook()
  return (
    <View style={{ flex: 1, backgroundColor: look.paper, padding: 24, justifyContent: 'center', gap: 16 }}>
      <Display look={look} size={34}>Scan a token</Display>
      <Text style={{ fontFamily: look.textBold, fontSize: 16, lineHeight: 22, color: look.muted }}>
        Point the camera at a Solana token QR code to meet its creature. Coming in the next build.
      </Text>
      <PrimaryButton look={look} label="Back to the wild" onPress={() => router.back()} />
    </View>
  )
}
