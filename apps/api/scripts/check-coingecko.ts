import { buildCatalogue } from "../src/symbiosis/catalogue";
import { CoinGeckoHttpError, CoinGeckoSchemaError, createCoinGeckoClient } from "../src/symbiosis/coingecko";

async function main() {
  const key = process.env.COINGECKO_API_KEY?.trim();
  if (!key) throw new Error("CoinGecko HTTP secret binding missing");
  const client = createCoinGeckoClient(key);
  const discovery = await client.discover({ fallback: false });
  const snapshot = buildCatalogue("check", new Date(), discovery.source, discovery.readings);
  console.log(JSON.stringify({
    phase: "discovery",
    source: discovery.source,
    pages: discovery.pages,
    counts: discovery.counts,
    eligibleRows: discovery.readings.length,
    eligiblePools: snapshot.pools.length,
    duplicates: discovery.readings.length - snapshot.pools.length,
  }));
  const addresses = snapshot.pools.slice(0, 3).map(({ pool }) => pool.address);
  if (!addresses.length) throw new Error("No eligible discovery pool to refresh");
  const result = await client.observe(addresses);
  console.log(JSON.stringify({
    phase: "refresh",
    source: "multi_pool",
    requested: addresses.length,
    counts: result.counts,
    samples: result.readings.map(({ pool, observation }) => ({
      address: pool.address, quote: pool.quote, ...observation,
    })),
  }));
  if (!result.readings.length) throw new Error("Multi-pool returned no matched readings");
}

main().catch((error: unknown) => {
  console.error(error instanceof CoinGeckoHttpError ? `CoinGecko HTTP ${error.status}` :
    error instanceof CoinGeckoSchemaError ? error.message : "Live verification did not complete");
  process.exitCode = 1;
});
