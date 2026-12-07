/**
 * Living expression: how a creature's pool readings show in its motion and glow. A port of the WILD web logic
 * (apps/wild/app/dive/current.ts habitatPosition, apps/wild/app/Evolution.tsx previous/expression, and
 * apps/wild/lib/living.ts significantChange), copied rather than imported across apps.
 *
 * Identity never changes: shape, parts and colours come from the mint alone. Readings only modulate tempo, sway,
 * glow and hue, and missing readings give exactly the neutral values (tempo 1, sway 1, energy 0, chroma 0).
 */

export type Reading = {
  observedAt: string
  transactions24h?: number | null
  swaps24h?: number | null
  volume24hUsd?: number | null
  priceMovement24hPct?: number | null
  poolAgeDays?: number | null
}
export type Historical = { through: string; volumeUsd: number; movementPct: number; bars: number }

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value))

// ---- Field motion (web: dive/current.ts) -----------------------------------------------------------------------------

/** Web neutral points: activity 0.47 and movement 0.35 when a reading is missing. Native tempo/sway are relative to them. */
const NEUTRAL_TEMPO = 0.69 + 0.47 * 0.48
const NEUTRAL_SWAY = 0.023 + 0.35 * 0.018

export type FieldMotion = { tempo: number; sway: number }
export const NEUTRAL_MOTION: FieldMotion = { tempo: 1, sway: 1 }

/** Tempo from the pool's 24 h swaps, sway from its 24 h price move. Missing data = neutral motion. */
export function fieldMotion(swaps: number | null | undefined, movement: number | null | undefined): FieldMotion {
  const activity = swaps == null || !Number.isFinite(swaps) ? 0.47 : clamp(Math.log1p(Math.max(0, swaps)) / 11)
  const move = movement == null || !Number.isFinite(movement) ? 0.35 : clamp(Math.log1p(Math.abs(movement)) / 5)
  return { tempo: (0.69 + activity * 0.48) / NEUTRAL_TEMPO, sway: (0.023 + move * 0.018) / NEUTRAL_SWAY }
}

/** Field motion for a sighting: its survey signal, else its species' latest fresh observation, else neutral. */
export function sightingMotion(sighting: {
  signal?: { swaps24h: number | null; priceMovement24hPct: number | null } | null
  species?: { observation?: { swaps24h?: number | null; priceMovement24hPct?: number | null } | null } | null
} | undefined): FieldMotion {
  const signal = sighting?.signal
  const observation = sighting?.species?.observation
  return fieldMotion(signal?.swaps24h ?? observation?.swaps24h, signal?.priceMovement24hPct ?? observation?.priceMovement24hPct)
}

// ---- Current vs archived (web: Evolution.tsx, living.ts) -------------------------------------------------------------

const FRESH_FOR = 30 * 60_000
const WEEK = 7 * 86_400_000
const swapsOf = (r: Reading | null | undefined) => r?.transactions24h ?? r?.swaps24h ?? null

/** The earlier reading to compare with: the archived survey, else one built from the hourly bars of the day before. */
export function previous(current: Reading | null, earlier: Reading | null, historical: Historical | null): (Reading & { source: 'survey' | 'bars' }) | null {
  if (earlier) return { ...earlier, source: 'survey' }
  if (!historical || !current) return null
  return {
    observedAt: historical.through, volume24hUsd: historical.volumeUsd, priceMovement24hPct: historical.movementPct,
    transactions24h: null, source: 'bars',
    poolAgeDays: current.poolAgeDays == null ? null
      : Math.max(0, current.poolAgeDays - (Date.parse(current.observedAt) - Date.parse(historical.through)) / 86_400_000),
  }
}

export type LivingLook = { energy: number; chroma: number; tempo: number }
export const NEUTRAL_LOOK: LivingLook = { energy: 0, chroma: 0, tempo: 1 }

/** Energy from the change in pool volume (current vs earlier), chroma from the current 24 h price move. */
export function livingLook(current: Reading | null, baseline: Reading | null): LivingLook {
  const volume = current?.volume24hUsd
  const past = baseline?.volume24hUsd
  const energy = volume == null || past == null ? 0 : Math.tanh((Math.log1p(volume) - Math.log1p(past)) * 0.9)
  const movement = current?.priceMovement24hPct
  const chroma = movement == null ? 0 : Math.tanh(movement / 42)
  return { energy, chroma, tempo: fieldMotion(swapsOf(current), movement).tempo }
}

/** The web's form names, used when no change is large enough to name. */
export function formName(current: Reading | null, look: LivingLook) {
  if (!current) return 'Resting form'
  if (look.energy > 0.12) return 'Light in bloom'
  if (look.energy < -0.12) return 'Settling into shadow'
  if (Math.abs(look.chroma) > 0.2) return 'Color in motion'
  return 'Holding its form'
}

const count = (value: number) => Math.round(value).toLocaleString('en')
const signed = new Intl.NumberFormat('en', { maximumFractionDigits: 1, signDisplay: 'exceptZero' })

/** A change large enough to name (web: living.ts significantChange). Null when nothing qualifies. */
export function significantChange(current: Reading | null, earlier: Reading | null) {
  if (!current || !earlier) return null
  const time = Date.parse(current.observedAt) - Date.parse(earlier.observedAt)
  if (!Number.isFinite(time) || time < FRESH_FOR || time > WEEK) return null
  const swings = [
    { a: swapsOf(earlier), b: swapsOf(current), min: 25, up: 'More restless', down: 'A quieter rhythm', format: (v: number) => `${count(v)} swaps` },
    { a: earlier.volume24hUsd ?? null, b: current.volume24hUsd ?? null, min: 1000, up: 'Brighter glow', down: 'Softening glow', format: (v: number) => `$${count(v)} pool volume` },
  ]
  for (const { a, b, min, up, down, format } of swings) {
    if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0) continue
    if (Math.abs(a - b) < min || Math.max(a, b) < Math.min(a, b) * 2) continue
    return { label: b > a ? up : down, detail: `${format(a)} → ${format(b)} in the 24-hour readings` }
  }
  const before = earlier.priceMovement24hPct
  const after = current.priceMovement24hPct
  return before != null && after != null && Number.isFinite(before) && Number.isFinite(after) && Math.abs(after - before) >= 15
    ? { label: 'Color shift', detail: `${signed.format(before)}% → ${signed.format(after)}% in 24-hour pool movement` } : null
}

// ---- Colour (web: CSS hue-rotate / saturate / brightness on the portrait) ----------------------------------------------

/**
 * A Skia 4x5 colour matrix equivalent to the web's CSS filter on the creature: hue-rotate(chroma * 74deg),
 * saturate(1 + |chroma| * 0.36), brightness(1 + energy * 0.13). The web dims its stage to 0.88 at rest; natively the
 * neutral look is the creature exactly as drawn, so brightness is centred on 1.
 */
export function lookMatrix(look: LivingLook): number[] {
  const deg = look.chroma * 74
  const s = 1 + Math.abs(look.chroma) * 0.36
  const b = 1 + look.energy * 0.13
  const rad = (deg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  // CSS hue-rotate
  const h = [
    0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928,
    0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.140, 0.072 - cos * 0.072 - sin * 0.283,
    0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072,
  ]
  // CSS saturate
  const sat = [
    0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s,
  ]
  const m = new Array(9).fill(0)
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    for (let k = 0; k < 3; k++) m[r * 3 + c] += sat[r * 3 + k] * h[k * 3 + c]
  }
  return [
    m[0] * b, m[1] * b, m[2] * b, 0, 0,
    m[3] * b, m[4] * b, m[5] * b, 0, 0,
    m[6] * b, m[7] * b, m[8] * b, 0, 0,
    0, 0, 0, 1, 0,
  ]
}
