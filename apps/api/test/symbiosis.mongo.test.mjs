import { createHash } from "node:crypto";
import { habitatObservationState } from "@spore/shared/habitat";
import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { Keypair } from "@solana/web3.js";
import { GET as getProof } from "../app/api/habitats/proof/route.ts";
import { GET as getHabitats } from "../app/api/habitats/route.ts";
import { GET as refreshHabitats } from "../app/api/internal/habitats/refresh/route.ts";
import { connectToDatabase } from "../src/db/mongoose.ts";
import { OrganismIndexModel, ORGANISM_STATUS } from "../src/models/OrganismIndex.ts";
import { buildCatalogue } from "../src/symbiosis/catalogue.ts";
import { maintainHabitats } from "../src/symbiosis/maintenance.ts";
import { assignHabitat, collections, habitatConfig, loadHabitats } from "../src/symbiosis/store.ts";

const port = process.env.SPORE_TEST_MONGO_PORT;
const address = (seed) => Keypair.fromSeed(new Uint8Array(32).fill(seed)).publicKey.toBase58();

test("local Mongo enforces catalogue and assignment invariants", { skip: !port }, async (t) => {
  assert.match(port, /^\d{2,5}$/);
  const now = new Date();
  const hour = 3_600_000;
  const time = (offset) => new Date(now.getTime() + offset * hour);
  const programId = address(40);
  process.env.SPORE_ENV = "devnet";
  process.env.SPORE_SOLANA_CLUSTER = "devnet";
  process.env.SPORE_PROGRAM_ID = programId;
  process.env.SPORE_HABITAT_CUTOVER = time(-12).toISOString();
  process.env.MONGODB_URI = `mongodb://127.0.0.1:${port}/spor_devnet_symbiosis_test_${process.pid}`;
  process.env.CRON_SECRET = "synthetic-fixture-cron-secret";
  const config = habitatConfig();
  await connectToDatabase();
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const db = collections();
  await db.catalogues.createIndex({ scope: 1, publishedAt: 1 });
  await OrganismIndexModel.init();

  const organism = (number, offset, status = ORGANISM_STATUS.finalized) => ({
    organismPda: address(number + 1),
    organismNumber: String(number),
    bornAt: time(offset),
    identityNamespaceProgramId: programId,
    status,
    coreAsset: address(number + 50),
    transactionSignature: "synthetic-local-mongo-test",
    genome: "53504f52450000005345454b45520000",
    sgtMint: address(number + 10),
    parentOrganismPda: number === 0 ? null : address(1),
    generation: number === 0 ? 0 : 1,
    ancestorNumbers: number === 0 ? [] : ["0"],
  });
  const origin = organism(0, -40);
  const legacy = organism(1, -13);
  const discovery = organism(2, -11);
  const prior = organism(3, -9);
  const unfinalized = organism(4, -1, ORGANISM_STATUS.pending);
  await OrganismIndexModel.collection.insertMany([origin, legacy, discovery, prior, unfinalized]);

  await assignHabitat(discovery, config);
  assert.deepEqual((await loadHabitats([discovery])).get(discovery.organismPda), { state: "pending" });
  const poolAddress = address(100);
  const pool = {
    pool: { id: `solana_${poolAddress}`, address: poolAddress, label: "Synthetic test / SOL", quote: "SOL" },
    observation: {
      observedAt: time(-10.01).toISOString(),
      poolAgeDays: 2,
      reserveUsd: 20_000,
      volume24hUsd: 3_000,
      transactions24h: 32,
      priceMovement24hPct: 11,
    },
  };
  const catalogue = buildCatalogue(config.scope, time(-10), "megafilter", [pool]);
  await db.catalogues.insertOne(catalogue);
  const conflicting = buildCatalogue(config.scope, time(-10), "new_pools", []);
  await assert.rejects(db.catalogues.insertOne(conflicting), { code: 11000 });

  await Promise.all([...Array(10)].flatMap(() => [
    assignHabitat(discovery, config), assignHabitat(prior, config),
    assignHabitat(legacy, config), assignHabitat(unfinalized, config),
  ]));
  let habitats = await loadHabitats([discovery, prior, legacy, unfinalized]);
  assert.equal(await db.assignments.countDocuments({}), 2);
  assert.equal(habitats.get(discovery.organismPda).baselineBasis, "discovery");
  assert.equal(habitats.get(prior.organismPda).baselineBasis, "prior_catalogue");
  assert.equal(habitats.get(prior.organismPda).catalogueHash, catalogue.hash);
  assert.equal(habitats.get(prior.organismPda).current, null);
  assert.equal(habitats.has(legacy.organismPda), false);
  assert.equal(habitats.has(unfinalized.organismPda), false);

  const publicUrl = "http://127.0.0.1/api/habitats";
  const internalUrl = "http://127.0.0.1/api/internal/habitats/refresh";
  const unauthenticated = await refreshHabitats(new Request(internalUrl));
  assert.equal(unauthenticated.status, 401);
  const before = await getHabitats(new Request(`${publicUrl}?specimen=4`));
  assert.equal(before.status, 404);
  const malformed = await getHabitats(new Request(`${publicUrl}?specimen=%3Cscript%3E`));
  assert.equal(malformed.status, 400);
  const publicDetails = await (await getHabitats(new Request(`${publicUrl}?specimen=3`))).json();
  assert.equal(publicDetails.chain, "devnet");
  assert.equal(publicDetails.selected.habitat.pool.id, pool.pool.id);
  assert.equal(publicDetails.selected.sgtMint, undefined);
  assert.equal(publicDetails.selected.transactionSignature, undefined);
  assert.equal(publicDetails.parent.number, "0");
  assert.equal(publicDetails.specimens.some((entry) => entry.number === "4"), false);

  const proofUrl = `${publicUrl}/proof`;
  const assignmentProof = await (await getProof(new Request(`${proofUrl}?specimen=3`))).json();
  const dayProof = await (await getProof(new Request(`${proofUrl}?day=${catalogue.day}`))).json();
  assert.deepEqual(assignmentProof.catalogue, dayProof.catalogue);
  const hash = createHash("sha256").update(dayProof.catalogue.preimage).digest("hex");
  assert.equal(hash, catalogue.hash);
  const [, scope, , , , rows] = JSON.parse(dayProof.catalogue.preimage);
  const proof = assignmentProof.assignment;
  const digest = createHash("sha256").update(JSON.stringify([
    proof.selectionVersion, scope, proof.organismIdentity, proof.organismNumber, hash,
  ])).digest("hex");
  assert.equal(rows[Number(BigInt(`0x${digest}`) % BigInt(rows.length))][0], proof.poolId);
  assert.equal(proof.sgtMint, undefined);
  assert.equal((await getProof(new Request(`${proofUrl}?specimen=4`))).status, 404);
  assert.equal((await getProof(new Request(`${proofUrl}?specimen=1`))).status, 404);
  assert.equal((await getProof(new Request(`${proofUrl}?day=2026-11-31`))).status, 400);
  assert.equal((await getProof(new Request(`${proofUrl}?day=${catalogue.day}&specimen=3`))).status, 400);

  // Fail closed on rate limiting. Reconciliation still runs and never performs a provider request for a birth.
  let calls = 0;
  const mockFetch = t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response(null, { status: 429, headers: { "Retry-After": "1200" } });
  });
  const results = await Promise.all([
    maintainHabitats(config, "synthetic-key"),
    maintainHabitats(config, "synthetic-key"),
  ]);
  assert.equal(results.filter((entry) => entry.ran).length, 1);
  assert.equal(calls, 1);
  assert.ok((await db.jobs.findOne({ _id: config.scope })).providerNotBefore > now);

  await db.jobs.updateOne({ _id: config.scope }, { $set: { nextRunAt: time(-1), providerNotBefore: time(-1) } });
  mockFetch.mock.mockImplementation(async (url) => {
    const data = new URL(url).pathname.includes("/multi/") ? [{
      id: pool.pool.id,
      type: "pool",
      attributes: {
        address: poolAddress, name: pool.pool.label, pool_created_at: time(-27).toISOString(),
        reserve_in_usd: "34000", volume_usd: { h24: "4200" },
      },
      relationships: {
        base_token: { data: { type: "token", id: `solana_${address(101)}` } },
        quote_token: { data: { type: "token", id: "solana_So11111111111111111111111111111111111111112" } },
      },
    }] : [];
    return Response.json({ data });
  });
  const recovered = await maintainHabitats(config, "synthetic-key");
  assert.deepEqual(recovered.failures, []);
  assert.equal(recovered.observations, 1);
  habitats = await loadHabitats([prior]);
  assert.equal(habitats.get(prior.organismPda).current.reserveUsd, 34_000);
  assert.equal(habitats.get(prior.organismPda).baseline.reserveUsd, 20_000);
  assert.equal((await db.catalogues.findOne({ _id: catalogue._id })).hash, catalogue.hash);

  const recoveryConfig = { ...config, scope: `devnet:${address(102)}` };
  mockFetch.mock.mockImplementation(async () => Response.json({ data: [{}] }));
  const broken = await maintainHabitats(recoveryConfig, "synthetic-key");
  assert.ok(broken.failures.includes("catalogue_schema"));
  assert.equal(await db.catalogues.countDocuments({ scope: recoveryConfig.scope }), 0);
  await db.jobs.updateOne({ _id: recoveryConfig.scope }, { $set: { nextRunAt: time(-1) } });
  mockFetch.mock.mockImplementation(async () => Response.json({ data: [] }));
  const empty = await maintainHabitats(recoveryConfig, "synthetic-key");
  assert.equal(empty.published, true);
  assert.equal((await db.catalogues.findOne({ scope: recoveryConfig.scope })).pools.length, 0);


  // Start with a finalized fixture birth and drive discovery through the same
  // maintenance entry point that production uses. CoinGecko responses are synthetic.
  const lifecycleProgram = address(103);
  const lifecycleConfig = { ...config, scope: `devnet:${lifecycleProgram}` };
  const newborn = { ...organism(10, -0.03), identityNamespaceProgramId: lifecycleProgram };
  await OrganismIndexModel.collection.insertOne(newborn);
  process.env.SPORE_PROGRAM_ID = lifecycleProgram;
  const readHabitat = async () => (await loadHabitats([newborn])).get(newborn.organismPda);
  const releaseGate = () => db.jobs.updateOne({ _id: lifecycleConfig.scope }, { $set: { nextRunAt: time(-1) } });
  assert.deepEqual(await readHabitat(), { state: "pending" });

  let phase = "discover";
  mockFetch.mock.mockImplementation(async (url) => {
    const path = new URL(url).pathname;
    if (phase === "outage") return new Response(null, { status: 503 });
    assert.equal(path.includes("/multi/"), phase !== "discover");
    return Response.json({ data: [{
      id: pool.pool.id,
      type: "pool",
      attributes: {
        address: poolAddress,
        name: "Synthetic lifecycle / SOL",
        pool_created_at: time(-27).toISOString(),
        reserve_in_usd: phase === "recover" ? "74000" : "34000",
        volume_usd: { h24: "4200" },
        transactions: { h24: { buys: 61, sells: 14 } },
        price_change_percentage: { h24: "8" },
      },
      relationships: {
        base_token: { data: { type: "token", id: `solana_${address(101)}` } },
        quote_token: { data: { type: "token", id: "solana_So11111111111111111111111111111111111111112" } },
      },
    }] });
  });
  const first = await maintainHabitats(lifecycleConfig, "synthetic-key");
  assert.equal(first.published, true);
  assert.deepEqual(first.failures, []);
  const assigned = await readHabitat();
  assert.equal(assigned.state, "assigned");
  assert.equal(assigned.baselineBasis, "discovery");
  assert.equal(assigned.current, null);

  phase = "refresh";
  await releaseGate();
  assert.equal((await maintainHabitats(lifecycleConfig, "synthetic-key")).observations, 1);
  const fresh = await readHabitat();
  assert.equal(fresh.current.reserveUsd, 34_000);

  phase = "outage";
  await releaseGate();
  assert.deepEqual((await maintainHabitats(lifecycleConfig, "synthetic-key")).failures, ["observations"]);
  assert.deepEqual(await readHabitat(), fresh);
  assert.equal(habitatObservationState(fresh.current, Date.parse(fresh.current.observedAt) + 600_000), "stale");

  phase = "recover";
  await releaseGate();
  assert.equal((await maintainHabitats(lifecycleConfig, "synthetic-key")).observations, 1);
  const recoveredBirth = await readHabitat();
  assert.equal(recoveredBirth.current.reserveUsd, 74_000);
  assert.deepEqual(recoveredBirth.baseline, assigned.baseline);
  assert.equal(recoveredBirth.catalogueHash, assigned.catalogueHash);
  assert.equal(recoveredBirth.assignedAt, assigned.assignedAt);
  assert.equal(recoveredBirth.pool.id, assigned.pool.id);
  assert.equal(await db.catalogues.countDocuments({ scope: lifecycleConfig.scope }), 1);
});
