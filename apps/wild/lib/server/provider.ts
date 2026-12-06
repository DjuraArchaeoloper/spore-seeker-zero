import { CoinGeckoHttpError, CoinGeckoRateLimit, createCoinGeckoOnchainClient } from "@spore/shared/coingecko";
import { HABITAT_IDS } from "../ecosystem.ts";
import type { Evolution, Habitat, Reading, Survey } from "../ecosystem.ts";
import { parseHabitat, parseHistorical, parsePoolObservations } from "../field.ts";
import { log } from "./log.ts";
import { getStore } from "./store.ts";

const endpoints = {
  shoals: "/pools/megafilter?networks=solana&include=base_token&pool_created_hour_max=168&reserve_in_usd_min=500&sort=pool_created_at_desc",
  reef: "/pools/megafilter?networks=solana&include=base_token&pool_created_hour_min=2160&reserve_in_usd_min=10000&h24_volume_usd_min=20000&sort=h24_volume_usd_desc",
  storm: "/networks/solana/trending_pools?include=base_token&duration=24h",
  deep: "/pools/megafilter?networks=solana&include=base_token&reserve_in_usd_min=2500&reserve_in_usd_max=80000&h24_volume_usd_min=100&pool_created_hour_min=168&sort=h24_volume_usd_asc",
} satisfies Record<Habitat, string>;

// In-process de-duplication only. Across instances, reserveProvider() in the database decides who calls CoinGecko.
const ongoing = new Map<string, Promise<void>>();

async function providerJob(
  job: string, minInterval: number,
  task: (get: ReturnType<typeof createCoinGeckoOnchainClient>) => Promise<void>,
) {
  const apiKey = process.env.COINGECKO_API_KEY;
  if (!apiKey) return;
  const pending = ongoing.get(job);
  if (pending) return pending;
  const store = await getStore();
  if (!await store.reserveProvider(job, Date.now())) return;
  const promise = (async () => {
    const started = Date.now();
    let status: number | string = "ok";
    let retryAt: number | null = null;
    let delay = minInterval;
    try {
      await task(createCoinGeckoOnchainClient(apiKey));
    } catch (error) {
      if (error instanceof CoinGeckoRateLimit) retryAt = error.retryAt.getTime();
      delay = Math.max(minInterval, 60_000);
      status = error instanceof CoinGeckoHttpError ? error.status : error instanceof CoinGeckoRateLimit ? 429 : error instanceof Error ? error.name : "unknown";
    } finally {
      try {
        await store.finishProvider(job, Date.now() + delay, retryAt);
      } finally {
        ongoing.delete(job);
        log(status === "ok" ? "info" : "warn", "provider.request", {
          operation: job.startsWith("survey:") ? job : job.split(":")[0],
          status, durationMs: Date.now() - started,
        });
      }
    }
  })();
  ongoing.set(job, promise);
  return promise;
}

function surveyJob(habitat: Habitat) {
  return providerJob(`survey:${habitat}`, 20_000, async (get) => {
    const data = await get(endpoints[habitat]);
    const now = Date.now();
    await (await getStore()).saveSurvey(habitat, parseHabitat(data, habitat, new Date(now).toISOString()), now);
  });
}

export async function getSurvey(habitat: Habitat, defer?: (refresh: () => Promise<void>) => void): Promise<Survey> {
  const store = await getStore();
  const current = await store.survey(habitat, Date.now());
  if (current.status === "live" && (current.signals.length || Date.now() - Date.parse(current.observedAt ?? "") < 60_000)) return current;
  const refresh = async () => surveyJob(habitat);
  if (current.status === "cached" && current.signals.length && defer) {
    defer(refresh);
    return current;
  }
  await refresh();
  return store.survey(habitat, Date.now());
}

async function refreshReadings(tracked: { pool: string; mint: string }[]) {
  if (!tracked.length) return;
  await providerJob("observations", 2 * 60_000, async (get) => {
    const expected = new Map(tracked.map(({ pool, mint }) => [pool, mint]));
    const data = await get(`/networks/solana/pools/multi/${[...expected.keys()].join(",")}`);
    const now = Date.now();
    await (await getStore()).saveObservations(parsePoolObservations(data, expected, new Date(now).toISOString()), now);
  });
}

async function providerJobNow(job: string, tracked: { pool: string; mint: string }[]) {
  await providerJob(job, 0, async (get) => {
    const expected = new Map(tracked.map(({ pool, mint }) => [pool, mint]));
    const data = await get(`/networks/solana/pools/multi/${[...expected.keys()].join(",")}`);
    const now = Date.now();
    await (await getStore()).saveObservations(parsePoolObservations(data, expected, new Date(now).toISOString()), now);
  });
}

export async function refreshCollection(id: string) {
  const store = await getStore();
  await refreshReadings(await store.trackedCollection(id, Date.now()));
  return store.collectionWatch(id, Date.now());
}

export async function surveyWeekly() {
  const store = await getStore();
  const route = await store.ensureWeekly(Date.now());
  if (route) return route;
  await Promise.all(HABITAT_IDS.map((habitat) => getSurvey(habitat)));
  return store.ensureWeekly(Date.now());
}

export async function refreshEvolution(mint: string): Promise<Evolution> {
  const store = await getStore();
  const detail = await store.species(mint);
  if (!detail) return store.evolution(mint);
  const tracked = await store.tracked(Date.now(), mint);
  const jobs: Array<Promise<void | undefined>> = [];
  if (tracked.length) jobs.push(refreshReadings(tracked));
  if (await store.historicalDue(mint, Date.now())) {
    jobs.push(providerJob(`history:${mint}`, 0, async (get) => {
      const before = Math.floor(Date.now() / 3_600_000) * 3600 - 1;
      const data = await get(`/networks/solana/pools/${detail.species.pool}/ohlcv/hour?aggregate=1&limit=48&currency=usd&token=base&before_timestamp=${before}`);
      const now = Date.now();
      await store.saveHistorical(mint, parseHistorical(data, new Date(now).toISOString()), now);
    }));
  }
  await Promise.all(jobs);
  return store.evolution(mint);
}

export type ScanResolution =
  | { status: "found"; mint: string; habitat: Habitat; name: string; symbol: string }
  | { status: "unsupported"; mint: string; message: string }
  | { status: "busy" };

const SCAN_CACHE_AGE = 30 * 60_000;
const SCAN_HABITAT_ORDER: Habitat[] = ["storm", "shoals", "deep", "reef"];

/**
 * Resolves a scanned mint into a species using CoinGecko on-chain pool data and the existing habitat eligibility
 * rules (parseHabitat). Registers the species with its pinned pool if new. Never creates a collection entry.
 * One provider call per mint per 30 minutes, inside the shared database-counted budget.
 */
export async function resolveScannedMint(mint: string): Promise<ScanResolution> {
  const store = await getStore();
  const cached = await store.cachedScan(mint, Date.now(), SCAN_CACHE_AGE);
  if (cached) return cached.result as ScanResolution;
  let payload: unknown;
  let notFound = false;
  await providerJob(`scan:${mint}`, 0, async (get) => {
    try {
      payload = await get(`/networks/solana/tokens/${mint}/pools?include=base_token,quote_token&page=1&sort=h24_volume_usd_liquidity_desc`);
    } catch (error) {
      if (error instanceof CoinGeckoHttpError && error.status === 404) { notFound = true; return; }
      throw error;
    }
  });
  if (notFound) {
    const result: ScanResolution = { status: "unsupported", mint, message: "We couldn't find this token trading on Solana yet." };
    await store.cacheScan(mint, result, Date.now());
    return result;
  }
  if (payload === undefined) return { status: "busy" };
  const now = Date.now();
  const observedAt = new Date(now).toISOString();
  const pinned = (await store.species(mint))?.species.pool;
  // Every (habitat, pool) pair the existing eligibility rules allow for this token.
  const eligible: { habitat: Habitat; reading: Reading }[] = [];
  for (const habitat of SCAN_HABITAT_ORDER) {
    let readings: Reading[];
    try { readings = parseHabitat(payload, habitat, observedAt, mint).filter(({ species }) => species.mint === mint); } catch { readings = []; }
    for (const reading of readings) eligible.push({ habitat, reading });
  }
  // Judge the token by its main pool: the pinned one, else the eligible pool with the most 24 h volume. (Not reserve:
  // fresh spam pools routinely report billions in "liquidity"; traded volume is much harder to fake.)
  const volume = (reading: Reading) => reading.observation.volume24hUsd ?? 0;
  const main = eligible.find(({ reading }) => reading.species.pool === pinned)?.reading.species.pool
    ?? eligible.reduce<Reading | null>((best, { reading }) => !best || volume(reading) > volume(best) ? reading : best, null)?.species.pool;
  for (const habitat of SCAN_HABITAT_ORDER) {
    const reading = eligible.find((entry) => entry.habitat === habitat && entry.reading.species.pool === main)?.reading;
    if (!reading) continue;
    await store.registerScanned(reading.species, reading.observation, now);
    const registered = (await store.species(mint))!.species;
    const result: ScanResolution = { status: "found", mint, habitat, name: registered.name, symbol: registered.symbol };
    await store.cacheScan(mint, result, now);
    return result;
  }
  const result: ScanResolution = { status: "unsupported", mint, message: "We couldn't find active trading for this token yet." };
  await store.cacheScan(mint, result, now);
  return result;
}

/**
 * Scheduled warm-up so a first-time player never meets an empty world: survey every habitat whose survey is not live,
 * refresh the stalest pinned pools in one batch, then pin today's expedition and this week's route.
 * Every call goes through the same database-counted provider budget as on-demand refreshes.
 */
export async function prewarm() {
  const store = await getStore();
  const started = Date.now();
  const before = await Promise.all(HABITAT_IDS.map((habitat) => store.survey(habitat, started)));
  await Promise.all(before.map((survey) => survey.status === "live" ? undefined : surveyJob(survey.habitat)));
  // Refresh every collected species (then the rest) in batches of 20 pools, so nothing a player holds goes past 24 h.
  for (let batch = 0; batch < 12; batch++) {
    const stale = await store.stalePinned(Date.now());
    if (!stale.length) break;
    ongoing.delete("observations");
    await providerJobNow("observations:" + batch, stale);
  }
  const purged = await store.purgeExpired(Date.now());
  const now = Date.now();
  const surveys = await Promise.all(HABITAT_IDS.map((habitat) => store.survey(habitat, now)));
  for (const survey of surveys) await store.ensureDaily(survey, now);
  await store.ensureWeekly(now);
  return {
    durationMs: Date.now() - started, purgedObservations: purged,
    habitats: surveys.map(({ habitat, status, observedAt, signals }) => ({ habitat, status, observedAt, sightings: signals.length })),
  };
}
