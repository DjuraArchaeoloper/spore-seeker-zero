import Ionicons from '@expo/vector-icons/Ionicons'
import Constants from 'expo-constants'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Switch, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { OrganismRenderer } from '@/features/companion/organism-renderer'
import { isMuted, play, setMuted } from '@/features/look/sound'
import { useGame } from '@/features/game/game-provider'
import { look, relativeTime, shortAddress } from '@/features/look/tokens'
import { Body, Card, Display, PrimaryButton, StampBadge, TextButton } from '@/features/look/ui'

const pad = (n: number) => String(n).padStart(6, '0')

/** Explorer identity: the album count, the saved wallet, and Seeker perks (Verified Seeker, the SPØR companion). */
export default function Me() {
  const { me, collection, refreshMe, offline } = useGame()
  const insets = useSafeAreaInsets()
  useFocusEffect(useCallback(() => { void refreshMe() }, [refreshMe]))
  const collected = me?.explorer.collected ?? collection?.collected ?? 0
  const wallet = me?.wallet ?? null
  const seeker = me?.seeker?.verified ?? false
  const companion = me?.companion ?? null
  const [muted, setMutedState] = useState(isMuted)
  const toggleSound = () => {
    const next = !muted
    setMuted(next)
    setMutedState(next)
    if (!next) play('tap')
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: look.paper }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refreshMe()} />}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 40, gap: 14 }}>
      <Display size={38}>Me</Display>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: look.habitats.reef.color, borderWidth: look.outline, borderColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="person" size={28} color={look.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontFamily: look.textHeavy, fontSize: 18, color: look.ink }}>
            {me?.explorer.handle ? `@${me.explorer.handle}` : wallet ? shortAddress(wallet.address) : 'Guest explorer'}
          </Text>
          <Body size={14}>{collected} species collected · {me?.explorer.firsts ?? 0} {me?.explorer.firsts === 1 ? 'world first' : 'world firsts'}</Body>
        </View>
        {seeker ? (
          <View accessibilityLabel="Verified Seeker" style={{ alignItems: 'center' }}>
            <StampBadge size={62} fill="#FFD23F"><Ionicons name="phone-portrait" size={20} color={look.ink} /></StampBadge>
          </View>
        ) : null}
      </Card>

      {wallet ? (
        <Card style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="shield-checkmark" size={22} color={look.good} />
            <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>Collection saved</Text>
          </View>
          <Body size={14} color={look.ink}>Saved to {shortAddress(wallet.address)} {relativeTime(wallet.linkedAt)}. Sign in with this wallet on any phone to get it back.</Body>
          {seeker ? <Body size={14} bold color={look.ink}>✓ Verified Seeker: this wallet holds a Seeker Genesis Token.</Body> : null}
          <TextButton label="Remove wallet" align="flex-start" color={look.muted} onPress={() => router.push('/save?mode=unlink')} />
        </Card>
      ) : (
        <Card color="#E3F6FF" style={{ gap: 8 }}>
          <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>Save your collection</Text>
          <Body size={14} color={look.ink}>Right now your album lives on this phone only. Sign a free message with your wallet so it survives a reinstall. No transaction, no fee.</Body>
          <PrimaryButton small label={collected > 0 ? 'Save to wallet' : 'Restore with wallet'} onPress={() => router.push('/save')} />
        </Card>
      )}

      {companion ? (
        <Card style={{ alignItems: 'center', gap: 4 }}>
          <Text style={{ fontFamily: look.textHeavy, fontSize: 13, color: look.muted, letterSpacing: 1 }}>YOUR SPØR COMPANION</Text>
          <View style={{ width: 220, height: 220, borderRadius: 110, backgroundColor: '#0E1430', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginVertical: 6 }}>
            <OrganismRenderer genome={companion.genome} size={220} />
          </View>
          <Display size={26}>{`Organism #${pad(companion.organismNumber)} · Gen ${companion.generation}`}</Display>
          <Body size={13} style={{ textAlign: 'center' }}>Your SPØR Seeker organism swims beside you on Catch. Read from the SPØR collection; WILD never changes it.</Body>
        </Card>
      ) : wallet && seeker ? (
        <Card style={{ gap: 6 }}>
          <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>No SPØR organism yet</Text>
          <Body size={14}>Verified Seeker! Mint a SPØR organism in the SPØR app and it will swim beside you here.</Body>
        </Card>
      ) : (
        <Card style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="planet" size={22} color={look.ink} />
            <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>Seeker companions</Text>
          </View>
          <Body size={14}>Solana Seeker owners who save their collection get a Verified Seeker stamp, and their SPØR organism swims beside them while they catch.</Body>
          <Body size={13}>Everything else in WILD is the same for everyone.</Body>
        </Card>
      )}
      {me?.perksStatus === 'unavailable' ? <Body size={13}>Couldn&apos;t check Seeker perks just now. Pull down to try again.</Body> : null}
      {offline ? <Body size={13}>You&apos;re offline. This page updates when you reconnect.</Body> : null}

      <Pressable onPress={toggleSound} accessibilityRole="switch" accessibilityState={{ checked: !muted }} accessibilityLabel="Sound effects"
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={22} color={look.ink} />
          <Text style={{ fontFamily: look.textHeavy, fontSize: 16, color: look.ink }}>Sound effects</Text>
        </View>
        <Switch value={!muted} onValueChange={toggleSound} trackColor={{ true: look.primary, false: '#D9CDB8' }} thumbColor="#FFFFFF" />
      </Pressable>

      <View style={{ gap: 2, marginTop: 8 }}>
        <Body size={12}>Catching a creature never buys, sells or holds a token. Market data: CoinGecko. Seeker checks: Solana mainnet, read-only.</Body>
        <Body size={12}>SPØR WILD {Constants.expoConfig?.version ?? ''} · {String(Constants.expoConfig?.extra?.wildEnv ?? '')}</Body>
        {/* The template's wallet tools are for development builds only; the release build ships without the link. */}
        {Constants.expoConfig?.extra?.wildEnv !== 'release'
          ? <TextButton label="Wallet tools (developer)" align="flex-start" color={look.muted} onPress={() => router.push('/wallet')} /> : null}
      </View>
    </ScrollView>
  )
}
