export const ROWS = 7;
export const STEPS = 8;
export const LIMIT = 3;
export const STARTS = [1, 3, 5];

function nextRow(row, drift, vane) {
  return Math.max(0, Math.min(ROWS - 1, row + drift + (vane ?? 0)));
}

export function trace(puzzle, vanes = {}) {
  return STARTS.map((start, signal) => {
    const rows = [start];
    for (let col = 0; col < STEPS; col++) {
      const row = rows[col];
      rows.push(nextRow(row, puzzle.drift[signal][col], vanes[col * ROWS + row]));
    }
    return rows;
  });
}

export function arrivals(puzzle, vanes) {
  return trace(puzzle, vanes).map((route, signal) => route.at(-1) === puzzle.targets[signal]);
}

export function validVanes(vanes) {
  if (!vanes || typeof vanes !== 'object' || Array.isArray(vanes)) return false;
  const entries = Object.entries(vanes);
  return entries.length <= LIMIT && entries.every(([cell, direction]) =>
    /^(0|[1-9]\d?)$/.test(cell) && Number(cell) < ROWS * STEPS && [-1, 1].includes(direction));
}

// Each column can only be affected by vanes on the cells entered in that column.
// Search those cells and retain the least expensive route to every set of exits.
export function routesFor(drift) {
  const routes = new Map();
  function visit(col, rows, vanes, count) {
    if (col === STEPS) {
      const key = rows.join('');
      const previous = routes.get(key);
      if (previous === undefined || count < previous.count) routes.set(key, { rows, vanes, count });
      return;
    }
    const cells = [...new Set(rows)].map(row => col * ROWS + row);
    function place(index, placed, used) {
      if (index === cells.length) {
        const next = rows.map((row, signal) =>
          nextRow(row, drift[signal][col], placed[col * ROWS + row]));
        visit(col + 1, next, placed, used);
        return;
      }
      place(index + 1, placed, used);
      if (used === LIMIT) return;
      for (const direction of [-1, 1]) {
        place(index + 1, { ...placed, [cells[index]]: direction }, used + 1);
      }
    }
    place(0, vanes, count);
  }
  visit(0, STARTS, {}, 0);
  return routes;
}

export function chooseTargets(drift, seed, budget = LIMIT) {
  const baseline = trace({ drift }).map(route => route.at(-1));
  const options = [...routesFor(drift).values()]
    .filter(({ rows, count }) => count > 0 && count <= budget && new Set(rows).size === STARTS.length)
    .map(({ rows, count }) => ({
      rows, count, displaced: rows.filter((row, i) => row !== baseline[i]).length,
    }))
    .sort((a, b) => b.count - a.count || b.displaced - a.displaced || a.rows.join('').localeCompare(b.rows.join('')));
  const best = options[0];
  if (!best) throw new Error('No distinct receiver configuration in range');
  const peers = options.filter(option => option.count === best.count && option.displaced === best.displaced);
  return peers[seed % peers.length].rows;
}

export const PRACTICE = Object.freeze({
  id: 'practice-v1',
  source: 'practice',
  drift: [[0, 1, 0, 0, -1, 0, 0, 0], [0, 0, -1, 0, 0, 1, 0, 0], [0, -1, 0, 1, 0, 0, 0, 0]],
  targets: [2, 3, 4],
});

export function validPuzzle(puzzle) {
  return puzzle && (puzzle.id === PRACTICE.id && puzzle.source === 'practice' ||
    /^\d{4}-\d{2}-\d{2}$/.test(puzzle.id) && puzzle.source === 'coingecko') &&
    Array.isArray(puzzle.drift) && puzzle.drift.length === STARTS.length &&
    puzzle.drift.every(series => Array.isArray(series) && series.length === STEPS &&
      series.every(value => [-1, 0, 1].includes(value))) &&
    Array.isArray(puzzle.targets) && puzzle.targets.length === STARTS.length &&
    new Set(puzzle.targets).size === STARTS.length &&
    puzzle.targets.every(row => Number.isInteger(row) && row >= 0 && row < ROWS);
}
