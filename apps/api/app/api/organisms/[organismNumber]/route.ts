import { connectToDatabase } from "../../../../src/db/mongoose";
import { rateLimit } from "../../../../src/http/rateLimit";
import { jsonError, jsonOk } from "../../../../src/http/responses";
import { OrganismIndexModel } from "../../../../src/models/OrganismIndex";
import { normalizeOrganismNumber } from "../../../../src/organisms/identifiers";
import {
  publicOrganismFilter,
  toPublicOrganism
} from "../../../../src/organisms/responses";

import { loadHabitats } from "../../../../src/symbiosis/store";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    organismNumber: string;
  }>;
};

export async function GET(request: Request, context: RouteContext) {
  const limited = rateLimit(request, { keyPrefix: "organism:public", limit: 90, windowMs: 60_000 });
  if (limited) return limited;
  try {
    await connectToDatabase();

    const { organismNumber } = await context.params;
    const normalizedNumber = normalizeOrganismNumber(organismNumber);

    if (!normalizedNumber) {
      return jsonError(400, "bad_request", "Invalid organism number.");
    }

    const organism = await OrganismIndexModel.findOne({
      organismNumber: normalizedNumber,
      ...publicOrganismFilter
    }).lean();

    if (!organism) {
      return jsonError(404, "not_found", "Organism not found.");
    }

    const ancestors = await loadAncestors(organism.ancestorNumbers);
    const parent = organism.parentOrganismPda
      ? ancestors.find((ancestor) => ancestor.organismPda === organism.parentOrganismPda) ?? null
      : null;
    const [directChildren, totalDescendants, deepestDescendant] = await Promise.all([
      OrganismIndexModel.find({
        parentOrganismPda: organism.organismPda,
        ...publicOrganismFilter
      })
        .sort({ bornAt: 1 })
        .lean(),
      OrganismIndexModel.countDocuments({
        ancestorNumbers: organism.organismNumber,
        ...publicOrganismFilter
      }),
      OrganismIndexModel.findOne({
        ancestorNumbers: organism.organismNumber,
        ...publicOrganismFilter
      })
        .sort({ generation: -1 })
        .select({ generation: 1 })
        .lean()
    ]);
    const deepestDescendantGeneration = Math.max(
      organism.generation,
      deepestDescendant?.generation ?? organism.generation
    );

    const habitats = await loadHabitats([organism, ...directChildren.slice(0, 32), ...ancestors.slice(-31).reverse()]);

    return jsonOk({
      organism: toPublicOrganism(organism, parent, habitats.get(organism.organismPda)),
      ancestors: ancestors.map((ancestor, index) =>
        toPublicOrganism(ancestor, index === 0 ? null : ancestors[index - 1], habitats.get(ancestor.organismPda))
      ),
      directChildren: directChildren.map((child) => toPublicOrganism(child, organism, habitats.get(child.organismPda))),
      totalDescendants,
      directChildrenCount: directChildren.length,
      deepestDescendantGeneration
    });
  } catch {
    return jsonError(503, "server_misconfigured", "Organism lookup is unavailable.");
  }
}

async function loadAncestors(ancestorNumbers: string[]) {
  if (ancestorNumbers.length === 0) {
    return [];
  }

  const ancestors = await OrganismIndexModel.find({
    organismNumber: {
      $in: ancestorNumbers
    },
    ...publicOrganismFilter
  }).lean();
  const byNumber = new Map(ancestors.map((ancestor) => [ancestor.organismNumber, ancestor]));

  return ancestorNumbers
    .map((organismNumber) => byNumber.get(organismNumber))
    .filter(isDefined);
}

function isDefined<T>(value: T | undefined): value is T {
  return value !== undefined;
}
