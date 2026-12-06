import type { HabitatId, Rarity } from '@/features/game/api'
import type { Variant } from '@/features/game/game-provider'

/**
 * Two expressions of one locked direction: Pokémon GO energy with Neko Atsume charm. A bright, sunlit world where
 * the catch is the hero. A = "Sticker Album" (die-cut stickers, chunky rounded face, flat saturated colour).
 * B = "Field Trip" (toy-like illustrated world, outlined poster face, stamp badges).
 */
export type Look = {
  variant: Variant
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
  habitats: Record<HabitatId, { color: string; deep: string; label: string }>
  rarity: Record<Rarity, { fill: string; ink: string; sheen: string[] }>
}

const rarityA: Look['rarity'] = {
  Elusive: { fill: '#FFD23F', ink: '#3A2410', sheen: ['#FFF6B8', '#FF9EDB', '#9CF3FF', '#C9FF8F', '#FFF6B8'] },
  Uncommon: { fill: '#5CE1B9', ink: '#0F3B2E', sheen: ['#E8FFF6', '#9EF0D8', '#E8FFF6'] },
  Common: { fill: '#FFFFFF', ink: '#3A2410', sheen: [] },
  Unclassified: { fill: '#E9E3D7', ink: '#3A2410', sheen: [] },
}

export const looks: Record<Variant, Look> = {
  A: {
    variant: 'A',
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
    habitats: {
      shoals: { color: '#FF8A5B', deep: '#E2562A', label: 'Hatchery Shoals' },
      reef: { color: '#3DD6A0', deep: '#12A877', label: 'Fossil Reef' },
      storm: { color: '#FF5FA2', deep: '#D9357C', label: 'Storm Belt' },
      deep: { color: '#3E8BFF', deep: '#1F63D6', label: 'Quiet Deep' },
    },
    rarity: rarityA,
  },
  B: {
    variant: 'B',
    name: 'Field Trip',
    display: 'TitanOne_400Regular',
    displayAlt: 'TitanOne_400Regular',
    text: 'Rubik_500Medium',
    textBold: 'Rubik_700Bold',
    textHeavy: 'Rubik_800ExtraBold',
    ink: '#1D3B2A',
    paper: '#F3FBE9',
    sky: ['#9EE6FF', '#E9FFD9'],
    ground: '#7CD35C',
    primary: '#FFB627',
    primaryInk: '#1D3B2A',
    muted: '#5D7A61',
    card: '#FFFDF4',
    outline: 4,
    shadow: 6,
    radius: 28,
    habitats: {
      shoals: { color: '#FFB86B', deep: '#E8892B', label: 'Hatchery Shoals' },
      reef: { color: '#62D98A', deep: '#2FAE5C', label: 'Fossil Reef' },
      storm: { color: '#FF7E8A', deep: '#E04E5C', label: 'Storm Belt' },
      deep: { color: '#6CB6FF', deep: '#3388E0', label: 'Quiet Deep' },
    },
    rarity: {
      Elusive: { fill: '#FFB627', ink: '#1D3B2A', sheen: ['#FFF1C2', '#FFB627', '#FFF1C2'] },
      Uncommon: { fill: '#7FD6FF', ink: '#1D3B2A', sheen: [] },
      Common: { fill: '#FFFDF4', ink: '#1D3B2A', sheen: [] },
      Unclassified: { fill: '#E6EEDD', ink: '#1D3B2A', sheen: [] },
    },
  },
}

export function relativeTime(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return 'time unknown'
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} days ago`
}
