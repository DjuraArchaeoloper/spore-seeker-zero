const ORIGIN = "https://pro-api.coingecko.com/api/v3/onchain";

export const MAX_RESPONSE_BYTES = 512_000;

export class CoinGeckoRateLimit extends Error {
  readonly retryAt: Date;

  constructor(retryAfter: string | null, now = Date.now()) {
    super("CoinGecko rate limit");
    const requested = retryAfter && /^\d+$/.test(retryAfter)
      ? Number(retryAfter) * 1000
      : Date.parse(retryAfter ?? "") - now;
    const delay = Number.isFinite(requested) ? Math.max(5 * 60_000, requested) : 5 * 60_000;
    this.retryAt = new Date(Math.min(8_640_000_000_000_000, now + delay));
  }
}

export class CoinGeckoSchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CoinGeckoSchemaError";
  }
}

export class CoinGeckoHttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super("CoinGecko pool request failed");
    this.status = status;
  }
}

export function createCoinGeckoOnchainClient(apiKey: string, fetcher = fetch) {
  return async function get(path: string): Promise<unknown> {
    const response = await fetcher(ORIGIN + path, {
      headers: { "x-cg-pro-api-key": apiKey, accept: "application/json" },
      signal: AbortSignal.timeout(4_000),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 429) throw new CoinGeckoRateLimit(response.headers.get("retry-after"));
      throw new CoinGeckoHttpError(response.status);
    }

    if (!response.body) throw new CoinGeckoSchemaError("CoinGecko response body was empty");
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0;
    let body = "";
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > MAX_RESPONSE_BYTES) throw new CoinGeckoSchemaError("CoinGecko response exceeded limit");
        body += decoder.decode(chunk.value, { stream: true });
      }
      body += decoder.decode();
    } finally {
      await reader.cancel();
    }

    try {
      return JSON.parse(body);
    } catch {
      throw new CoinGeckoSchemaError("CoinGecko response was not JSON");
    }
  };
}
