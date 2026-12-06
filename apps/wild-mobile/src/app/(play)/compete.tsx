import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { api, isOffline, type BoardRow, type Compete as CompeteData, type Target } from '@/features/game/api'
import { LoadingCreature } from '@/features/look/loading'
import { look, symbolOf, timeLeft } from '@/features/look/tokens'
import { Body, Card, Display, Notice, Pill, StampBadge, TextButton } from '@/features/look/ui'

const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  'First specimen': 'sparkles', 'Ten species found': 'albums', 'First finder': 'flag', 'Four habitats explored': 'compass',
  'Daily explorer': 'sunny', 'Seven daily expeditions': 'calendar', 'Weekly pathfinder': 'map', 'Five weekly expeditions': 'trail-sign',
  'Naturalist of every habitat': 'leaf', 'Daily expedition complete': 'checkmark-done',
}
const STAMP_COLORS = ['#FFD23F', '#5CE1B9', '#FF8A5B', '#3E8BFF', '#FF5FA2']

function TargetChip({ target, color }: { target: Target; color: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 32, borderRadius: 16, borderWidth: 2, borderColor: look.ink,
      backgroundColor: target.caught ? color : look.card }}>
      {target.caught ? <Ionicons name="checkmark" size={14} color={look.ink} /> : null}
      <Text style={{ fontFamily: look.textHeavy, fontSize: 13, color: look.ink }}>{target.symbol ? symbolOf(target.symbol) : '???'}</Text>
    </View>
  )
}

function Board({ rows }: { rows: BoardRow[] }) {
  if (!rows.length) return <Body size={14}>No one on this board yet. Catch something to be first!</Body>
  const you = rows.find((row) => row.you)
  const top = rows.slice(0, 10)
  return (
    <View>
      {[...top, ...(you && !top.includes(you) ? [you] : [])].map((row) => (
        <View key={`${row.place}-${row.handle}`} accessibilityLabel={`Place ${row.place}, ${row.you ? 'you, ' : ''}${row.handle}, ${row.score} points`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 12, backgroundColor: row.you ? '#FFE9A8' : 'transparent' }}>
          <Text style={{ width: 30, fontFamily: look.display, fontSize: 18, color: look.ink }}>{row.place}</Text>
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: look.textHeavy, fontSize: 15, color: look.ink }}>{row.you ? `${row.handle} (you)` : row.handle}</Text>
          <Text style={{ fontFamily: look.textBold, fontSize: 12, color: look.muted }}>{row.finds} found</Text>
          <Text style={{ width: 54, textAlign: 'right', fontFamily: look.display, fontSize: 17, color: look.ink }}>{row.score}</Text>
        </View>
      ))}
    </View>
  )
}

/** Compete, light: today's goal, this week's route, two standings, achievements as stamps. Existing rules only. */
export default function Compete() {
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [data, setData] = useState<CompeteData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [period, setPeriod] = useState<'weekly' | 'global'>('weekly')
  const [loading, setLoading] = useState(false)
  const load = useCallback(async () => {
    setLoading(true)
    try {
      setData(await api.compete())
      setError(null)
    } catch (cause) {
      setError(isOffline(cause) ? "You're offline. Standings show up once you're back." : cause instanceof Error ? cause.message : 'Could not load standings.')
    } finally {
      setLoading(false)
    }
  }, [])
  useFocusEffect(useCallback(() => { void load() }, [load]))
  const stamp = (width - 40 - 2 * 12) / 3

  return (
    <ScrollView style={{ flex: 1, backgroundColor: look.paper }} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 40, gap: 14 }}>
      <Display size={38}>Compete</Display>
      {error ? <Notice tone="warn" text={error} action="Retry" onAction={() => void load()} /> : null}
      {!data && !error ? <LoadingCreature label="Reading the standings…" /> : null}
      {data ? (
        <>
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>Today&apos;s expedition</Text>
              <Text style={{ fontFamily: look.display, fontSize: 20, color: look.ink }}>{data.daily.seen.length} / {data.daily.goal}</Text>
            </View>
            <Body size={13}>Catch the marked creatures in {look.habitats[data.daily.habitat.id].label} ({look.habitats[data.daily.habitat.id].plain.toLowerCase()}).</Body>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {data.daily.targets.map((target) => <TargetChip key={target.mint} target={target} color={look.habitats[data.daily.habitat.id].color} />)}
            </View>
          </Card>

          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: look.textHeavy, fontSize: 17, color: look.ink }}>Weekly route</Text>
              <Text style={{ fontFamily: look.display, fontSize: 20, color: look.ink }}>{data.progress.weekly.seen.length} / {data.weekly.goal}</Text>
            </View>
            <Body size={13}>One target in each habitat · ends in {timeLeft(data.weekly.endsAt)} · {data.weekly.completed} routes finished</Body>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {data.weekly.targets.map((target) => <TargetChip key={target.mint} target={target} color={look.habitats[target.habitat.id].color} />)}
            </View>
          </Card>

          <Card style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill label="This week" selected={period === 'weekly'} onPress={() => setPeriod('weekly')} />
              <Pill label="All time" selected={period === 'global'} onPress={() => setPeriod('global')} />
            </View>
            <Board rows={data.boards[period]} />
            {!data.saved ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Body size={13} style={{ flex: 1 }}>Save your collection to a wallet to appear here.</Body>
                <TextButton label="Save" onPress={() => router.push('/save')} color={look.primary} />
              </View>
            ) : null}
            <Body size={12}>Points: 10 a find, 15 a world first, 12 a new habitat, 35 a weekly route.</Body>
          </Card>

          <Text style={{ fontFamily: look.textHeavy, fontSize: 19, color: look.ink, marginTop: 4 }}>Achievements</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {data.achievements.map((achievement, index) => (
              <View key={achievement.name} style={{ width: stamp, alignItems: 'center', gap: 4 }}
                accessibilityLabel={`${achievement.name}, ${achievement.earned ? 'earned' : 'locked'}. ${achievement.detail}`}>
                <StampBadge size={Math.min(stamp, 104)} fill={STAMP_COLORS[index % STAMP_COLORS.length]} empty={!achievement.earned}>
                  <Ionicons name={ICONS[achievement.name] ?? 'ribbon'} size={30} color={achievement.earned ? look.ink : '#CDBFA8'} />
                </StampBadge>
                <Text numberOfLines={2} style={{ fontFamily: look.textHeavy, fontSize: 12, color: achievement.earned ? look.ink : look.muted, textAlign: 'center' }}>{achievement.name}</Text>
                {!achievement.earned ? <Text numberOfLines={2} style={{ fontFamily: look.text, fontSize: 11, color: look.muted, textAlign: 'center' }}>{achievement.detail}</Text> : null}
              </View>
            ))}
          </View>
        </>
      ) : null}
    </ScrollView>
  )
}
