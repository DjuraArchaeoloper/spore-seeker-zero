import { ORGANISM_STATUS, OrganismIndexModel } from "../models/OrganismIndex";
import { habitatUtcDay, nextHabitatRun } from "./timing";
import { buildCatalogue } from "./catalogue";
import { CoinGeckoRateLimit, CoinGeckoSchemaError, createCoinGeckoClient } from "./coingecko";
import { assignHabitat, collections, duplicateKey, QUERY_LIMIT, type HabitatConfig } from "./store";

const POOL_BATCH = 50;
const BIRTH_BATCH = 24;

export async function maintainHabitats(config: HabitatConfig, key: string | undefined) {
  const { jobs, catalogues, pools } = collections();
  const now = new Date();
  const gate = nextHabitatRun(now);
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
  let providerAvailable = client !== null && (!job.providerNotBefore || job.providerNotBefore <= now);
  async function deferProvider(error: unknown) {
    if (!(error instanceof CoinGeckoRateLimit)) return;
    providerAvailable = false;
    await jobs.updateOne({ _id: config.scope, nextRunAt: gate }, {
      $max: { providerNotBefore: error.retryAt },
    }, QUERY_LIMIT);
  }

  if (client && providerAvailable) {
    try {
      const day = habitatUtcDay(now);
      const dayKey = `${config.scope}:${day}`;
      if (!await catalogues.findOne({ _id: dayKey }, { ...QUERY_LIMIT, projection: { _id: 1 } })) {
        const { source, readings } = await client.discover();
        const publishedAt = new Date();
        if (habitatUtcDay(publishedAt) === day) {
          const catalogue = buildCatalogue(config.scope, publishedAt, source, readings);
          try {
            await catalogues.insertOne(catalogue, QUERY_LIMIT);
            published = true;
          } catch (error) {
            if (!duplicateKey(error)) throw error;
          }
        }
      }
    } catch (error) {
      failures.push(error instanceof CoinGeckoSchemaError ? "catalogue_schema" : "catalogue");
      await deferProvider(error).catch(() => failures.push("backoff_write"));
    }
  }

  if (client && providerAvailable) {
    try {
      const prefix = `${config.scope}:solana_`;
      const candidates = await pools.find({
        _id: { $gt: job.poolCursor ?? prefix, $lt: `${prefix}~` },
      }, QUERY_LIMIT).sort({ _id: 1 }).limit(POOL_BATCH + 1).toArray();
      const batch = candidates.slice(0, POOL_BATCH);
      if (batch.length) {
        const { readings } = await client.observe(batch.map(({ address }) => address));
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
    } catch (error) {
      failures.push(error instanceof CoinGeckoSchemaError ? "observations_schema" : "observations");
      await deferProvider(error).catch(() => failures.push("backoff_write"));
    }
  }
  if (!client) failures.push("provider_config");
  else if (!providerAvailable) failures.push("provider_backoff");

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
    for (let i = 0; i < births.length && Date.now() - now.getTime() < 35_000; i += 4) {
      const outcomes = await Promise.allSettled(births.slice(i, i + 4).map((birth) => assignHabitat(birth, config)));
      scanned += outcomes.length;
      if (outcomes.some((outcome) => outcome.status === "rejected") && !failures.includes("assignment")) {
        failures.push("assignment");
      }
    }
    const last = births[scanned - 1];
    await jobs.updateOne({ _id: config.scope, nextRunAt: gate }, {
      $set: { birthCursor: last && (scanned === BIRTH_BATCH || scanned < births.length)
        ? { bornAt: last.bornAt, id: last._id } : scanned === 0 && births.length ? cursor : null },
    }, QUERY_LIMIT);
  } catch {
    failures.push("reconciliation");
  }

  return { ran: true, published, observations, scanned, failures };
}
