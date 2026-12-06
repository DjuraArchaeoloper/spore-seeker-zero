import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createMMKV } from 'react-native-mmkv'
import { api, type Catch, type Collection, type Sighting, type World } from './api'

export type Variant = 'A' | 'B'
const storage = createMMKV({ id: 'spor-wild.game' })

type GameState = {
  world: World | null
  collection: Collection | null
  lastCatch: Catch | null
  encounter: Sighting | null
  error: string | null
  variant: Variant
  setVariant: (variant: Variant) => void
  refreshWorld: () => Promise<void>
  refreshCollection: () => Promise<void>
  begin: (sighting: Sighting) => void
  caught: (result: Catch) => void
  /** The best first creature: a catchable sighting with art, preferring today's expedition, then uncollected. */
  nextSighting: () => Sighting | null
}

const Context = createContext<GameState | null>(null)

export function GameProvider({ children }: { children: ReactNode }) {
  const [world, setWorld] = useState<World | null>(null)
  const [collection, setCollection] = useState<Collection | null>(null)
  const [lastCatch, setLastCatch] = useState<Catch | null>(null)
  const [encounter, setEncounter] = useState<Sighting | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [variant, setVariantState] = useState<Variant>(() => (storage.getString('variant') === 'B' ? 'B' : 'A'))

  const refreshWorld = useCallback(async () => {
    try {
      setWorld(await api.world())
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'WILD is unavailable.')
    }
  }, [])

  const refreshCollection = useCallback(async () => {
    try {
      setCollection(await api.collection())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'WILD is unavailable.')
    }
  }, [])

  useEffect(() => {
    void refreshWorld()
    void refreshCollection()
  }, [refreshWorld, refreshCollection])

  const value = useMemo<GameState>(() => ({
    world, collection, lastCatch, encounter, error, variant,
    setVariant: (next) => {
      storage.set('variant', next)
      setVariantState(next)
    },
    refreshWorld, refreshCollection,
    begin: setEncounter,
    caught: (result) => {
      setLastCatch(result)
      void refreshCollection()
      void refreshWorld()
    },
    nextSighting: () => {
      const all = world?.habitats.flatMap((habitat) => habitat.sightings.map((sighting) => ({ sighting, habitat }))) ?? []
      // The world list refreshes asynchronously after a catch, so also skip what this explorer already holds.
      const held = new Set([...(collection?.items ?? []).map((item) => item.mint), ...(lastCatch ? [lastCatch.species.mint] : [])])
      const open = all.filter(({ sighting }) => sighting.catchable && sighting.species && !sighting.collected && !held.has(sighting.mint))
      const pick = open.find(({ sighting }) => sighting.daily) ?? open.find(({ habitat }) => habitat.daily) ?? open[0]
      return pick?.sighting ?? null
    },
  }), [world, collection, lastCatch, encounter, error, variant, refreshWorld, refreshCollection])

  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useGame() {
  const value = useContext(Context)
  if (!value) throw new Error('useGame must be used inside GameProvider')
  return value
}
