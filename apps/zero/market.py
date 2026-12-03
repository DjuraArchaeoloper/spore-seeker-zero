"""Read-only market adapters. Credentials never cross the CoinGecko origin."""
import json
import math
import os
import re
import time
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
CATALOG = json.loads((ROOT / "public/catalog.json").read_text())
CG_BASE = "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/"


def valid_mint(value):
    if not re.fullmatch(r"[1-9A-HJ-NP-Za-km-z]{32,44}", value):
        return False
    number = 0
    for char in value:
        number = number * 58 + ALPHABET.index(char)
    return (number.bit_length() + 7) // 8 + len(value) - len(value.lstrip("1")) == 32


def read_json(url, headers=None):
    request = Request(url, headers={"Accept": "application/json", **(headers or {})})
    with urlopen(request, timeout=8) as response:
        return json.load(response)


def fetch_market(mint):
    if not valid_mint(mint):
        raise ValueError("Enter a valid Solana mint address.")
    key = os.environ.get("COINGECKO_API_KEY")
    if not key:
        raise RuntimeError("Live market access needs a CoinGecko Analyst key.")
    headers = {"x-cg-pro-api-key": key}
    token = read_json(CG_BASE + mint, headers)["data"]["attributes"]
    if token["address"] != mint:
        raise ValueError("Market identity could not be verified.")
    price = float(token.get("price_usd") or 0)
    if not math.isfinite(price) or price <= 0:
        raise ValueError("This mint has no usable USD price.")
    rows = read_json(CG_BASE + mint + "/ohlcv/day?currency=usd&limit=121", headers)["data"]["attributes"]["ohlcv_list"]
    today = int(time.time()) // 86400 * 86400
    # Retain completed UTC candles only. No forward filling untraded dates.
    closes = {int(row[0]): float(row[4]) for row in rows
              if today - 120 * 86400 <= row[0] < today and row[0] % 86400 == 0
              and row[4] > 0 and math.isfinite(row[4])}
    if len(closes) < 2:
        raise ValueError("This mint has too few completed trading days.")
    decimals = int(token["decimals"])
    if not 0 <= decimals <= 18:
        raise ValueError("Unsupported token precision.")
    return {"mint": mint, "name": token["name"][:70], "symbol": token["symbol"][:16],
            "price": price, "decimals": decimals, "closes": sorted(closes.items()),
            "retrieved": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "CoinGecko Onchain", "mode": "live"}


def fetch_quote(mint, raw):
    if not valid_mint(mint) or not re.fullmatch(r"[1-9][0-9]{0,19}", raw) or int(raw) >= 2**64:
        raise ValueError("This token quantity cannot be quoted.")
    params = {"inputMint": mint, "outputMint": USDC, "amount": raw, "slippageBps": 50}
    quote = read_json("https://api.jup.ag/swap/v1/quote?" + urlencode(params))
    if (quote.get("inAmount"), quote.get("inputMint"), quote.get("outputMint")) != (raw, mint, USDC):
        raise ValueError("The route did not match these terms.")
    return {"out": str(Decimal(quote["outAmount"]) / 1_000_000),
            "slot": quote["contextSlot"], "retrieved": datetime.now(timezone.utc).isoformat(timespec="seconds")}
