"""Payfold development/demo server. No external Python dependencies."""
import argparse
import json
import mimetypes
import os
import threading
import time
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlsplit

from market import CATALOG, ROOT, fetch_market, fetch_quote, valid_mint

PUBLIC = ROOT / "public"
FIXTURES = {token["mint"] for token in CATALOG}
cache = OrderedDict()
cache_lock = threading.Lock()
upstream_slots = threading.BoundedSemaphore(6)


def cached(key, ttl, load):
    now = time.monotonic()
    with cache_lock:
        if key in cache and now - cache[key][0] < ttl:
            return cache[key][1]
    if not upstream_slots.acquire(blocking=False):
        raise RuntimeError("Market service is busy.")
    try:
        value = load()
        with cache_lock:
            cache[key] = (time.monotonic(), value)
            cache.move_to_end(key)
            while len(cache) > 128:
                cache.popitem(last=False)
        return value
    finally:
        upstream_slots.release()


def market_for(mint):
    try:
        return fetch_market(mint)
    except (RuntimeError, ValueError, KeyError, OSError, TypeError):
        if mint not in FIXTURES:
            raise
        stored = json.loads((ROOT / "snapshots" / (mint + ".json")).read_text())
        return {**stored, "mode": "snapshot"}


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body, mime="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store" if mime == "application/json" else "no-cache")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlsplit(self.path)
        if not url.path.startswith("/api/"):
            path = (PUBLIC / (url.path.lstrip("/") or "index.html")).resolve()
            if PUBLIC not in path.parents or not path.is_file():
                return self.reply(404, {"error": "File not found."})
            return self.reply(200, path.read_bytes(), mimetypes.guess_type(path.name)[0] or "application/octet-stream")
        mint = parse_qs(url.query).get("mint", [""])[0]
        if not valid_mint(mint):
            return self.reply(400, {"error": "Enter a valid Solana mint address."})
        try:
            if url.path == "/api/market":
                return self.reply(200, cached(("market", mint), 300, lambda: market_for(mint)))
            if url.path == "/api/quote":
                raw = parse_qs(url.query).get("amount", [""])[0]
                return self.reply(200, cached(("quote", mint, raw), 10, lambda: fetch_quote(mint, raw)))
            return self.reply(404, {"error": "Unknown endpoint."})
        except ValueError as exc:
            return self.reply(422, {"error": str(exc)})
        except (RuntimeError, HTTPError, URLError, OSError, KeyError, TypeError):
            return self.reply(503, {"error": "No market response available for this request. Try again later."})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", 3000)))
    parser.add_argument("--strictPort", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    ThreadingHTTPServer((args.host, args.port), Handler).serve_forever()
