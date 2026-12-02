import mongoose from "mongoose";
import { after } from "next/server";
import type { HabitatObservation, OrganismHabitat } from "@spore/shared";
import { connectToDatabase } from "../db/mongoose";
import { getSolanaCluster, getSporeProgramId } from "../env";
import { ORGANISM_STATUS, type OrganismIndex } from "../models/OrganismIndex";
import { SELECTION_VERSION, selectPool, type Catalogue } from "./catalogue";
import { DAY_MS, type PoolReading } from "./coingecko";

export type HabitatConfig = { scope: string; cutover: Date };
export type HabitatBirth = Pick<OrganismIndex,
  "organismPda" | "organismNumber" | "bornAt" | "status" | "coreAsset" | "transactionSignature" |
  "identityNamespaceProgramId"
>;

type Assignment = {
  _id: string;
  assignedAt: Date;
  pool: PoolReading["pool"];
  baseline: HabitatObservation;
  baselineBasis: "prior_catalogue" | "discovery";
  catalogueVersion: string;
  catalogueHash: string;
  selectionVersion: typeof SELECTION_VERSION;
};

type TrackedPool = {
  _id: string;
  address: string;
  latest?: HabitatObservation;
};

type Job = {
  _id: string;
  nextRunAt: Date;
  birthCursor?: { bornAt: Date; id: mongoose.Types.ObjectId } | null;
  poolCursor?: string | null;
};

export const QUERY_LIMIT = { maxTimeMS: 1_500, timeoutMS: 2_500 } as const;

export function habitatConfig(): HabitatConfig | null {
  const raw = process.env.SPORE_HABITAT_CUTOVER?.trim();
  if (!raw) return null;
  const cutover = new Date(raw);
  if (!Number.isFinite(cutover.getTime()) || cutover.toISOString() !== raw) {
    throw new Error("SPORE_HABITAT_CUTOVER requires canonical UTC ISO format.");
  }
  return { scope: `${getSolanaCluster()}:${getSporeProgramId()}`, cutover };
}

export function collections() {
  const db = mongoose.connection.db;
  if (!db) throw new Error("Database unavailable");
  return {
    catalogues: db.collection<Catalogue>("habitat_catalogues"),
    assignments: db.collection<Assignment>("habitat_assignments"),
    pools: db.collection<TrackedPool>("habitat_observations"),
    jobs: db.collection<Job>("habitat_jobs"),
  };
}

export function eligibleBirth(birth: HabitatBirth, cutover: Date) {
  return birth.status === ORGANISM_STATUS.finalized && birth.organismNumber !== "0" &&
    !!birth.coreAsset && !!birth.transactionSignature && birth.bornAt >= cutover;
}

export function duplicateKey(error: unknown) {
  return error instanceof mongoose.mongo.MongoServerError && error.code === 11000;
}

export async function assignHabitat(birth: HabitatBirth, config: HabitatConfig) {
  if (!eligibleBirth(birth, config.cutover)) return;
  if (config.scope.split(":")[1] !== birth.identityNamespaceProgramId) return;

  const { catalogues, assignments, pools } = collections();
  const _id = `${config.scope}:${birth.organismPda}`;
  if (await assignments.findOne({ _id }, { ...QUERY_LIMIT, projection: { _id: 1 } })) return;

  const eligible = { scope: config.scope, "pools.0": { $exists: true } };
  const prior = await catalogues.findOne({
    ...eligible,
    publishedAt: { $gte: new Date(Math.max(config.cutover.getTime(), birth.bornAt.getTime() - DAY_MS)), $lte: birth.bornAt },
  }, { ...QUERY_LIMIT, sort: { publishedAt: -1 } });
  const catalogue = prior ?? await catalogues.findOne({
    ...eligible, publishedAt: { $gt: birth.bornAt },
  }, { ...QUERY_LIMIT, sort: { publishedAt: 1 } });
  if (!catalogue) return;

  const selected = selectPool(catalogue, birth.organismPda, birth.organismNumber);
  if (!selected) return;
  try {
    await pools.updateOne(
      { _id: `${config.scope}:${selected.pool.id}` },
      { $setOnInsert: { address: selected.pool.address } },
      { ...QUERY_LIMIT, upsert: true },
    );
  } catch (error) {
    if (!duplicateKey(error)) throw error;
  }

  try {
    await assignments.insertOne({
      _id,
      pool: selected.pool,
      baseline: selected.observation,
      baselineBasis: prior ? "prior_catalogue" : "discovery",
      catalogueVersion: catalogue.day,
      catalogueHash: catalogue.hash,
      selectionVersion: SELECTION_VERSION,
      assignedAt: new Date(),
    }, QUERY_LIMIT);
  } catch (error) {
    if (!duplicateKey(error)) throw error;
  }
}

/** Schedule only after authoritative indexing or finalization. Periodic reconciliation covers interruptions. */
export function scheduleHabitats(births: HabitatBirth[]) {
  if (!births.length || !process.env.SPORE_HABITAT_CUTOVER) return;
  try {
    after(async () => {
      try {
        const config = habitatConfig();
        if (!config) return;
        await connectToDatabase();
        for (let i = 0; i < births.length; i += 4) {
          const results = await Promise.allSettled(births.slice(i, i + 4).map((birth) => assignHabitat(birth, config)));
          if (results.some((result) => result.status === "rejected")) {
            console.error("SPØR habitat assignment deferred");
          }
        }
      } catch {
        console.error("SPØR habitat assignment deferred");
      }
    });
  } catch {
    // Non-request tools have no Next.js after context. Reconciliation covers those births too.
  }
}

export async function loadHabitats(births: HabitatBirth[]) {
  const result = new Map<string, OrganismHabitat>();
  let eligible: HabitatBirth[] = [];
  try {
    const config = habitatConfig();
    if (!config) return result;
    eligible = births.filter((birth) => eligibleBirth(birth, config.cutover) &&
      birth.identityNamespaceProgramId === config.scope.split(":")[1]).slice(0, 64);
    if (!eligible.length) return result;

    const { assignments, pools } = collections();
    const keys = new Map(eligible.map(({ organismPda }) => [`${config.scope}:${organismPda}`, organismPda]));
    const records = await assignments.find({ _id: { $in: [...keys.keys()] } }, QUERY_LIMIT).toArray();
    const observations = await pools.find({
      _id: { $in: [...new Set(records.map(({ pool }) => `${config.scope}:${pool.id}`))] },
    }, QUERY_LIMIT).toArray();
    const latest = new Map(observations.map((row) => [row._id, row.latest]));

    for (const birth of eligible) result.set(birth.organismPda, { state: "pending" });
    for (const record of records) {
      const organismPda = keys.get(record._id);
      if (!organismPda) continue;
      result.set(organismPda, {
        state: "assigned",
        pool: record.pool,
        catalogueVersion: record.catalogueVersion,
        catalogueHash: record.catalogueHash,
        selectionVersion: record.selectionVersion,
        assignedAt: record.assignedAt.toISOString(),
        baselineBasis: record.baselineBasis,
        baseline: record.baseline,
        current: latest.get(`${config.scope}:${record.pool.id}`) ?? null,
      });
    }
  } catch {
    for (const birth of eligible) result.set(birth.organismPda, { state: "unavailable" });
    console.error("SPØR habitat read unavailable");
  }
  return result;
}

export async function observedHabitatCount() {
  try {
    const config = habitatConfig();
    if (!config) return undefined;
    const prefix = `${config.scope}:solana_`;
    const count = await collections().pools.countDocuments({
      _id: { $gte: prefix, $lt: `${prefix}~` },
      latest: { $exists: true },
    }, { ...QUERY_LIMIT, limit: 1001 });
    return { count: Math.min(count, 1000), capped: count > 1000 };
  } catch {
    return undefined;
  }
}
