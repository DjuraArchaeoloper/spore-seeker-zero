// Read-only probe of the live integrations behind Scan and Seeker perks, against a throwaway local DB.
// Usage (from apps/wild): node --experimental-strip-types scripts/probe-integrations.mjs
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/)
  .filter((line) => /^[A-Z_]+=/.test(line)).map((line) => { const i = line.indexOf("="); return [line.slice(0, i), line.slice(i + 1).trim().replace(/^"|"$/g, "")]; }));
process.env.COINGECKO_API_KEY = env.COINGECKO_API_KEY;
process.env.HELIUS_API_KEY = env.HELIUS_API_KEY;
process.env.TURSO_DATABASE_URL = pathToFileURL(join(mkdtempSync(join(tmpdir(), "wild-probe-")), "probe.db")).href;
delete process.env.TURSO_AUTH_TOKEN;

const { resolveScannedMint } = await import("../lib/server/provider.ts");
const { findCompanion, SPOR_API } = await import("../lib/server/companion.ts");
const { verifySeekerGenesisToken, heliusMainnetUrl } = await import("../lib/server/sgt.ts");

const tokens = {
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", WIF: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
};
for (const [symbol, mint] of Object.entries(tokens)) {
  const result = await resolveScannedMint(mint);
  console.log("scan", symbol, JSON.stringify(result));
}

const zero = await (await fetch(`${SPOR_API}/api/organisms/0`)).json();
const asset = zero.organism?.coreAsset;
console.log("seeker zero", { number: zero.organism?.organismNumber, generation: zero.organism?.generation, coreAsset: asset });
const owner = (await (await fetch(heliusMainnetUrl(), { method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: "probe", method: "getAsset", params: { id: asset } }) })).json()).result?.ownership?.owner;
console.log("owner wallet", owner ? `${owner.slice(0, 4)}…${owner.slice(-4)}` : null);
if (owner) {
  console.log("companion", JSON.stringify(await findCompanion(owner)));
  console.log("sgt verified", Boolean(await verifySeekerGenesisToken(owner)));
}
process.exit(0);
