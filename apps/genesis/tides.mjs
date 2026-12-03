import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { chooseTargets, validPuzzle, STEPS } from './public/engine.mjs';

export const POOL = '7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm';
const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const DAY = 86_400_000;
export const ARCHIVE_DAYS = 14;

export function lastClosedDay(now = Date.now()) {
  return new Date(Math.floor(now / DAY) * DAY - DAY).toISOString().slice(0, 10);
}

export function knownDay(day, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = Date.parse(day);
  const age = Date.parse(lastClosedDay(now)) - date;
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === day && age >= 0 && age < ARCHIVE_DAYS * DAY;
}

export function fromCandles(day, envelope) {
  const candles = envelope?.data?.attributes?.ohlcv_list;
  const start = Date.parse(day) / 1000;
  if (!Array.isArray(candles) || candles.length !== 24 ||
      envelope.meta?.base?.address !== SOL || envelope.meta?.quote?.address !== USDC) {
    throw new Error('Incomplete SOL/USDC candle window');
  }
  const returns = [...candles].sort((a, b) => a?.[0] - b?.[0]).map((candle, hour) => {
    if (!Array.isArray(candle) || candle.length !== 6 || candle.some(value => !Number.isFinite(value)) ||
        candle[0] !== start + 3600 * hour || candle[1] <= 0 || candle[4] <= 0 || candle[5] < 0) {
      throw new Error('Invalid hourly candle');
    }
    const change = (candle[4] / candle[1] - 1) * 100;
    if (!Number.isFinite(change)) throw new Error('Invalid hourly return');
    return change;
  });
  const drift = Array.from({ length: 3 }, (_, index) => {
    const series = returns.slice(index * STEPS, (index + 1) * STEPS);
    const active = series.map((change, hour) => ({ change, hour }))
      .filter(({ change }) => change !== 0)
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.hour - b.hour)
      .slice(0, 4);
    const steps = Array(STEPS).fill(0);
    for (const { change, hour } of active) steps[hour] = change > 0 ? -1 : 1;
    return steps;
  });
  return {
    id: day, source: 'coingecko',
    pool: POOL, drift,
    targets: chooseTargets(drift, Math.floor(start / 86400)),
    returns: returns.map(value => Number(value.toFixed(5))),
  };
}

async function readBounded(response) {
  if (!response.body) throw new Error('Empty provider response');
  const stream = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let json = '';
  try {
    while (true) {
      const { done, value } = await stream.read();
      if (done) break;
      size += value.byteLength;
      if (size > 48_000) throw new Error('Provider response exceeds size limit');
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode());
  } finally {
    await stream.cancel();
  }
}

export function createTideLoader({ apiKey, cacheDir, fetcher = fetch, clock = Date.now, log = console.warn } = {}) {
  const memory = new Map();
  const pending = new Map();
  const failures = new Map();
  let nextUpstream = 0;
  let backoff = 0;

  async function get(day) {
    const path = join(cacheDir, day + '.json');
    try {
      const saved = JSON.parse(await readFile(path, 'utf8'));
      if (validPuzzle(saved) && saved.id === day && saved.pool === POOL &&
          Array.isArray(saved.returns) && saved.returns.length === 24 && saved.returns.every(Number.isFinite)) {
        memory.set(day, saved);
        return saved;
      }
    } catch (error) {
      if (error.code !== 'ENOENT') log('Tidemark cache read failed');
    }
    const now = clock();
    if (!apiKey || now < backoff || now < nextUpstream || now < (failures.get(day) ?? 0)) return null;
    nextUpstream = now + 1_000; // One upstream call per second across all requested dates.
    try {
      const endpoint = new URL('https://pro-api.coingecko.com/api/v3/onchain/networks/solana/pools/' + POOL + '/ohlcv/hour');
      endpoint.search = new URLSearchParams({
        limit: 24, currency: 'token', include_empty_intervals: true,
        before_timestamp: (Date.parse(day) + DAY) / 1000 - 1,
      });
      const response = await fetcher(endpoint, {
        headers: { 'x-cg-pro-api-key': apiKey, accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(4_000),
      });
      if (!response.ok) {
        if (response.status === 429) {
          const retry = response.headers.get('retry-after') ?? '';
          const wait = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - now;
          backoff = now + Math.max(60_000, Number.isFinite(wait) ? wait : 60_000);
        }
        await response.body?.cancel();
        throw new Error('CoinGecko HTTP ' + response.status);
      }
      const puzzle = fromCandles(day, await readBounded(response));
      memory.set(day, puzzle);
      try {
        await mkdir(cacheDir, { recursive: true });
        const temporary = path + '.' + randomUUID() + '.tmp';
        await writeFile(temporary, JSON.stringify(puzzle), { flag: 'wx', mode: 0o600 });
        await rename(temporary, path);
      } catch {
        log('Tidemark cache write failed');
      }
      return puzzle;
    } catch (error) {
      failures.set(day, clock() + 60_000);
      log(error.message.startsWith('CoinGecko HTTP ') ? error.message : 'CoinGecko tide unavailable');
      return null;
    }
  }

  return function load(day) {
    const now = clock();
    if (!knownDay(day, now)) return Promise.resolve(null);
    for (const key of memory.keys()) if (!knownDay(key, now)) memory.delete(key);
    for (const [key, expiry] of failures) if (expiry <= now) failures.delete(key);
    if (memory.has(day)) return Promise.resolve(memory.get(day));
    if (pending.has(day)) return pending.get(day);
    const request = get(day).finally(() => pending.delete(day));
    pending.set(day, request);
    return request;
  };
}
