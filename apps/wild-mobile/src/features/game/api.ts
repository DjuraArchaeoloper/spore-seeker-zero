import * as SecureStore from 'expo-secure-store'
import { createMMKV } from 'react-native-mmkv'

/**
 * Client for the WILD native API (apps/wild/docs/MOBILE_API.md). The bearer token lives only in expo-secure-store
 * (Android Keystore). The CoinGecko and Helius keys never reach the app: all market data comes through the WILD server.
 */
export const API_URL = (process.env.EXPO_PUBLIC_WILD_API_URL ?? '').replace(/\/$/, '')
const TOKEN_KEY = 'spor-wild.mobile-token.v1'
const TIMEOUT_MS = 15_000

export type Rarity = 'Elusive' | 'Uncommon' | 'Common' | 'Unclassified'
export type HabitatId = 'shoals' | 'reef' | 'storm' | 'deep'
export type Attribution = { text: string; url: string }
export type Observation = {
  observedAt: string
  swaps24h?: number | null
  transactions24h?: number | null
  liquidityUsd?: number | null
  reserveUsd?: number | null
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
export type HabitatInfo = { id: HabitatId; name: string; short: string; color: string; plain: string; summary: string }
export type Sighting = {
  mint: string
  habitat: HabitatId
  rarity: Rarity
  species: SpeciesView | null
  collected: boolean
  daily: boolean
  weekly: boolean
  catchable: boolean
  /** The habitat survey's current reading for this pool; null once it is older than 24 h (never shown stale). */
  signal?: { ageDays: number | null; priceMovement24hPct: number | null; swaps24h: number | null } | null
}
export type Habitat = HabitatInfo & {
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
  rarityWords: string
  source: 'habitat' | 'scan'
  newCollection: boolean
  newDiscovery: boolean
  worldFirst: boolean
  firstDiscovery: { handle: string | null; habitat: HabitatId; discoveredAt: string }
  habitat: HabitatId
  progress: Progress
  attribution: Attribution
}
export type CollectionItem = SpeciesView & { collectedAt: string; first: boolean; habitat: HabitatId; favorite: boolean }
export type Collection = { page: number; more: boolean; catalogue: number; collected: number; items: CollectionItem[]; attribution: Attribution }
export type Historical = { from: string; through: string; volumeUsd: number; movementPct: number; bars: number }
export type SpeciesDetail = {
  species: SpeciesView
  rarityWords: string
  habitat: HabitatInfo | null
  firstDiscovery: { handle: string | null; habitat: HabitatId; discoveredAt: string } | null
  evolution: { current: Observation | null; earlier: Observation | null; historical: Historical | null }
  collected: boolean
  sinceCaught: { caughtAt: string; atCatch: Observation | null; current: Observation | null; change: unknown } | null
  attribution: Attribution
}
export type ScanResult =
  | ({ status: 'found'; source: 'address' | 'solana-pay' | 'friend'; habitatInfo: HabitatInfo } & Grant)
  | { status: 'unsupported'; mint: string; message: string }
  | { status: 'coming-soon'; message: string }
  | { status: 'refused'; reason: string; message: string }
export type SignInPayload = {
  domain: string; statement: string; uri: string; version: '1'; chainId: 'solana:devnet' | 'solana:mainnet'
  nonce: string; issuedAt: string; expirationTime: string; address?: string
}
export type Challenge = { purpose: 'link' | 'unlink'; payload: SignInPayload; message: string | null }
export type SignatureBody = { nonce: string; method: 'signIn' | 'signMessage'; address: string; signedMessage: string; signature: string }
export type LinkOutcome =
  | { outcome: 'linked'; wallet: string }
  | { outcome: 'restored'; wallet: string; collected: number; token: string; expiresAt: string }
  | { outcome: 'conflict'; wallet: string; collected: number; ticket: string }
  | { outcome: 'unlinked'; wallet: string }
export type Companion = { organismNumber: number; generation: number; genome: string; coreAsset: string; bornAt: string | null }
export type Me = {
  explorer: { handle: string | null; collected: number; firsts: number }
  wallet: { address: string; linkedAt: string } | null
  seeker: { verified: boolean; sgtMint: string | null } | null
  companion: Companion | null
  perksStatus: 'ok' | 'unavailable' | null
}
export type BoardRow = { handle: string; finds: number; firsts: number; habitats: number; routes: number; score: number; place: number; you: boolean }
export type Target = { mint: string; name?: string; symbol?: string; caught: boolean }
export type Compete = {
  progress: Progress
  daily: { habitat: HabitatInfo; goal: number; seen: string[]; targets: Target[] }
  weekly: { week: string; endsAt: string; goal: number; completed: number; targets: (Target & { habitat: HabitatInfo })[] }
  boards: { global: BoardRow[]; weekly: BoardRow[] }
  achievements: { name: string; detail: string; earned: boolean }[]
  catalogue: { habitat: HabitatInfo; caught: number }[]
  saved: boolean
  attribution: Attribution
}

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
  }
}

/** True when the request never reached WILD (no network, DNS, timeout), as opposed to WILD answering with an error. */
export const isOffline = (error: unknown) => error instanceof ApiError && (error.code === 'offline' || error.code === 'timeout')

let token: string | null | undefined
const sessionListeners = new Set<(reason: 'expired') => void>()

/** Called when a stored token stopped working and a fresh guest explorer replaced it. */
export function onSessionReplaced(listener: (reason: 'expired') => void) {
  sessionListeners.add(listener)
  return () => { sessionListeners.delete(listener) }
}

async function storedToken() {
  if (token === undefined) token = await SecureStore.getItemAsync(TOKEN_KEY)
  return token
}

/** After a wallet restore or switch, this device plays as the wallet's explorer. */
export async function adoptToken(next: string) {
  token = next
  await SecureStore.setItemAsync(TOKEN_KEY, next)
}

/**
 * A request that fails before any response (not a timeout) is retried once after a short pause: coming back from
 * the wallet app, Android often hands fetch a pooled connection the network already dropped, and a POST on it fails
 * at once instead of being retried by the HTTP client.
 */
async function call(url: string, init: RequestInit) {
  try {
    return await attempt(url, init)
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'offline') throw error
    await new Promise((resolve) => setTimeout(resolve, 400))
    return attempt(url, init)
  }
}

async function attempt(url: string, init: RequestInit) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    console.warn('[wild-api] request failed before a response', url.replace(API_URL, ''), error instanceof Error ? error.message : String(error))
    throw new ApiError(0, aborted ? 'timeout' : 'offline',
      aborted ? 'The wild is slow to answer. Check your connection and try again.' : "You're offline. Check your connection and try again.")
  } finally {
    clearTimeout(timer)
  }
}

/** A random id for this install, sent only when starting a guest so the server can cap explorers per install. */
function installId() {
  const store = createMMKV({ id: 'spor-wild.install' })
  let id = store.getString('id')
  if (!id) {
    const bytes = new Uint8Array(18)
    crypto.getRandomValues(bytes)
    id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    store.set('id', id)
  }
  return id
}

async function startGuest() {
  const response = await call(`${API_URL}/api/mobile/v1/session/guest`, { method: 'POST', headers: { 'x-wild-install': installId() } })
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, body?.error?.code ?? 'unavailable', body?.error?.message ?? 'WILD is unavailable.')
  await adoptToken(body.token as string)
  return body.token as string
}

let starting: Promise<string> | null = null

/**
 * A guest explorer is created on first use; no wallet or account is needed to play. Requests that start together
 * (world, collection and me at launch) share one in-flight start, so a new install makes exactly one explorer.
 */
export async function ensureSession() {
  const stored = await storedToken()
  if (stored) return stored
  starting ??= startGuest().finally(() => { starting = null })
  return starting
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}, retried = false): Promise<T> {
  if (!API_URL) throw new ApiError(0, 'not_configured', 'EXPO_PUBLIC_WILD_API_URL is not set.')
  const bearer = await ensureSession()
  const response = await call(`${API_URL}/api/mobile/v1/${path}`, {
    method: init.method ?? 'GET',
    headers: {
      authorization: `Bearer ${bearer}`,
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const body = await response.json().catch(() => null)
  // Only an unusable token means the session ended. Other 401s (a wallet signature that doesn't verify) are answers.
  if (response.status === 401 && !retried && (!body?.error?.code || body.error.code === 'unauthorized')) {
    // The stored token expired or was revoked: start a fresh guest explorer once, and say so (a saved collection
    // comes back by signing in with its wallet).
    // Only the first of several parallel 401s replaces the token; the others reuse the replacement.
    if (token === bearer) {
      token = null
      await SecureStore.deleteItemAsync(TOKEN_KEY)
      await ensureSession()
      sessionListeners.forEach((listener) => listener('expired'))
    } else await ensureSession()
    return request<T>(path, init, true)
  }
  if (!response.ok) {
    if (path === 'scan/resolve' && response.status === 422 && body?.status === 'refused') return body as T
    throw new ApiError(response.status, body?.error?.code ?? 'unavailable', body?.error?.message ?? 'WILD is unavailable.')
  }
  return body as T
}

export type Seal = { status: 'submitted' | 'sealed'; cluster: 'devnet'; signature: string; memo: string; explorerUrl: string; sealedAt: string | null }
export type SealPrepared = { status: 'prepared' | 'submitted' | 'sealed'; seal?: Seal; wallet?: string; memo?: string; transaction?: string; expiresAt?: string }

export const api = {
  world: () => request<World>('world'),
  grant: (habitat: HabitatId, mint: string) => request<Grant>('encounter/grant', { method: 'POST', body: { habitat, mint } }),
  capture: (grant: string) => request<Catch>('encounter/capture', { method: 'POST', body: { grant } }),
  collection: (page = 1) => request<Collection>(`collection?page=${page}`),
  species: (mint: string) => request<SpeciesDetail>(`species/${mint}`),
  favorite: (mint: string, favorite: boolean) => request<{ mint: string; favorite: boolean }>('collection/favorite', { method: 'POST', body: { mint, favorite } }),
  scan: (payload: string) => request<ScanResult>('scan/resolve', { method: 'POST', body: { payload } }),
  challenge: (purpose: 'link' | 'unlink', address?: string) => request<Challenge>('auth/challenge', { method: 'POST', body: { purpose, address } }),
  verify: (body: SignatureBody) => request<LinkOutcome>('auth/verify', { method: 'POST', body }),
  switchTo: (ticket: string) => request<{ wallet: string; token: string; expiresAt: string }>('auth/switch', { method: 'POST', body: { ticket } }),
  me: () => request<Me>('me'),
  compete: () => request<Compete>('compete'),
  shareCreature: (mint: string) => request<{ payload: string; expiresAt: string }>('share/creature', { method: 'POST', body: { mint } }),
  seal: (mint: string) => request<{ seal: Seal | null; sealable: boolean }>(`seal?mint=${mint}`),
  sealPrepare: (mint: string) => request<SealPrepared>('seal/prepare', { method: 'POST', body: { mint } }),
  sealSubmit: (mint: string, transaction: string) => request<{ status: Seal['status']; seal: Seal }>('seal/submit', { method: 'POST', body: { mint, transaction } }),
}
