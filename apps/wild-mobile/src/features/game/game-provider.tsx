import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppState } from 'react-native'
import { createMMKV } from 'react-native-mmkv'
import { api, isOffline, onSessionReplaced, type Catch, type Collection, type Grant, type Me, type Sighting, type World } from './api'

const storage = createMMKV({ id: 'spor-wild.game' })

/** Small device-local flags. Nothing here is authoritative: the server holds the collection. */
export const flags = {
  get: (key: Flag) => storage.getBoolean(key) ?? false,
  set: (key: Flag, value: boolean) => storage.set(key, value),
}
export type Flag = 'returning' | 'collectHint' | 'savePrompted' | 'sessionExpired' | 'holdLearned'

export type Encounter = { sighting: Sighting; grant?: Grant }

type GameState = {
  world: World | null
  /** True when the world shown is the last one saved on this phone (WILD could not be reached). */
  worldCached: boolean
  collection: Collection | null
  me: Me | null
  lastCatch: Catch | null
  encounter: Encounter | null
  error: string | null
  offline: boolean
  refreshWorld: () => Promise<void>
  refreshCollection: () => Promise<void>
  refreshMe: () => Promise<void>
  begin: (sighting: Sighting, grant?: Grant) => void
  caught: (result: Catch) => void
  /** A creature that could not be offered (it swam off): skip it for the rest of this session. */
  slipped: (mint: string) => void
  /** The next creature to offer: catchable, with art, not already held. Prefers today's expedition. */
  nextSighting: (except?: string) => Sighting | null
  setFavorite: (mint: string, favorite: boolean) => void
}

const Context = createContext<GameState | null>(null)

function cachedWorld(): World | null {
  const raw = storage.getString('world')
  if (!raw) return null
  try {
    return JSON.parse(raw) as World
  } catch {
    return null
  }
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [world, setWorld] = useState<World | null>(cachedWorld)
  const [worldCached, setWorldCached] = useState(world !== null)
  const [collection, setCollection] = useState<Collection | null>(null)
  const [me, setMe] = useState<Me | null>(null)
  const [lastCatch, setLastCatch] = useState<Catch | null>(null)
  const [encounter, setEncounter] = useState<Encounter | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const gone = useRef(new Set<string>())
  const held = useRef(new Set<string>())

  const fail = useCallback((cause: unknown) => {
    setOffline(isOffline(cause))
    setError(cause instanceof Error ? cause.message : 'WILD is unavailable.')
  }, [])

  const refreshWorld = useCallback(async () => {
    try {
      const next = await api.world()
      setWorld(next)
      setWorldCached(false)
      storage.set('world', JSON.stringify(next))
      setError(null)
      setOffline(false)
    } catch (cause) {
      fail(cause)
    }
  }, [fail])

  const refreshCollection = useCallback(async () => {
    try {
      const next = await api.collection()
      next.items.forEach((item) => held.current.add(item.mint))
      setCollection(next)
      if (next.collected > 0) flags.set('returning', true)
    } catch (cause) {
      fail(cause)
    }
  }, [fail])

  const refreshMe = useCallback(async () => {
    try {
      setMe(await api.me())
    } catch (cause) {
      fail(cause)
    }
  }, [fail])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on launch
    void refreshWorld()
    void refreshCollection()
    void refreshMe()
    const off = onSessionReplaced(() => {
      // A stale token was replaced by a fresh guest: the old album comes back only by signing in with its wallet.
      held.current.clear()
      flags.set('sessionExpired', flags.get('returning'))
      void refreshCollection()
      void refreshMe()
    })
    // Coming back to the app after a while: refresh what is out there.
    let left = Date.now()
    const watch = AppState.addEventListener('change', (state) => {
      if (state !== 'active') left = Date.now()
      else if (Date.now() - left > 60_000) void refreshWorld()
    })
    return () => {
      off()
      watch.remove()
    }
  }, [refreshWorld, refreshCollection, refreshMe])

  const value = useMemo<GameState>(() => ({
    world, worldCached, collection, me, lastCatch, encounter, error, offline,
    refreshWorld, refreshCollection, refreshMe,
    begin: (sighting, grant) => setEncounter({ sighting, grant }),
    caught: (result) => {
      held.current.add(result.species.mint)
      flags.set('returning', true)
      if (result.progress.total === 1) flags.set('collectHint', true)
      setLastCatch(result)
      void refreshCollection()
      void refreshWorld()
    },
    slipped: (mint) => { gone.current.add(mint) },
    nextSighting: (except) => {
      const all = world?.habitats.flatMap((habitat) => habitat.sightings.map((sighting) => ({ sighting, habitat }))) ?? []
      // The world list refreshes asynchronously after a catch, so also skip what this explorer is known to hold.
      const open = all.filter(({ sighting }) => sighting.catchable && sighting.species && !sighting.collected
        && !held.current.has(sighting.mint) && !gone.current.has(sighting.mint) && sighting.mint !== except)
      const pick = open.find(({ sighting }) => sighting.daily) ?? open.find(({ habitat }) => habitat.daily) ?? open[0]
      return pick?.sighting ?? null
    },
    setFavorite: (mint, favorite) => {
      setCollection((current) => current && { ...current, items: current.items.map((item) => item.mint === mint ? { ...item, favorite } : item) })
      api.favorite(mint, favorite).catch(() => {
        setCollection((current) => current && { ...current, items: current.items.map((item) => item.mint === mint ? { ...item, favorite: !favorite } : item) })
      })
    },
  }), [world, worldCached, collection, me, lastCatch, encounter, error, offline, refreshWorld, refreshCollection, refreshMe])

  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useGame() {
  const value = useContext(Context)
  if (!value) throw new Error('useGame must be used inside GameProvider')
  return value
}
