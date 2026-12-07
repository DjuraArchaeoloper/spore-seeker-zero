import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { adoptToken, api, ApiError, isOffline } from '@/features/game/api'
import { flags, useGame } from '@/features/game/game-provider'
import { showTab } from '@/features/game/navigation'
import { signChallenge, walletProblem } from '@/features/save/sign'
import { useSheetPresence } from '@/features/look/sheets'
import { LoadingCreature } from '@/features/look/loading'
import { look, shortAddress } from '@/features/look/tokens'
import { Body, Card, Display, PrimaryButton, TextButton } from '@/features/look/ui'

type State =
  | { step: 'intro' }
  | { step: 'working'; text: string }
  | { step: 'linked'; wallet: string }
  | { step: 'restored'; wallet: string; collected: number }
  | { step: 'conflict'; wallet: string; collected: number; ticket: string }
  | { step: 'unlinked'; wallet: string }
  | { step: 'error'; title: string; text: string }

/**
 * "Save your collection": Sign In With Solana through Mobile Wallet Adapter. A signature, never a transaction.
 * Outcomes follow the server's linking rules: linked (keep this collection), restored (this phone takes the wallet's
 * album), conflict (the wallet already has one: switch, no merge), unlinked (needs a fresh signature).
 */
export default function Save() {
  const { mode } = useLocalSearchParams<{ mode?: string }>()
  const unlink = mode === 'unlink'
  const wallet = useMobileWallet()
  useSheetPresence()
  const { me, collection, refreshMe, refreshCollection, refreshWorld } = useGame()
  const insets = useSafeAreaInsets()
  const [state, setState] = useState<State>({ step: 'intro' })
  const ours = collection?.collected ?? 0

  const reload = async () => {
    await Promise.all([refreshMe(), refreshCollection(), refreshWorld()])
  }
  const fail = (error: unknown) => {
    console.warn('[wild-save] failed', error instanceof ApiError ? error.code : '', error instanceof Error ? error.message : String(error))
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    const problem = walletProblem(error)
    if (problem === 'rejected') setState({ step: 'error', title: 'No problem', text: 'You closed the wallet before signing, so nothing changed. You can try again any time.' })
    else if (problem === 'no_wallet') setState({ step: 'error', title: 'No wallet app found', text: 'Install a Solana wallet that supports Mobile Wallet Adapter, then try again.' })
    else if (isOffline(error)) setState({ step: 'error', title: "You're offline", text: 'Saving needs a connection. Nothing changed.' })
    else if (error instanceof ApiError && error.code === 'ticket_invalid') {
      // The switch offer lasts 5 minutes; signing again makes a fresh one.
      setState({ step: 'error', title: 'That offer timed out', text: 'Switching has to happen within 5 minutes of signing. Sign in again to get a fresh offer.' })
    } else if (error instanceof ApiError && (error.code === 'wallet_mismatch' || error.code === 'challenge_invalid' || error.code === 'signature_invalid' || error.code === 'rate_limited')) {
      setState({ step: 'error', title: "That didn't work", text: error.message })
    } else setState({ step: 'error', title: "That didn't work", text: 'Something went wrong while signing. Nothing changed. Try again.' })
  }

  const run = async () => {
    try {
      setState({ step: 'working', text: 'Opening your wallet…' })
      const signature = await signChallenge(wallet, unlink ? 'unlink' : 'link')
      setState({ step: 'working', text: 'Checking the signature…' })
      const outcome = await api.verify(signature)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      if (outcome.outcome === 'linked') {
        setState({ step: 'linked', wallet: outcome.wallet })
      } else if (outcome.outcome === 'restored') {
        await adoptToken(outcome.token)
        if (outcome.collected > 0) flags.set('returning', true)
        flags.set('sessionExpired', false)
        setState({ step: 'restored', wallet: outcome.wallet, collected: outcome.collected })
      } else if (outcome.outcome === 'conflict') {
        setState({ step: 'conflict', wallet: outcome.wallet, collected: outcome.collected, ticket: outcome.ticket })
        return
      } else setState({ step: 'unlinked', wallet: outcome.wallet })
      await reload()
    } catch (error) {
      fail(error)
    }
  }

  const switchTo = async (ticket: string, collected: number) => {
    try {
      setState({ step: 'working', text: 'Switching collections…' })
      const switched = await api.switchTo(ticket)
      await adoptToken(switched.token)
      flags.set('returning', true)
      flags.set('sessionExpired', false)
      await reload()
      setState({ step: 'restored', wallet: switched.wallet, collected })
    } catch (error) {
      fail(error)
    }
  }

  const close = () => (router.canGoBack() ? router.back() : router.replace('/catch'))
  const album = () => showTab('/collect')

  const icon = (name: keyof typeof Ionicons.glyphMap, color: string) => (
    <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color, borderWidth: look.outline, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={32} color={look.ink} />
    </View>
  )

  let body
  switch (state.step) {
    case 'intro':
      body = unlink ? (
        <>
          {icon('unlink', '#FFE0D6')}
          <Display size={30}>Remove this wallet?</Display>
          <Body size={15} color={look.ink}>Sign once with {me?.wallet ? shortAddress(me.wallet.address) : 'the saved wallet'} to confirm. Your creatures stay on this phone, but they won&apos;t come back after a reinstall.</Body>
          <PrimaryButton label="Sign to remove" onPress={() => void run()} />
        </>
      ) : (
        <>
          {icon('shield-checkmark', '#C9F2E2')}
          <Display size={30}>{ours > 0 ? 'Save your collection' : 'Restore your collection'}</Display>
          <Body size={15} color={look.ink}>
            {ours > 0
              ? `Sign a free message with your wallet. Your ${ours} ${ours === 1 ? 'creature comes' : 'creatures come'} back on any phone you sign in on.`
              : 'Sign in with the wallet you saved your album to, and it comes right back.'}
          </Body>
          <View style={{ gap: 4 }}>
            {['No transaction, no fee, nothing leaves your wallet', 'You can remove the wallet later', 'Playing never needs a wallet'].map((line) => (
              <View key={line} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Ionicons name="checkmark-circle" size={18} color={look.good} />
                <Body size={14} color={look.ink}>{line}</Body>
              </View>
            ))}
          </View>
          <PrimaryButton label="Connect wallet & sign" onPress={() => void run()} />
        </>
      )
      break
    case 'working':
      body = (
        <View style={{ alignItems: 'center', gap: 14, paddingVertical: 24 }}>
          <LoadingCreature size={110} />
          <Text accessibilityLiveRegion="polite" style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>{state.text}</Text>
          <Body size={13}>Approve the sign-in in your wallet.</Body>
        </View>
      )
      break
    case 'linked':
      body = (
        <>
          {icon('checkmark', '#C9F2E2')}
          <Display size={30}>Saved!</Display>
          <Body size={15} color={look.ink}>
            {ours > 0
              ? `Your ${ours} ${ours === 1 ? 'creature is' : 'creatures are'} saved to ${shortAddress(state.wallet)}. Sign in with it after a reinstall to get them back.`
              : `${shortAddress(state.wallet)} had no saved collection, so this phone's album is now saved to it. Everything you catch from here on comes back when you sign in with it.`}
          </Body>
          <PrimaryButton label="Done" onPress={close} />
        </>
      )
      break
    case 'restored':
      body = (
        <>
          {icon('sparkles', '#FFE9A8')}
          <Display size={30}>Welcome back!</Display>
          <Body size={15} color={look.ink}>{state.collected} {state.collected === 1 ? 'creature' : 'creatures'} restored from {shortAddress(state.wallet)}.</Body>
          <PrimaryButton label="Open my album" onPress={album} />
        </>
      )
      break
    case 'conflict':
      body = (
        <>
          {icon('swap-horizontal', '#E3F6FF')}
          <Display size={28}>{`This wallet already has a collection (${state.collected} ${state.collected === 1 ? 'creature' : 'creatures'}).`}</Display>
          <Body size={15} color={look.ink}>Switch to it? Collections never merge: this phone&apos;s current {ours} {ours === 1 ? 'creature stays' : 'creatures stay'} behind with its guest explorer.</Body>
          <PrimaryButton label="Switch to it" onPress={() => void switchTo(state.ticket, state.collected)} />
          <TextButton label="Keep playing this one" onPress={close} />
        </>
      )
      break
    case 'unlinked':
      body = (
        <>
          {icon('checkmark', '#C9F2E2')}
          <Display size={30}>Wallet removed</Display>
          <Body size={15} color={look.ink}>{shortAddress(state.wallet)} no longer holds this collection. You can save it again any time.</Body>
          <PrimaryButton label="Done" onPress={close} />
        </>
      )
      break
    case 'error':
      body = (
        <>
          {icon('alert', '#FFE0D6')}
          <Display size={28}>{state.title}</Display>
          <Body size={15} color={look.ink}>{state.text}</Body>
          <PrimaryButton label="Try again" onPress={() => void run()} />
          <TextButton label="Not now" onPress={close} />
        </>
      )
  }

  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(58,36,16,0.45)', justifyContent: 'flex-end' }}>
      <Pressable style={{ flex: 1 }} onPress={state.step === 'working' ? undefined : close} accessibilityLabel="Close" />
      <Card pad={22} style={{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: insets.bottom + 22, gap: 14 }}>
        {body}
        {state.step === 'intro' ? <TextButton label="Not now" onPress={close} /> : null}
      </Card>
    </View>
  )
}
