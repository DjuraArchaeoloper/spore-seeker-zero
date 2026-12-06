import { heliusMainnetUrl } from "./sgt.ts";

/**
 * Finds the wallet's SPØR (Seeker Zero) organism. SPØR organisms are frozen Metaplex Core assets with an immutable
 * Attributes plugin (apps/api/src/spore/finalizeBirth.ts: organism_number, genome, generation, sgt_mint …). There is
 * no collection to filter on, so a candidate must (1) be a frozen Core asset owned by the wallet whose attributes carry
 * a 16-byte genome and an organism number, and (2) be confirmed by the public SPØR API, whose record for that number
 * must name this exact asset. Read-only: WILD never writes to the SPØR API or its database.
 */
export const SPOR_API = "https://api.sporseekerzero.fun";

export type Companion = { organismNumber: string; generation: number; genome: string; coreAsset: string; bornAt: string | null };

export class CompanionUnavailableError extends Error {
  constructor() { super("SPØR companion lookup is unavailable."); }
}

type DasAsset = {
  id?: unknown; interface?: unknown; burnt?: unknown;
  ownership?: { owner?: unknown };
  plugins?: {
    attributes?: { data?: { attribute_list?: { key?: unknown; value?: unknown }[] } };
    permanent_freeze_delegate?: { data?: { frozen?: unknown } };
  };
};

function attributesOf(asset: DasAsset) {
  const list = asset.plugins?.attributes?.data?.attribute_list;
  return Array.isArray(list)
    ? new Map(list.filter((item) => typeof item?.key === "string" && typeof item.value === "string").map((item) => [item.key as string, item.value as string]))
    : new Map<string, string>();
}

export async function findCompanion(wallet: string, fetcher = fetch): Promise<Companion | null> {
  let items: DasAsset[] = [];
  try {
    for (let page = 1; page <= 5; page++) {
      const response = await fetcher(heliusMainnetUrl(), {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({ jsonrpc: "2.0", id: "spor-wild-companion", method: "getAssetsByOwner",
          params: { ownerAddress: wallet, page, limit: 1000, displayOptions: { showUnverifiedCollections: true } } }),
      });
      if (!response.ok) throw new CompanionUnavailableError();
      const body = await response.json() as { result?: { items?: DasAsset[]; total?: number }; error?: unknown };
      if (body.error || !Array.isArray(body.result?.items)) throw new CompanionUnavailableError();
      items = items.concat(body.result.items);
      if (body.result.items.length < 1000) break;
    }
  } catch (error) {
    if (error instanceof CompanionUnavailableError) throw error;
    throw new CompanionUnavailableError();
  }
  const candidates = items.filter((asset) => asset.interface === "MplCoreAsset" && asset.burnt !== true
    && asset.ownership?.owner === wallet && asset.plugins?.permanent_freeze_delegate?.data?.frozen === true)
    .map((asset) => ({ id: String(asset.id), attributes: attributesOf(asset) }))
    .filter(({ attributes }) => /^\d{1,20}$/.test(attributes.get("organism_number") ?? "") && /^[0-9a-f]{32}$/.test(attributes.get("genome") ?? ""));
  for (const candidate of candidates.slice(0, 5)) {
    const number = candidate.attributes.get("organism_number")!;
    let record: { organism?: { organismNumber?: unknown; generation?: unknown; genome?: unknown; coreAsset?: unknown; bornAt?: unknown } };
    try {
      const response = await fetcher(`${SPOR_API}/api/organisms/${encodeURIComponent(number)}`, {
        headers: { accept: "application/json" }, signal: AbortSignal.timeout(6_000), redirect: "error",
      });
      if (response.status === 404) continue;
      if (!response.ok) throw new CompanionUnavailableError();
      record = await response.json() as typeof record;
    } catch (error) {
      if (error instanceof CompanionUnavailableError) throw error;
      throw new CompanionUnavailableError();
    }
    const organism = record.organism;
    if (organism?.coreAsset !== candidate.id || typeof organism.genome !== "string" || !/^[0-9a-f]{32}$/.test(organism.genome)
      || organism.genome !== candidate.attributes.get("genome") || typeof organism.generation !== "number") continue;
    return {
      organismNumber: String(organism.organismNumber ?? number), generation: organism.generation, genome: organism.genome,
      coreAsset: candidate.id, bornAt: typeof organism.bornAt === "string" ? organism.bornAt : null,
    };
  }
  return null;
}
