import { connectToDatabase } from "../../../../src/db/mongoose";
import { rateLimit } from "../../../../src/http/rateLimit";
import { jsonError, jsonOk } from "../../../../src/http/responses";
import { ORGANISM_STATUS, OrganismIndexModel } from "../../../../src/models/OrganismIndex";
import { normalizeOrganismNumber } from "../../../../src/organisms/identifiers";
import { catalogueHashInput } from "../../../../src/symbiosis/catalogue";
import { MAX_CATALOGUE_POOLS } from "../../../../src/symbiosis/coingecko";
import { collections, eligibleBirth, habitatConfig, QUERY_LIMIT } from "../../../../src/symbiosis/store";

export const runtime = "nodejs";

const SHOW_BIRTH = "organismPda organismNumber bornAt status coreAsset transactionSignature identityNamespaceProgramId";
const MAX_PREIMAGE_BYTES = 64 * 1024;

function validUtcDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T00:00:00.000Z`);
  return Number.isFinite(date.valueOf()) &&
    date.toISOString().slice(0, 10) === day;
}

export async function GET(request: Request) {
  const limited = rateLimit(request, { keyPrefix: "habitat-proof", limit: 20, windowMs: 60_000 });
  if (limited) return limited;
  const query = new URL(request.url).searchParams;
  const day = query.get("day");
  const raw = query.get("specimen");
  const number = raw && raw.length <= 20 ? normalizeOrganismNumber(raw) : null;
  if ((day === null) === (raw === null) || (raw !== null && number === null) ||
    (day !== null && !validUtcDay(day)) || [...query.keys()].length !== 1) {
    return jsonError(400, "bad_request", "Supply one UTC catalogue day or specimen number.");
  }

  try {
    const config = habitatConfig();
    if (!config) return jsonError(404, "not_found", "Habitat proof unavailable.");
    await connectToDatabase();
    const { assignments, catalogues } = collections();
    let assignment = null;
    if (number !== null) {
      const birth = await OrganismIndexModel.findOne({
        organismNumber: number,
        status: ORGANISM_STATUS.finalized,
        identityNamespaceProgramId: config.scope.split(":")[1],
      }).select(SHOW_BIRTH).setOptions(QUERY_LIMIT).lean();
      if (!birth || !eligibleBirth(birth, config.cutover)) {
        return jsonError(404, "not_found", "Habitat proof unavailable.");
      }

      const saved = await assignments.findOne({ _id: `${config.scope}:${birth.organismPda}` }, {
        ...QUERY_LIMIT,
        projection: { pool: 1, catalogueVersion: 1, catalogueHash: 1, selectionVersion: 1, assignedAt: 1, baselineBasis: 1 },
      });
      if (!saved) return jsonError(404, "not_found", "Habitat proof unavailable.");
      assignment = {
        organismIdentity: birth.organismPda,
        organismNumber: birth.organismNumber,
        bornAt: birth.bornAt.toISOString(),
        assignedAt: saved.assignedAt.toISOString(),
        baselineBasis: saved.baselineBasis,
        catalogueDay: saved.catalogueVersion,
        catalogueHash: saved.catalogueHash,
        selectionVersion: saved.selectionVersion,
        poolId: saved.pool.id,
      };
    }

    const catalogue = await catalogues.findOne({ _id: `${config.scope}:${day ?? assignment?.catalogueDay}` }, QUERY_LIMIT);
    if (!catalogue) return jsonError(404, "not_found", "Catalogue unavailable.");
    if (catalogue.pools.length > MAX_CATALOGUE_POOLS) throw new Error("Catalogue proof exceeds row limit");
    const preimage = JSON.stringify(catalogueHashInput(catalogue));
    if (Buffer.byteLength(preimage) > MAX_PREIMAGE_BYTES) throw new Error("Catalogue proof exceeds byte limit");
    return jsonOk({
      catalogue: { hash: catalogue.hash, preimage },
      ...(assignment ? { assignment } : {}),
    });
  } catch {
    return jsonError(503, "server_misconfigured", "Habitat proof unavailable.");
  }
}
