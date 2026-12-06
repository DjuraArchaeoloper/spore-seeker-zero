import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useEffect, useState } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import { api, ApiError, type Seal } from '@/features/game/api'
import { useGame } from '@/features/game/game-provider'
import { LoadingCreature } from '@/features/look/loading'
import { play } from '@/features/look/sound'
import { look } from '@/features/look/tokens'
import { Body, Card, PrimaryButton } from '@/features/look/ui'
import { walletProblem } from '@/features/save/sign'
import { SealWalletMismatch, sealWorldFirst } from './seal'

const SOLANA = '#14F195'

/**
 * "Sealed on Solana": a world first recorded as a devnet Memo transaction the player's saved wallet signs. Shows the
 * seal with a Solana Explorer link once it exists; for the first finder, offers to seal (or to save first). Free: the
 * game pays the devnet fee, and nothing here can touch mainnet.
 */
export function SealCard({ mint, compact }: { mint: string; compact?: boolean }) {
  const { me } = useGame()
  const wallet = useMobileWallet()
  const [seal, setSeal] = useState<Seal | null>(null)
  const [sealable, setSealable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    api.seal(mint).then((result) => {
      if (!live) return
      setSeal(result.seal)
      setSealable(result.sealable)
    }).catch(() => undefined)
    return () => { live = false }
  }, [mint])

  if (seal) {
    return (
      <Pressable onPress={() => void Linking.openURL(seal.explorerUrl)} accessibilityRole="link"
        accessibilityLabel={`Sealed on Solana devnet. Open the transaction in Solana Explorer`}>
        <Card color="#0F1726" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} pad={compact ? 10 : 14}>
          <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 3, borderColor: SOLANA, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-12deg' }] }}>
            <Ionicons name="checkmark-done" size={24} color={SOLANA} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: look.display, fontSize: 18, color: '#FFFFFF' }}>{seal.status === 'sealed' ? 'Sealed on Solana' : 'Sealing on Solana…'}</Text>
            <Text style={{ fontFamily: look.text, fontSize: 12, color: '#B9C4D8' }}>World first, signed by your wallet · devnet · {seal.signature.slice(0, 6)}…{seal.signature.slice(-4)}</Text>
          </View>
          <Ionicons name="open-outline" size={20} color="#B9C4D8" />
        </Card>
      </Pressable>
    )
  }
  if (!sealable) return null

  const saved = Boolean(me?.wallet)
  const start = async () => {
    if (!saved) { router.push('/save'); return }
    setBusy(true)
    setNote(null)
    try {
      const result = await sealWorldFirst(wallet, mint)
      setSeal(result)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      play('worldFirst', 0.8)
    } catch (error) {
      if (error instanceof SealWalletMismatch) setNote(`Pick the wallet your collection is saved to (${error.expected.slice(0, 4)}…${error.expected.slice(-4)}).`)
      else if (error instanceof ApiError) setNote(error.message)
      else setNote(walletProblem(error) === 'rejected' ? 'No seal this time. Your world first is still yours.' : walletProblem(error) === 'no_wallet'
        ? 'Install a Solana wallet to seal it.' : "The seal didn't go through. Try again in a moment.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card style={{ gap: 8 }} pad={compact ? 10 : 14}>
      <Text style={{ fontFamily: look.textHeavy, fontSize: 15, color: look.ink }}>Seal this world first on Solana</Text>
      <Body size={13}>{saved
        ? 'Your wallet signs a free devnet transaction that records you found it first. The game pays the fee; nothing is sent from your wallet.'
        : 'Save your collection to a wallet first, then sign a free devnet seal of your world first.'}</Body>
      {busy ? <LoadingCreature label="Asking your wallet…" size={64} /> : (
        <PrimaryButton small label={saved ? 'Seal on Solana · free' : 'Save, then seal'} color={SOLANA} ink="#0F1726" onPress={() => void start()} />
      )}
      {note ? <Body size={13} color={look.ink}>{note}</Body> : null}
    </Card>
  )
}
