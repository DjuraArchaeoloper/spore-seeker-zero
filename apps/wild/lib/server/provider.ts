import { CoinGeckoHttpError, CoinGeckoRateLimit, createCoinGeckoOnchainClient } from "@spore/shared/coingecko";
import { HABITAT_IDS } from "../ecosystem.ts";
import type { Evolution, Habitat, Survey } from "../ecosystem.ts";
import { parseHabitat, parseHistorical, parsePoolObservations } from "../field.ts";
import { log } from "./log.ts";
import { getStore } from "./store.ts";

const endpoints = {
  shoals: "/pools/megafilter?networks=solana&include=base_token&pool_created_hour_max=168&reserve_in_usd_min=500&sort=pool_created_at_desc",
  reef: "/pools/megafilter?networks=solana&include=base_token&pool_created_hour_min=2160&reserve_in_usd_min=10000&h24_volume_usd_min=20000&sort=h24_volume_usd_desc",
  storm: "/networks/solana/trending_pools?include=base_token&duration=24h",
  deep: "/pools/megafilter?networks=solana&include=base_token&reserve_in_usd_min=2500&reserve_in_usd_max=80000&h24_volume_usd_min=100&pool_created_hour_min=168&sort=h24_volume_usd_asc",
} satisfies Record<Habitat, string>;

const ongoing = new Map<string, Promise<void>>();

async function providerJob(
  job: string, minInterval: number,
  task: (get: ReturnType<typeof createCoinGeckoOnchainClient>) => Promise<void>,
) {
  const apiKey = process.env.COINGECKO_API_KEY;
  if (!apiKey) return;
  const pending = ongoing.get(job);
  if (pending) return pending;
  const store = getStore();
  if (!store.reserveProvider(job, Date.now())) return;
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
        store.finishProvider(job, Date.now() + delay, retryAt);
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

export async function getSurvey(habitat: Habitat, defer?: (refresh: () => Promise<void>) => void): Promise<Survey> {
  const store = getStore();
  const current = store.survey(habitat, Date.now());
  if (current.status === "live" && (current.signals.length || Date.now() - Date.parse(current.observedAt ?? "") < 60_000)) return current;
  const refresh = async () => providerJob(`survey:${habitat}`, 20_000, async (get) => {
    const data = await get(endpoints[habitat]);
    const now = Date.now();
    store.saveSurvey(habitat, parseHabitat(data, habitat, new Date(now).toISOString()), now);
  });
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
    getStore().saveObservations(parsePoolObservations(data, expected, new Date(now).toISOString()), now);
  });
}

export async function refreshCollection(id: string) {
  const store = getStore();
  await refreshReadings(store.trackedCollection(id, Date.now()));
  return store.collectionWatch(id, Date.now());
}

export async function surveyWeekly() {
  const store = getStore();
  const route = store.ensureWeekly(Date.now());
  if (route) return route;
  await Promise.all(HABITAT_IDS.map((habitat) => getSurvey(habitat)));
  return store.ensureWeekly(Date.now());
}

export async function refreshEvolution(mint: string): Promise<Evolution> {
  const store = getStore();
  const detail = store.species(mint);
  if (!detail) return store.evolution(mint);
  const tracked = store.tracked(Date.now(), mint);
  const jobs: Array<Promise<void | undefined>> = [];
  if (tracked.length) jobs.push(refreshReadings(tracked));
  if (store.historicalDue(mint, Date.now())) {
    jobs.push(providerJob(`history:${mint}`, 0, async (get) => {
      const before = Math.floor(Date.now() / 3_600_000) * 3600 - 1;
      const data = await get(`/networks/solana/pools/${detail.species.pool}/ohlcv/hour?aggregate=1&limit=48&currency=usd&token=base&before_timestamp=${before}`);
      const now = Date.now();
      store.saveHistorical(mint, parseHistorical(data, new Date(now).toISOString()), now);
    }));
  }
  await Promise.all(jobs);
  return store.evolution(mint);
}
