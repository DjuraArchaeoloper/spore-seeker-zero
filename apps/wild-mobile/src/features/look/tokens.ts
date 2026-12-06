import type { HabitatId, Rarity } from '@/features/game/api'

/**
 * "Sticker Album": Pokémon GO energy with Neko Atsume charm. A bright, sunlit world where the catch is the hero:
 * die-cut stickers, a chunky rounded face, flat saturated colour. (Variant B "Field Trip" was retired in Run 2; only
 * its scalloped stamp shape lives on, for Compete badges and achievements.)
 */
export type Look = {
  name: string
  display: string
  displayAlt: string
  text: string
  textBold: string
  textHeavy: string
  ink: string
  paper: string
  sky: [string, string]
  ground: string
  primary: string
  primaryInk: string
  muted: string
  card: string
  outline: number
  shadow: number
  radius: number
  good: string
  habitats: Record<HabitatId, { color: string; deep: string; label: string; short: string; plain: string }>
  rarity: Record<Rarity, { fill: string; ink: string; sheen: string[] }>
}

export const look: Look = {
  name: 'Sticker Album',
  display: 'Baloo2_800ExtraBold',
  displayAlt: 'Baloo2_700Bold',
  text: 'Nunito_600SemiBold',
  textBold: 'Nunito_700Bold',
  textHeavy: 'Nunito_800ExtraBold',
  ink: '#3A2410',
  paper: '#FFF4DC',
  sky: ['#7FD8FF', '#FFF4DC'],
  ground: '#FFE7A8',
  primary: '#FF5A36',
  primaryInk: '#FFFFFF',
  muted: '#8A6E55',
  card: '#FFFFFF',
  outline: 3,
  shadow: 5,
  radius: 22,
  good: '#2BD46A',
  // Plain subtitles say what each CoinGecko survey actually lists (apps/wild/lib/server/provider.ts endpoints).
  habitats: {
    shoals: { color: '#FF8A5B', deep: '#E2562A', label: 'Hatchery Shoals', short: 'Shoals', plain: 'Brand-new tokens' },
    reef: { color: '#3DD6A0', deep: '#12A877', label: 'Fossil Reef', short: 'Reef', plain: 'Long-running tokens' },
    storm: { color: '#FF5FA2', deep: '#D9357C', label: 'Storm Belt', short: 'Storm', plain: "Today's biggest movers" },
    deep: { color: '#3E8BFF', deep: '#1F63D6', label: 'Quiet Deep', short: 'Deep', plain: 'Rarely traded tokens' },
  },
  rarity: {
    Elusive: { fill: '#FFD23F', ink: '#3A2410', sheen: ['#FFF6B8', '#FF9EDB', '#9CF3FF', '#C9FF8F', '#FFF6B8'] },
    Uncommon: { fill: '#5CE1B9', ink: '#0F3B2E', sheen: ['#E8FFF6', '#9EF0D8', '#E8FFF6'] },
    Common: { fill: '#FFFFFF', ink: '#3A2410', sheen: [] },
    Unclassified: { fill: '#E9E3D7', ink: '#3A2410', sheen: [] },
  },
}

export const HABITAT_ORDER: HabitatId[] = ['shoals', 'reef', 'storm', 'deep']

export const symbolOf = (symbol: string) => (symbol.startsWith('$') ? symbol : `$${symbol}`)
export const shortAddress = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`

export function relativeTime(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return 'time unknown'
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} days ago`
}

export function timeLeft(iso: string, now = Date.now()) {
  const minutes = Math.max(0, Math.round((Date.parse(iso) - now) / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h`
  return `${Math.round(hours / 24)} days`
}

export const ATTRIBUTION_TEXT = 'Data provided by CoinGecko'
export const ATTRIBUTION_URL = 'https://www.coingecko.com/en/api'
