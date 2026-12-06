import * as SecureStore from 'expo-secure-store'

/**
 * Client for the WILD native API (apps/wild/docs/MOBILE_API.md). The bearer token lives only in expo-secure-store
 * (Android Keystore). The CoinGecko key never reaches the app: all market data comes through the WILD server.
 */
export const API_URL = (process.env.EXPO_PUBLIC_WILD_API_URL ?? '').replace(/\/$/, '')
const TOKEN_KEY = 'spor-wild.mobile-token.v1'

export type Rarity = 'Elusive' | 'Uncommon' | 'Common' | 'Unclassified'
export type HabitatId = 'shoals' | 'reef' | 'storm' | 'deep'
export type Attribution = { text: string; url: string }
export type Observation = {
  observedAt: string
  swaps24h: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  priceMovement24hPct: number | null
  poolAgeDays: number
}
export type SpeciesView = {
  mint: string
  genome: string
  name: string
  symbol: string
  pool: string
  rarity: Rarity
  observation: Observation | null
  fact: { text: string; observedAt: string; source: string } | null
}
export type Sighting = {
  mint: string
  habitat: HabitatId
  rarity: Rarity
  species: SpeciesView | null
  collected: boolean
  daily: boolean
  weekly: boolean
  catchable: boolean
}
export type Habitat = {
  id: HabitatId
  name: string
  short: string
  color: string
  summary: string
  status: 'live' | 'cached' | 'stale' | 'unavailable'
  observedAt: string | null
  lastSeenAt: string | null
  daily: boolean
  sightings: Sighting[]
}
export type Progress = {
  total: number
  firsts: number
  expeditions: number
  habitats: Record<HabitatId, number>
  daily: { day: string; habitat: HabitatId; goal: number; seen: string[] }
  weekly: { week: string; seen: string[]; goal: number; completed: number }
}
export type World = { servedAt: string; habitats: Habitat[]; progress: Progress; attribution: Attribution; notice: string }
export type Grant = { grant: string; habitat: HabitatId; mint: string; expiresAt: string; minHoldMs: number; species: SpeciesView | null }
export type Catch = {
  species: SpeciesView
  newCollection: boolean
  newDiscovery: boolean
  worldFirst: boolean
  firstDiscovery: { handle: string | null; habitat: HabitatId; discoveredAt: string }
  habitat: HabitatId
  progress: Progress
  attribution: Attribution
}
export type CollectionItem = SpeciesView & { collectedAt: string; first: boolean }
export type Collection = { page: number; more: boolean; catalogue: number; collected: number; items: CollectionItem[]; attribution: Attribution }

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
  }
}

let token: string | null | undefined

async function storedToken() {
  if (token === undefined) token = await SecureStore.getItemAsync(TOKEN_KEY)
  return token
}

async function startGuest() {
  const response = await fetch(`${API_URL}/api/mobile/v1/session/guest`, { method: 'POST' })
  const body = await response.json()
  if (!response.ok) throw new ApiError(response.status, body?.error?.code ?? 'unavailable', body?.error?.message ?? 'WILD is unavailable.')
  token = body.token as string
  await SecureStore.setItemAsync(TOKEN_KEY, token)
  return token
}

/** A guest explorer is created on first use; no wallet or account is needed to play. */
export async function ensureSession() {
  return (await storedToken()) ?? startGuest()
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}, retried = false): Promise<T> {
  if (!API_URL) throw new ApiError(0, 'not_configured', 'EXPO_PUBLIC_WILD_API_URL is not set.')
  const bearer = await ensureSession()
  const response = await fetch(`${API_URL}/api/mobile/v1/${path}`, {
    method: init.method ?? 'GET',
    headers: {
      authorization: `Bearer ${bearer}`,
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const body = await response.json().catch(() => null)
  if (response.status === 401 && !retried) {
    // The stored token expired or was revoked: start a fresh guest explorer once.
    token = null
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    await startGuest()
    return request<T>(path, init, true)
  }
  if (!response.ok) throw new ApiError(response.status, body?.error?.code ?? 'unavailable', body?.error?.message ?? 'WILD is unavailable.')
  return body as T
}

export const api = {
  world: () => request<World>('world'),
  grant: (habitat: HabitatId, mint: string) => request<Grant>('encounter/grant', { method: 'POST', body: { habitat, mint } }),
  capture: (grant: string) => request<Catch>('encounter/capture', { method: 'POST', body: { grant } }),
  collection: (page = 1) => request<Collection>(`collection?page=${page}`),
}
