import { ORGANISM_STATUS, OrganismIndexModel } from "../models/OrganismIndex";
import { HABITAT_FRESHNESS_MS } from "@spore/shared";
import { buildCatalogue } from "./catalogue";
import { createCoinGeckoClient } from "./coingecko";
import { assignHabitat, collections, duplicateKey, QUERY_LIMIT, type HabitatConfig } from "./store";

const POOL_BATCH = 50;
const BIRTH_BATCH = 24;

export async function maintainHabitats(config: HabitatConfig, key: string | undefined) {
  const { jobs, catalogues, pools } = collections();
  const now = new Date();
  const gate = new Date(now.getTime() + HABITAT_FRESHNESS_MS);
  let job;
  try {
    job = await jobs.findOneAndUpdate(
      { _id: config.scope, nextRunAt: { $lte: now } },
      { $set: { nextRunAt: gate } },
      { ...QUERY_LIMIT, upsert: true, returnDocument: "after" },
    );
  } catch (error) {
    if (duplicateKey(error)) return { ran: false };
    throw error;
  }
  if (!job) return { ran: false };

  const failures: string[] = [];
  const client = key ? createCoinGeckoClient(key) : null;
  let published = false;
  let observations = 0;
  let scanned = 0;
  if (client) {
    try {
      const dayKey = `${config.scope}:${now.toISOString().slice(0, 10)}`;
      if (!await catalogues.findOne({ _id: dayKey }, { ...QUERY_LIMIT, projection: { _id: 1 } })) {
        const { source, readings } = await client.discover();
        const catalogue = buildCatalogue(config.scope, new Date(), source, readings);
        try {
          await catalogues.insertOne(catalogue, QUERY_LIMIT);
          published = true;
        } catch (error) {
          if (!duplicateKey(error)) throw error;
        }
      }
    } catch {
      failures.push("catalogue");
    }

    try {
      const prefix = `${config.scope}:solana_`;
      const candidates = await pools.find({
        _id: { $gt: job.poolCursor ?? prefix, $lt: `${prefix}~` },
      }, QUERY_LIMIT).sort({ _id: 1 }).limit(POOL_BATCH + 1).toArray();
      const batch = candidates.slice(0, POOL_BATCH);
      if (batch.length) {
        const readings = await client.observe(batch.map(({ address }) => address));
        observations = readings.length;
        if (observations) {
          await pools.bulkWrite(readings.map(({ pool, observation }) => ({
            updateOne: {
              filter: {
                _id: `${config.scope}:${pool.id}`,
                $or: [{ latest: { $exists: false } }, { "latest.observedAt": { $lt: observation.observedAt } }],
              },
              update: { $set: { latest: observation } },
            },
          })), { ...QUERY_LIMIT, ordered: false });
        }
      }
      await jobs.updateOne({ _id: config.scope, nextRunAt: gate }, {
        $set: { poolCursor: candidates.length > POOL_BATCH ? batch.at(-1)!._id : null },
      }, QUERY_LIMIT);
    } catch {
      failures.push("observations");
    }
  } else {
    failures.push("provider_config");
  }

  try {
    const cursor = job.birthCursor;
    const births = await OrganismIndexModel.find({
      status: ORGANISM_STATUS.finalized,
      identityNamespaceProgramId: config.scope.split(":")[1],
      bornAt: { $gte: config.cutover },
      ...(cursor ? {
        $or: [
          { bornAt: { $gt: cursor.bornAt } },
          { bornAt: cursor.bornAt, _id: { $gt: cursor.id } },
        ],
      } : {}),
    })
      .select("_id organismPda organismNumber bornAt status coreAsset transactionSignature identityNamespaceProgramId")
      .sort({ bornAt: 1, _id: 1 }).limit(BIRTH_BATCH).setOptions(QUERY_LIMIT).lean();

    // Small batches keep recovery bounded even after an extended outage.
    for (let i = 0; i < births.length; i += 4) {
      const outcomes = await Promise.allSettled(births.slice(i, i + 4).map((birth) => assignHabitat(birth, config)));
      if (outcomes.some((outcome) => outcome.status === "rejected") && !failures.includes("assignment")) {
        failures.push("assignment");
      }
    }
    scanned = births.length;
    const last = births.at(-1);
    await jobs.updateOne({ _id: config.scope, nextRunAt: gate }, {
      $set: { birthCursor: scanned === BIRTH_BATCH && last ? { bornAt: last.bornAt, id: last._id } : null },
    }, QUERY_LIMIT);
  } catch {
    failures.push("reconciliation");
  }

  return { ran: true, published, observations, scanned, failures };
}
