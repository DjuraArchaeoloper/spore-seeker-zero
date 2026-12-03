import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { LIMIT, PRACTICE, arrivals, chooseTargets, routesFor, trace, validVanes } from '../public/engine.mjs';
import { createTideLoader, fromCandles, knownDay, lastClosedDay, POOL } from '../tides.mjs';
import { createApp } from '../server.mjs';

const day = '2026-12-02';
const clock = () => Date.parse('2026-12-03T10:30:00Z');
const envelope = () => ({
  data: { attributes: { ohlcv_list: Array.from({ length: 24 }, (_, hour) => {
    const direction = hour % 2 ? -1 : 1;
    return [Date.parse(day) / 1000 + hour * 3600, 100, 120, 80, 100 + direction * (1 + hour % 8), 1000];
  }).reverse() } },
  meta: {
    base: { address: 'So11111111111111111111111111111111111111112' },
    quote: { address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
  },
});

test('practice has a solvable, consequential two-vane route', () => {
  assert.deepEqual(arrivals(PRACTICE, {}), [false, true, false]);
  assert.equal(routesFor(PRACTICE.drift).get('234').count, 2);
  const vanes = { 1: 1, 5: -1 };
  assert.deepEqual(arrivals(PRACTICE, vanes), [true, true, true]);
  assert.deepEqual(trace(PRACTICE, { 1: 1 })[0].slice(0, 3), [1, 2, 3]);
  assert.equal(validVanes(vanes), true);
  assert.equal(validVanes({ 56: 1 }), false);
  assert.equal(validVanes({ 1: 1, 2: 1, 3: 1, 4: 1 }), false);
});

test('one vane affects two signals entering the same cell and rows cannot overflow', () => {
  const puzzle = {
    drift: [[1, 1, 0, 0, 0, 0, 0, 0], [-1, 1, 0, 0, 0, 0, 0, 0], [1, 1, 0, 0, 0, 0, 0, 0]],
  };
  assert.deepEqual(trace(puzzle, { 9: 1 }).map(route => route.slice(0, 3)),
    [[1, 2, 4], [3, 2, 4], [5, 6, 6]]);
});

test('daily target selection is deterministic and guaranteed reachable within budget', () => {
  for (const drift of [PRACTICE.drift, fromCandles(day, envelope()).drift, Array.from({ length: 3 }, () => Array(8).fill(0))]) {
    const targets = chooseTargets(drift, 321);
    assert.deepEqual(targets, chooseTargets(drift, 321));
    const solution = routesFor(drift).get(targets.join(''));
    assert.ok(solution.count >= 2 && solution.count <= LIMIT);
    assert.ok(arrivals({ drift, targets }, solution.vanes).every(Boolean));
  }
});

test('only completed UTC dates in the archive can be queried', () => {
  assert.equal(lastClosedDay(clock()), day);
  assert.equal(knownDay('2026-11-19', clock()), true);
  for (const value of ['2026-11-18', '2026-12-03', '2026-11-31', '../file']) {
    assert.equal(knownDay(value, clock()), false);
  }
});

test('provider normalization uses the four largest signed moves in each group', () => {
  const puzzle = fromCandles(day, envelope());
  assert.deepEqual(puzzle.drift, Array.from({ length: 3 }, () => [0, 0, 0, 0, -1, 1, -1, 1]));
  assert.equal(puzzle.pool, POOL);
  assert.equal(puzzle.source, 'coingecko');
  assert.ok(puzzle.returns.length === 24);
  const wrongPool = envelope();
  wrongPool.meta.base.address = 'other';
  assert.throws(() => fromCandles(day, wrongPool));
  const missingHour = envelope();
  missingHour.data.attributes.ohlcv_list[0][0] += 3600;
  assert.throws(() => fromCandles(day, missingHour));
});

async function cache(t) {
  const directory = await mkdtemp(join(tmpdir(), 'tidemark-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('loader collapses concurrent reads and reloads the dated observation from disk', async t => {
  let calls = 0;
  const cacheDir = await cache(t);
  const load = createTideLoader({
    apiKey: 'example', cacheDir, clock,
    fetcher: async (url, options) => {
      calls++;
      assert.equal(url.hostname, 'pro-api.coingecko.com');
      assert.equal(url.searchParams.get('before_timestamp'), String(Date.parse('2026-12-03') / 1000 - 1));
      assert.equal(options.headers['x-cg-pro-api-key'], 'example');
      return Response.json(envelope());
    },
  });
  const [a, b] = await Promise.all([load(day), load(day)]);
  assert.ok(a);
  assert.deepEqual(a, b);
  assert.equal(calls, 1);
  assert.deepEqual(await createTideLoader({ cacheDir, clock })(day), a);
});

test('rate limiting respects provider Retry-After across dates', async t => {
  let now = clock();
  let calls = 0;
  const load = createTideLoader({
    cacheDir: await cache(t), apiKey: 'example', clock: () => now, log() {},
    fetcher: async () => {
      calls++;
      return calls === 1 ? new Response(null, { status: 429, headers: { 'Retry-After': '180' } })
        : Response.json(envelope());
    },
  });
  assert.equal(await load(day), null);
  now += 120_000;
  assert.equal(await load('2026-12-01'), null);
  assert.equal(calls, 1);
  now += 61_000;
  assert.ok(await load(day));
  assert.equal(calls, 2);
});

test('HTTP serves the instrument, rejects arbitrary dates, and distinguishes outage from data', async t => {
  const server = createApp({ clock, load: async requested => requested === day ? fromCandles(day, envelope()) : null });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port;
  const page = await fetch(url);
  assert.match(await page.text(), /Bring them/);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal((await fetch(url + '/api/tide?day=2026-12-03')).status, 404);
  assert.equal((await fetch(url + '/api/tide?day=2026-12-01')).status, 503);
  assert.equal((await fetch(url + '/api/tide', { method: 'POST' })).status, 405);
  assert.equal((await fetch(url + '/.env')).status, 404);
  const observation = await fetch(url + '/api/tide');
  assert.equal((await observation.json()).puzzle.source, 'coingecko');
  assert.equal(observation.headers.get('cache-control'), 'no-store');
});
