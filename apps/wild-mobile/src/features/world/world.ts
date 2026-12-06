import type { HabitatId } from '@/features/game/api'

/**
 * The light of each habitat (docs/design/POLISH.md). One consistent key light from the upper left everywhere; what
 * changes is its colour, strength and the environment's bounce on the creatures.
 *  - base: the scene's darkest fill (shown before the plate loads, and behind it)
 *  - shaft: light shafts; rim: the creature rim light; bounce: a slight environment tint on creatures (0..1 mix)
 *  - mote: drifting particles; vignette: the frame edge; glow: reveal burst light; accent: UI chrome on this scene
 */
export type HabitatWorld = {
  base: string
  shaft: { color: string; strength: number }
  rim: string
  bounce: { color: string; amount: number }
  mote: string
  vignette: string
  glow: string
  accent: string
  accentInk: string
  lightning?: boolean
}

export const world: Record<HabitatId, HabitatWorld> = {
  shoals: {
    base: '#2E8C82', shaft: { color: 'rgba(255,248,214,0.55)', strength: 0.9 }, rim: '#FFF4CF',
    bounce: { color: '#5FD3C0', amount: 0.08 }, mote: '#FFFFFF', vignette: 'rgba(6,40,44,0.55)',
    glow: 'rgba(255,244,200,0.55)', accent: '#FF8A5B', accentInk: '#3A1A0A',
  },
  reef: {
    base: '#5A3A18', shaft: { color: 'rgba(255,214,140,0.5)', strength: 0.85 }, rim: '#FFD98A',
    bounce: { color: '#D9A55A', amount: 0.1 }, mote: '#FFE7B0', vignette: 'rgba(40,20,4,0.6)',
    glow: 'rgba(255,214,140,0.55)', accent: '#F2B544', accentInk: '#3A2408',
  },
  storm: {
    base: '#1E1036', shaft: { color: 'rgba(206,170,255,0.45)', strength: 0.7 }, rim: '#D9C2FF',
    bounce: { color: '#8C5BE0', amount: 0.12 }, mote: '#E8D8FF', vignette: 'rgba(10,4,24,0.7)',
    glow: 'rgba(200,160,255,0.5)', accent: '#FF5FA2', accentInk: '#2A0A1A', lightning: true,
  },
  deep: {
    base: '#06162E', shaft: { color: 'rgba(150,205,255,0.4)', strength: 0.6 }, rim: '#A8D8FF',
    bounce: { color: '#2F6FC0', amount: 0.14 }, mote: '#BFE4FF', vignette: 'rgba(2,8,20,0.72)',
    glow: 'rgba(150,205,255,0.45)', accent: '#5AA8FF', accentInk: '#06162E',
  },
}
