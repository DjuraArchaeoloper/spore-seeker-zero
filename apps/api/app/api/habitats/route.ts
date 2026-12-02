import type { ObservatoryOrganism, ObservatoryResponse } from "@spore/shared";
import { connectToDatabase } from "../../../src/db/mongoose";
import { getSolanaCluster } from "../../../src/env";
import { rateLimit } from "../../../src/http/rateLimit";
import { jsonError, jsonOk } from "../../../src/http/responses";
import { ORGANISM_STATUS, OrganismIndexModel, type OrganismIndex } from "../../../src/models/OrganismIndex";
import { normalizeOrganismNumber } from "../../../src/organisms/identifiers";
import { publicOrganismFilter } from "../../../src/organisms/responses";
import { habitatConfig, loadHabitats, QUERY_LIMIT } from "../../../src/symbiosis/store";

export const runtime = "nodejs";

const FIELDS = "organismPda organismNumber parentOrganismPda generation genome bornAt status coreAsset transactionSignature identityNamespaceProgramId";
const RECENT_LIMIT = 10;
const CHILDREN_LIMIT = 12;

export async function GET(request: Request) {
  const limited = rateLimit(request, { keyPrefix: "habitats", limit: 45, windowMs: 60_000 });
  if (limited) return limited;

  const query = new URL(request.url).searchParams;
  const raw = query.get("specimen");
  const number = raw && raw.length <= 20 ? normalizeOrganismNumber(raw) : null;
  if (raw !== null && number === null) return jsonError(400, "bad_request", "Invalid specimen number.");

  try {
    await connectToDatabase();
    const chain = getSolanaCluster();
    const config = habitatConfig();
    if (query.get("view") === "reading") {
      if (number === null) return jsonError(400, "bad_request", "Specimen number required.");
      const organism = await OrganismIndexModel.findOne({ organismNumber: number, ...publicOrganismFilter })
        .select(FIELDS).setOptions(QUERY_LIMIT).lean();
      if (!organism) return jsonError(404, "not_found", "Specimen not found.");
      const habitats = await loadHabitats([organism]);
      return jsonOk({ habitat: habitats.get(organism.organismPda) ?? null });
    }

    const recent = config ? await OrganismIndexModel.find({
      status: ORGANISM_STATUS.finalized,
      identityNamespaceProgramId: config.scope.split(":")[1],
      bornAt: { $gte: config.cutover },
    }).select(FIELDS).sort({ bornAt: -1, _id: -1 }).limit(RECENT_LIMIT).setOptions(QUERY_LIMIT).lean() : [];

    const selected = number === null
      ? recent[0] ?? await OrganismIndexModel.findOne({ organismNumber: "0", ...publicOrganismFilter })
        .select(FIELDS).setOptions(QUERY_LIMIT).lean()
      : await OrganismIndexModel.findOne({ organismNumber: number, ...publicOrganismFilter })
        .select(FIELDS).setOptions(QUERY_LIMIT).lean();
    if (!selected && number !== null) return jsonError(404, "not_found", "Specimen not found.");

    const [parent, children] = await Promise.all([
      selected?.parentOrganismPda ? OrganismIndexModel.findOne({
        organismPda: selected.parentOrganismPda, ...publicOrganismFilter,
      }).select(FIELDS).setOptions(QUERY_LIMIT).lean() : null,
      selected ? OrganismIndexModel.find({
        parentOrganismPda: selected.organismPda, ...publicOrganismFilter,
      }).select(FIELDS).sort({ _id: -1 }).limit(CHILDREN_LIMIT).setOptions(QUERY_LIMIT).lean() : [],
    ]);

    const habitats = await loadHabitats([
      ...(selected ? [selected] : []), ...(parent ? [parent] : []), ...recent, ...children,
    ]);
    const summarize = (organism: OrganismIndex): ObservatoryOrganism => ({
      number: organism.organismNumber,
      generation: organism.generation,
      bornAt: organism.bornAt.toISOString(),
      habitat: habitats.get(organism.organismPda) ?? null,
    });
    return jsonOk({
      chain,
      specimens: recent.map(summarize),
      selected: selected ? { ...summarize(selected), genome: selected.genome } : null,
      parent: parent ? summarize(parent) : null,
      children: children.map(summarize),
    } satisfies ObservatoryResponse);
  } catch {
    return jsonError(503, "server_misconfigured", "Observatory is unavailable.");
  }
}
