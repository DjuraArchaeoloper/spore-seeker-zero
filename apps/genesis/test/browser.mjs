import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { routesFor } from '../public/engine.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.TIDEMARK_TEST_ORIGIN || 'http://127.0.0.1:3000';
const screenshots = resolve(process.env.TIDEMARK_SCREENSHOTS || 'docs/screenshots');
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ['--no-sandbox'],
});

const errors = [];
function watch(page) {
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => { errors.push(error.message); console.error(error); });
  page.on('response', response => {
    if (response.status() >= 400 && !response.url().includes('/api/tide')) errors.push(response.url());
  });
}
async function contains(page, selector, text) {
  await page.locator(selector).filter({ hasText: text }).waitFor({ state: 'visible' });
}
async function place(page, cell, direction, touch = false) {
  const action = touch ? 'tap' : 'click';
  await page.locator('[data-tool="' + direction + '"]')[action]();
  await page.locator('[data-cell="' + cell + '"]')[action]();
}

try {
  await mkdir(screenshots, { recursive: true });
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await desktop.newPage();
  watch(page);
  const { puzzle } = await (await fetch(origin + '/api/tide')).json();
  assert.equal(puzzle.source, 'coingecko');
  assert.equal(puzzle.returns.length, 24);
  await page.goto(origin);
  await contains(page, '#source', 'SOL/USDC');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(screenshots, 'desktop.png'), fullPage: true });
  const initialForecast = await page.locator('#receivers').innerText();

  await page.locator('#source').click();
  await contains(page, '#drawer-title', 'The recorded tide');
  assert.equal(await page.locator('.candle-table tbody tr').count(), 8);
  await page.keyboard.press('Escape');
  await page.locator('#drawer').waitFor({ state: 'hidden' });
  await page.locator('#run').evaluate(button => {
    button.addEventListener('click', () => {
      const schedule = window.requestAnimationFrame;
      const earlier = performance.now() - 20;
      window.requestAnimationFrame = callback => {
        window.requestAnimationFrame = schedule;
        return schedule(() => callback(earlier));
      };
    }, { capture: true, once: true });
  });
  await page.locator('#run').click();
  await contains(page, '#result', 'of 3 home');
  await page.locator('#instructions').click();
  await page.getByRole('button', { name: 'Show one useful cell' }).click();
  assert.equal(await page.locator('.cell.hint:focus').count(), 1);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('.cell:focus').count(), 1);

  const solution = routesFor(puzzle.drift).get(puzzle.targets.join('')).vanes;
  for (const [cell, direction] of Object.entries(solution)) await place(page, cell, direction);
  assert.notEqual(await page.locator('#receivers').innerText(), initialForecast);
  await page.reload();
  await contains(page, '#source', 'SOL/USDC');
  assert.equal(await page.locator('.cell.occupied').count(), Object.keys(solution).length);
  await page.locator('#run').click();
  await contains(page, '#result', 'All three signals home');
  assert.equal(await page.locator('.socket.home').count(), 3);
  await desktop.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('#share').click();
  await contains(page, '#result', 'Challenge copied');
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(clipboard.includes(origin + '/?day=' + puzzle.id));
  assert.ok(!clipboard.includes(JSON.stringify(solution)));

  await page.locator('#reset').click();
  assert.equal(await page.locator('.cell.occupied').count(), 0);
  await page.locator('#log').click();
  await contains(page, '#drawer-title', 'Field log');
  await page.locator('.log-entry').click();
  await contains(page, '#result', 'All three signals home');

  await page.locator('#log').click();
  const archiveDay = await page.locator('#archive-date').inputValue();
  await page.getByRole('button', { name: 'Open chart' }).click();
  await contains(page, '#source', 'SOL/USDC');
  assert.ok(page.url().endsWith('?day=' + archiveDay));
  const archived = await (await fetch(origin + '/api/tide?day=' + archiveDay)).json();
  assert.equal(archived.puzzle.id, archiveDay);

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce',
  });
  const phone = await mobile.newPage();
  watch(phone);
  const challenge = origin + '/?day=' + puzzle.id;
  await phone.goto(challenge);
  await contains(phone, '#source', 'SOL/USDC');
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.equal(await phone.locator('.cell.occupied').count(), 0);
  for (const [cell, direction] of Object.entries(solution)) await place(phone, cell, direction, true);
  await phone.locator('#run').tap();
  await contains(phone, '#result', 'All three signals home');
  await phone.evaluate(() => document.fonts.ready);
  await phone.screenshot({ path: resolve(screenshots, 'mobile.png'), fullPage: true });
  await phone.setViewportSize({ width: 320, height: 720 });
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 320);

  await phone.locator('#practice').tap();
  await contains(phone, '#source', 'Simulated tide');
  await place(phone, 1, 1, true);
  await place(phone, 5, -1, true);
  await phone.locator('#run').tap();
  await contains(phone, '#result', 'All three signals home');
  await phone.route('**/api/tide', route => route.fulfill({ status: 503 }));
  await phone.locator('#daily').tap();
  await contains(phone, '#observation', 'Daily tide unavailable');
  await contains(phone, '#source', 'Simulated tide');
  assert.equal(await phone.locator('#share').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log('Chromium verified live source, failed and successful runs, keyboard, reload, field log, dated archive, share link, 390px touch, 320px layout, and simulated fallback.');
} finally {
  await browser.close();
}
