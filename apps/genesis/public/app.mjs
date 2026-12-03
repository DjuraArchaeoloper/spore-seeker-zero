import { ROWS, STEPS, LIMIT, STARTS, PRACTICE, trace, arrivals, validPuzzle, validVanes, routesFor } from './engine.mjs';

const $ = selector => document.querySelector(selector);
const board = $('.cells');
const chart = $('#chart');
const canvas = $('#paths');
const ctx = canvas.getContext('2d');
const drawer = $('#drawer');
const drawerBody = $('#drawer-body');
const signals = [
  { name: 'Jade', code: 'J', color: '#7aead4' },
  { name: 'Amber', code: 'A', color: '#ffc181' },
  { name: 'Iris', code: 'I', color: '#c0b1ff' },
];
const storageKey = 'tidemark-field-log-v1';
const dayMs = 86_400_000;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const poolUrl = 'https://www.geckoterminal.com/solana/pools/7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm';
let records = readRecords();
let puzzle;
let vanes = {};
let trails;
let tool = -1;
let loading = true;
let serial = 0;
let runSerial = 0;
let phase = null;
let result = null;
let nextBoundary = 0;
let archiveStart = null;
let lockedDay = false;
let hintCell = null;
const cells = [];
const sockets = [];
const receiverLabels = [];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function readRecords() {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    return Object.fromEntries(Object.entries(raw).filter(([id, entry]) =>
      validPuzzle(entry?.puzzle) && id === entry.puzzle.id && validVanes(entry.vanes) &&
      (!entry.capture || validVanes(entry.capture.vanes) && arrivals(entry.puzzle, entry.capture.vanes).every(Boolean))));
  } catch {
    return {};
  }
}

function persist() {
  records = readRecords();
  const previous = records[puzzle.id];
  const used = Object.keys(vanes).length;
  const best = previous?.capture;
  records[puzzle.id] = {
    puzzle, vanes,
    capture: result?.every(Boolean) && (!best || used <= Object.keys(best.vanes).length)
      ? { vanes: { ...vanes } }
      : best,
  };
  const entries = Object.entries(records).sort(([a], [b]) => b.localeCompare(a)).slice(0, 93);
  records = Object.fromEntries(entries);
  records[puzzle.id] ??= { puzzle, vanes };
  try { localStorage.setItem(storageKey, JSON.stringify(records)); } catch { /* Storage can be unavailable. */ }
}

function place(cell) {
  if (loading) return;
  const previous = vanes[cell];
  if (!previous && Object.keys(vanes).length >= LIMIT) {
    $('#result').textContent = 'All vanes placed. Tap a matching vane to lift it.';
    return;
  }
  runSerial++;
  phase = null;
  result = null;
  hintCell = null;
  if (previous === tool) delete vanes[cell];
  else vanes[cell] = tool;
  render();
  persist();
}

function createBoard() {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < STEPS; col++) {
      const cell = col * ROWS + row;
      const button = element('button', 'cell');
      button.type = 'button';
      button.dataset.cell = cell;
      button.tabIndex = cell === STARTS[0] ? 0 : -1;
      button.addEventListener('click', () => place(cell));
      button.addEventListener('focus', () => {
        for (const sibling of cells) sibling.tabIndex = sibling === button ? 0 : -1;
      });
      button.addEventListener('keydown', event => {
        const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
        if (!delta) return;
        event.preventDefault();
        const nextCol = Math.min(STEPS - 1, Math.max(0, col + delta[0]));
        const nextRow = Math.min(ROWS - 1, Math.max(0, row + delta[1]));
        cells[nextCol * ROWS + nextRow].focus();
      });
      cells[cell] = button;
      board.append(button);
    }
  }

  signals.forEach(({ name, code, color }) => {
    const intake = element('span', 'terminal intake', code);
    const receiver = element('span', 'terminal socket', code);
    intake.style.setProperty('--signal', color);
    receiver.style.setProperty('--signal', color);
    $('.terminals').append(intake, receiver);
    sockets.push({ intake, receiver });

    const line = element('div', 'receiver-line');
    line.style.setProperty('--signal', color);
    const label = element('span', 'receiver-name');
    label.append(element('i', 'signal-dot'), document.createTextNode(name));
    const status = element('span', 'receiver-status');
    line.append(label, status);
    $('#receivers').append(line);
    receiverLabels.push(status);
  });
}

function formatDay(day) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(day + 'T00:00:00Z'));
}

function tick() {
  const remaining = Math.max(0, nextBoundary - Date.now());
  const minutes = Math.ceil(remaining / 60_000);
  $('#countdown').textContent = remaining
    ? String(Math.floor(minutes / 60)).padStart(2, '0') + 'h ' + String(minutes % 60).padStart(2, '0') + 'm'
    : 'Ready · select Daily';
}

function render() {
  const count = Object.keys(vanes).length;
  trails = trace(puzzle, vanes);
  const forecast = arrivals(puzzle, vanes);
  $('#vanes-count').textContent = (LIMIT - count) + (count === LIMIT - 1 ? ' vane left' : ' vanes left');
  $('#reset').disabled = !count || loading;
  $('#run').disabled = loading || phase !== null;
  $('#run').lastChild.textContent = phase !== null ? ' Signals away…' : ' Send signals';
  $('#share').hidden = puzzle.source === 'practice' || !result?.every(Boolean);
  $('#source').disabled = loading;
  $('#result').textContent = result
    ? result.every(Boolean) ? 'All three signals home. Saved to your field log.'
      : result.filter(Boolean).length + ' of 3 home. Move a vane and try again.'
    : phase === null ? '' : 'Signals in transit.';
  [...$('#pips').children].forEach((pip, index) => pip.classList.toggle('spent', index >= LIMIT - count));
  for (const [cell, button] of cells.entries()) {
    const col = Math.floor(cell / ROWS);
    const row = cell % ROWS;
    const onPath = signals.filter((_, signal) => trails[signal][col] === row);
    const vane = vanes[cell];
    button.disabled = loading;
    button.classList.toggle('occupied', Boolean(vane));
    button.classList.toggle('on-path', onPath.length > 0);
    button.classList.toggle('hint', cell === hintCell);
    button.textContent = vane === -1 ? '↑' : vane === 1 ? '↓' : '';
    button.setAttribute('aria-label', 'Column ' + (col + 1) + ', row ' + (row + 1) +
      (onPath.length ? ', ' + onPath.map(signal => signal.name).join(' and ') + ' path' : '') +
      (vane ? ', vane ' + (vane < 0 ? 'up' : 'down') : ''));
  }
  sockets.forEach(({ intake, receiver }, index) => {
    intake.style.top = (STARTS[index] + .5) / ROWS * 100 + '%';
    receiver.style.top = (puzzle.targets[index] + .5) / ROWS * 100 + '%';
    receiver.classList.toggle('home', Boolean(result?.[index]));
    receiverLabels[index].textContent = result ? result[index] ? 'Arrived' : 'Missed'
      : forecast[index] ? 'On course' : 'Off course';
    receiverLabels[index].classList.toggle('good', Boolean(result ? result[index] : forecast[index]));
  });
  draw();
}

function draw() {
  if (!trails || !ctx) return;
  const { width, height } = chart.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio, 2);
  const targetWidth = Math.round(width * dpr);
  const targetHeight = Math.round(height * dpr);
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const unitX = width / (STEPS + 2);
  const unitY = height / ROWS;

  for (const [i, rows] of trails.entries()) {
    const signal = signals[i];
    const y = row => (row + .5) * unitY + (i - 1) * 2;
    const points = [[.5 * unitX, y(rows[0])], ...rows.map((row, col) => [(col + 1.5) * unitX, y(row)])];
    function path(line, shadow, dash) {
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for (let step = 1; step < points.length; step++) {
        const [x0, y0] = points[step - 1];
        const [x1, y1] = points[step];
        const middle = (x0 + x1) / 2;
        ctx.bezierCurveTo(middle, y0, middle, y1, x1, y1);
      }
      ctx.globalAlpha = line;
      ctx.setLineDash(dash);
      ctx.strokeStyle = signal.color;
      ctx.shadowColor = signal.color;
      ctx.shadowBlur = shadow;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.save();
    path(.25, 0, []);
    path(result?.[i] ? .98 : .72, result?.[i] ? 11 : 3, result?.[i] ? [] : [3, 4]);
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    ctx.fillStyle = signal.color;
    for (const [x, py] of points.slice(1, -1)) {
      ctx.globalAlpha = .68;
      ctx.beginPath();
      ctx.arc(x, py, 2.15, 0, Math.PI * 2);
      ctx.fill();
    }
    if (phase !== null) {
      const position = Math.min(points.length - 1.0001, phase * (points.length - 1));
      const index = Math.floor(position);
      const fraction = position - index;
      const [x0, y0] = points[index];
      const [x1, y1] = points[index + 1];
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(x0 + (x1 - x0) * fraction, y0 + (y1 - y0) * fraction ** 2 * (3 - 2 * fraction), 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function run() {
  if (loading || phase !== null) return;
  const flight = ++runSerial;
  const started = performance.now();
  result = null;
  phase = 0;
  render();
  function frame(now) {
    if (flight !== runSerial) return;
    // The first callback can carry a frame timestamp just before the click.
    phase = reduceMotion.matches ? 1 : Math.max(0, Math.min(1, (now - started) / 1250));
    if (phase < 1) {
      draw();
      requestAnimationFrame(frame);
      return;
    }
    phase = null;
    result = arrivals(puzzle, vanes);
    persist();
    render();
  }
  requestAnimationFrame(frame);
}

function setPuzzle(newPuzzle, { mode, note, restoreCapture = false } = {}) {
  puzzle = newPuzzle;
  vanes = { ...(records[puzzle.id]?.vanes ?? {}) };
  if (restoreCapture && records[puzzle.id]?.capture) vanes = { ...records[puzzle.id].capture.vanes };
  result = records[puzzle.id]?.capture && arrivals(puzzle, vanes).every(Boolean) ? arrivals(puzzle, vanes) : null;
  phase = null;
  hintCell = null;
  loading = false;
  $('#daily').setAttribute('aria-pressed', String(mode === 'daily'));
  $('#practice').setAttribute('aria-pressed', String(mode === 'practice'));
  $('#source').textContent = puzzle.source === 'coingecko' ? 'Solana · SOL/USDC' : 'Simulated tide';
  $('#source').classList.toggle('recorded', puzzle.source === 'coingecko');
  $('#observation').textContent = note ?? (puzzle.source === 'coingecko' ? 'Observation · ' + formatDay(puzzle.id) + ' UTC' : 'Practice waters');
  $('#next-tide').hidden = puzzle.source !== 'coingecko';
  tick();
  render();
}

async function loadDay(day, { update = true, restoreCapture = false } = {}) {
  const request = ++serial;
  runSerial++;
  phase = null;
  lockedDay = Boolean(day);
  if (update) history.pushState({}, '', day ? '?day=' + encodeURIComponent(day) : '/');
  loading = true;
  $('#observation').textContent = 'Loading tide';
  if (puzzle) render();
  try {
    const response = await fetch('/api/tide' + (day ? '?day=' + encodeURIComponent(day) : ''),
      { signal: AbortSignal.timeout(6500) });
    if (!response.ok) throw new Error(response.status === 404 ? 'archive' : 'unavailable');
    const data = await response.json();
    if (!validPuzzle(data.puzzle) || data.puzzle.source !== 'coingecko') throw new Error('Invalid tide');
    if (request !== serial) return;
    nextBoundary = Date.parse(data.latest) + dayMs * 2;
    archiveStart = data.archiveStart;
    setPuzzle(data.puzzle, { mode: 'daily', restoreCapture });
  } catch (error) {
    if (request !== serial) return;
    if (day && records[day]?.puzzle.source === 'coingecko') {
      return setPuzzle(records[day].puzzle, { mode: 'daily', restoreCapture, note: 'Saved observation · ' + formatDay(day) + ' UTC' });
    }
    setPuzzle(PRACTICE, {
      mode: 'practice',
      note: error.message === 'archive' ? 'Archive link expired · Practice' : 'Daily tide unavailable · Practice',
    });
  }
}

function practice({ update = true } = {}) {
  ++serial;
  ++runSerial;
  lockedDay = true;
  if (update) history.pushState({}, '', '?practice');
  setPuzzle(PRACTICE, { mode: 'practice' });
}

function openDrawer(title, ...content) {
  $('#drawer-title').textContent = title;
  drawerBody.replaceChildren(...content);
  if (!drawer.open) drawer.showModal();
}

function showInstructions() {
  const hint = element('button', 'drawer-action', 'Show one useful cell');
  hint.type = 'button';
  hint.addEventListener('click', () => {
    const solution = routesFor(puzzle.drift).get(puzzle.targets.join(''))?.vanes ?? {};
    const suggestion = Object.entries(solution).find(([cell, direction]) => vanes[cell] !== direction);
    drawer.close();
    if (!suggestion) {
      $('#result').textContent = 'This layout is ready. Send the signals.';
      return;
    }
    const [cell, direction] = suggestion;
    hintCell = Number(cell);
    selectTool(direction);
    render();
    cells[hintCell].focus();
    $('#result').textContent = 'Try a vane in the highlighted cell. You may need to move another one.';
  });
  openDrawer('How to play',
    element('p', '', 'Each signal flows left to right, carried up or down by the tide. Its letter marks its starting point and its own receiver.'),
    element('p', '', 'Pick Up or Down, then tap a cell along a dotted path. A vane changes the next step by one row for every signal that passes through. Tap the same vane again to remove it.'),
    element('p', '', 'Use up to three vanes, then send the signals. The tide changes at 00:00 UTC.'),
    hint);
}

function showSource() {
  if (puzzle.source === 'practice') {
    openDrawer('Simulated tide', element('p', '', 'This practice tide is hand-built. Daily tides come from 24 completed hours of SOL/USDC swaps on Orca.'));
    return;
  }
  const link = element('a', '', 'View the Orca pool on GeckoTerminal');
  link.href = poolUrl;
  link.target = '_blank';
  link.rel = 'noopener';
  const attribution = element('a', '', 'Data provided by CoinGecko');
  attribution.href = 'https://www.coingecko.com/en/api';
  attribution.target = '_blank';
  attribution.rel = 'noopener';
  const table = element('table', 'candle-table');
  const caption = element('caption', '', 'Hourly return and applied drift');
  table.append(caption);
  const head = element('thead');
  const headings = element('tr');
  ['Step', ...signals.map(({ name }) => name)].forEach(text => headings.append(element('th', '', text)));
  head.append(headings);
  table.append(head);
  const body = element('tbody');
  for (let col = 0; col < STEPS; col++) {
    const row = element('tr');
    row.append(element('th', '', String(col + 1).padStart(2, '0')));
    signals.forEach((_, index) => {
      const value = puzzle.returns?.[index * STEPS + col];
      const drift = puzzle.drift[index][col];
      const cell = element('td', '', Number.isFinite(value) ? value.toFixed(2) + '% ' : '');
      cell.append(element('b', '', drift < 0 ? '↑' : drift > 0 ? '↓' : '·'));
      row.append(cell);
    });
    body.append(row);
  }
  table.append(body);
  openDrawer('The recorded tide',
    element('p', '', formatDay(puzzle.id) + ' UTC · 24 hourly candles from Orca’s SOL/USDC pool on Solana.'),
    element('p', '', 'Jade takes hours 00–07, Amber 08–15, and Iris 16–23. The four largest moves in each set steer that signal. Rising prices pull up and falling prices pull down. The other hours stay still.'),
    table, link, attribution);
}

function showLog() {
  records = readRecords();
  const entries = Object.values(records).filter(entry => entry.capture)
    .sort((a, b) => b.puzzle.id.localeCompare(a.puzzle.id));
  const list = element('div', 'log-list');
  for (const { puzzle: saved, capture } of entries) {
    const name = saved.source === 'practice' ? 'Practice tide' : formatDay(saved.id) + ' UTC';
    const button = element('button', 'log-entry');
    button.type = 'button';
    button.append(element('span', '', name), element('span', '', Object.keys(capture.vanes).length + ' vanes · 3 home'));
    button.addEventListener('click', () => {
      drawer.close();
      ++serial;
      ++runSerial;
      lockedDay = true;
      history.pushState({}, '', saved.source === 'practice' ? '?practice' : '?day=' + saved.id);
      setPuzzle(saved, { mode: saved.source === 'practice' ? 'practice' : 'daily', restoreCapture: true });
    });
    list.append(button);
  }
  const description = entries.length
    ? element('p', '', 'Your completed charts, saved in this browser.')
    : element('p', '', 'Bring all three signals home to save your first chart.');
  if (!archiveStart || !nextBoundary) return openDrawer('Field log', description, list);

  const archive = element('form', 'archive-search');
  const date = element('input');
  date.type = 'date';
  date.id = 'archive-date';
  date.required = true;
  date.min = archiveStart;
  date.max = new Date(nextBoundary - dayMs * 2).toISOString().slice(0, 10);
  date.value = new Date(Date.parse(date.max) - dayMs).toISOString().slice(0, 10);
  const label = element('label', '', 'Revisit a tide (UTC)');
  label.htmlFor = date.id;
  const button = element('button', 'drawer-action', 'Open chart');
  button.type = 'submit';
  archive.append(label, date, button);
  archive.addEventListener('submit', event => {
    event.preventDefault();
    drawer.close();
    loadDay(date.value);
  });
  openDrawer('Field log', description, list, archive);
}

function selectTool(direction) {
  tool = direction;
  document.querySelectorAll('[data-tool]').forEach(button =>
    button.setAttribute('aria-pressed', String(Number(button.dataset.tool) === tool)));
}

function followLocation() {
  const query = new URLSearchParams(location.search);
  if (query.has('practice')) practice({ update: false });
  else loadDay(query.get('day'), { update: false });
}

createBoard();
new ResizeObserver(draw).observe(chart);
document.querySelectorAll('[data-tool]').forEach(button =>
  button.addEventListener('click', () => selectTool(Number(button.dataset.tool))));
$('#practice').addEventListener('click', () => practice());
$('#daily').addEventListener('click', () => loadDay());
$('#log').addEventListener('click', showLog);
$('#source').addEventListener('click', showSource);
$('#instructions').addEventListener('click', () => { if (!loading) showInstructions(); });
$('#run').addEventListener('click', run);
$('#reset').addEventListener('click', () => {
  ++runSerial;
  vanes = {};
  result = null;
  phase = null;
  hintCell = null;
  persist();
  render();
});
$('#share').addEventListener('click', async () => {
  const link = new URL('/?day=' + puzzle.id, location.href);
  const message = 'Tidemark · ' + formatDay(puzzle.id) + ' UTC — 3 signals home. Can you bring yours back?\n' + link.href;
  try {
    await navigator.clipboard.writeText(message);
    $('#result').textContent = 'Challenge copied. Your route stays hidden.';
  } catch {
    const input = element('textarea', 'share-text');
    input.value = message;
    input.setAttribute('aria-label', 'Challenge message and URL');
    openDrawer('Share this tide', input);
    input.select();
  }
});
addEventListener('popstate', followLocation);
setInterval(() => {
  if (!lockedDay && !loading && !drawer.open && nextBoundary && Date.now() >= nextBoundary && puzzle.source === 'coingecko') {
    loadDay(null, { update: false });
  }
  tick();
}, 30_000);
followLocation();
