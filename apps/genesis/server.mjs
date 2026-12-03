import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ARCHIVE_DAYS, createTideLoader, knownDay, lastClosedDay } from './tides.mjs';

const publicDir = new URL('./public/', import.meta.url);
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.mjs', ['app.mjs', 'text/javascript; charset=utf-8']],
  ['/engine.mjs', ['engine.mjs', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/seafloor.webp', ['seafloor.webp', 'image/webp']],
  ['/display.woff2', ['display.woff2', 'font/woff2']],
  ['/display-italic.woff2', ['display-italic.woff2', 'font/woff2']],
  ['/body.woff2', ['body.woff2', 'font/woff2']],
  ['/mono.woff2', ['mono.woff2', 'font/woff2']],
]);

export function createApp({ load = createTideLoader({
  apiKey: process.env.COINGECKO_API_KEY,
  cacheDir: process.env.TIDEMARK_CACHE_DIR || fileURLToPath(new URL('./.tides/', import.meta.url)),
}), clock = Date.now } = {}) {
  return createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.setHeader('Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'");

    function send(status, type, body, cache = 'no-store') {
      response.writeHead(status, { 'Content-Type': type, 'Cache-Control': cache });
      response.end(request.method === 'HEAD' ? undefined : body);
    }

    try {
      if (!['GET', 'HEAD'].includes(request.method)) {
        response.setHeader('Allow', 'GET, HEAD');
        return send(405, 'text/plain', 'Method not allowed');
      }
      const url = new URL(request.url, 'http://localhost');
      if (url.pathname === '/api/tide') {
        const latest = lastClosedDay(clock());
        const day = url.searchParams.get('day') ?? latest;
        if (!knownDay(day, clock())) return send(404, 'application/json', '{"error":"Tide outside archive window"}');
        const puzzle = await load(day);
        if (!puzzle) return send(503, 'application/json', '{"error":"Recorded tide unavailable"}');
        const archiveStart = new Date(Date.parse(latest) - (ARCHIVE_DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
        return send(200, 'application/json', JSON.stringify({ puzzle, latest, archiveStart }),
          url.searchParams.has('day') ? 'public, max-age=300' : 'no-store');
      }
      const file = files.get(url.pathname);
      if (!file) return send(404, 'text/plain', 'Not found');
      return send(200, file[1], await readFile(new URL(file[0], publicDir)),
        file[0] === 'index.html' ? 'no-cache' : 'public, max-age=300');
    } catch {
      return send(500, 'text/plain', 'Server error');
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: { port: { type: 'string' }, host: { type: 'string' }, strictPort: { type: 'boolean' } },
  });
  const port = Number(values.port ?? (process.env.PORT || 3000));
  const host = values.host ?? (process.env.HOST || '0.0.0.0');
  createApp().listen(port, host, () => console.log('Tidemark listening on port ' + port));
}
