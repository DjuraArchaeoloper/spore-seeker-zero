import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient, type Client, type InStatement, type InValue, type ResultSet } from "@libsql/client";
import type { HabitatObservation } from "@spore/shared/habitat";
import type {
  CatalogueSpecies, CollectionItem, Discovery, Evolution, Finding, Habitat, Historical, Reading, Signal, Survey,
} from "../ecosystem.ts";
import { HABITAT_IDS } from "../ecosystem.ts";
import { DAY, FRESH_FOR, POINTS, SANCTUARY_LIMIT, WEEK, readingStatus, significantChange, weekKey, weekStart,
  type BoardEntry, type CollectionWatch, type Sanctuary, type WeeklyRoute, type WeeklyTarget } from "../living.ts";
import { expeditionDay, expeditionHabitat, type Catch, type DailyExpedition, type Progress } from "../play.ts";
import { providerText, surveySignal } from "../field.ts";
import type { Species } from "../species.ts";

export const SURVEY_TTL = FRESH_FOR;
export const SURVEY_MAX_AGE = DAY;
/** CoinGecko API Terms s.6.1: cached data is refreshed at least every 24 h. Market data older than this is never shown. */
export const MARKET_DATA_MAX_AGE = DAY;
/** Raw readings are kept only as long as the "changes since you caught it" comparison needs them. */
export const OBSERVATION_RETENTION = WEEK;
export const SESSION_SECONDS = 30 * 24 * 3600;
export const MOBILE_TOKEN_SECONDS = 90 * 24 * 3600;
/** A grant lives long enough to play the hold-to-catch, and no longer. */
export const GRANT_LIFETIME = 5 * 60_000;
/** The hold-to-catch takes longer than this; a capture that arrives sooner did not play it. */
export const GRANT_MIN_HOLD = 900;

type Actor = { id: string; handle: string | null; invite: string };
type Credential = { id: string; password: string };
type RegistryRow = { data: string; registered_at: number; observation: string | null };
type DiscoveryRow = { mint: string; handle: string | null; habitat: Habitat; discovered_at: number; first: number };
type CollectionRow = RegistryRow & { collected_at: number; first: number };
type TrailRow = DiscoveryRow & { name: string };
type SurveyRow = { observed_at: number; signals: string };
type DailyRow = { day: string; habitat: Habitat; surveyed_at: string; signals: string };
type Row = Record<string, InValue>;
/** Anything that can run a statement: the client itself or an open write transaction. */
type Exec = { execute(statement: InStatement): Promise<ResultSet> };

export const SCHEMA_VERSION = 3;
/** Sign-in challenges and switch tickets live this long (SIWS expiry). */
export const CHALLENGE_LIFETIME = 5 * 60_000;
/** Seeker perks (SGT ownership, SPØR companion) are re-checked at most once a day. */
export const PERK_TTL = DAY;
export const DATABASE_APPLICATION_ID = 0x53505744;
type Metric = "first_captures" | "returning_explorers" | "species_shares" | "sanctuary_shares" | "spore_shares";

/** Provider ceilings. Defaults stay conservative; operators raise them per plan through the environment. */
export const PROVIDER_CEILING = { minute: 500, day: 16_000 };
function configuredLimit(value: string | undefined, fallback: number, ceiling: number) {
  return /^\d+$/.test(value ?? "") ? Math.min(ceiling, Math.max(1, Number(value))) : fallback;
}

const iso = (date: number) => new Date(date).toISOString();
const random = () => randomBytes(24).toString("base64url");
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const tokenPattern = /^[A-Za-z0-9_-]{32}$/;
/** libsql closes native handles lazily on Windows; temporary folders are removed when possible. */
function removeQuietly(folder: string) {
  try { rmSync(folder, { recursive: true, force: true }); } catch { /* left for the OS temp cleaner */ }
}
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

export class StoreError extends Error {
  readonly code: "unavailable" | "undiscovered" | "handle" | "session" | "sanctuary" | "grant" | "early" | "challenge" | "wallet";

  constructor(code: StoreError["code"]) {
    super(code);
    this.code = code;
  }
}

function plain(result: ResultSet): Row[] {
  return result.rows.map((row) => Object.fromEntries(result.columns.map((column, index) => [column, row[index]])));
}
async function all<T = Row>(x: Exec, sql: string, ...args: InValue[]): Promise<T[]> {
  return plain(await x.execute({ sql, args })) as T[];
}
async function one<T = Row>(x: Exec, sql: string, ...args: InValue[]): Promise<T | undefined> {
  return (await all<T>(x, sql, ...args))[0];
}
async function run(x: Exec, sql: string, ...args: InValue[]) {
  return (await x.execute({ sql, args })).rowsAffected;
}
async function count(x: Exec, sql: string, ...args: InValue[]) {
  return Number((await one<{ n: number }>(x, sql, ...args))?.n ?? 0);
}

function busy(error: unknown) {
  const text = `${(error as { code?: string })?.code ?? ""} ${(error as Error)?.message ?? ""}`;
  return /SQLITE_BUSY|database is locked|SQLITE_LOCKED/i.test(text);
}

function discovery(row: DiscoveryRow): Discovery {
  return { mint: row.mint, handle: row.handle, habitat: row.habitat, discoveredAt: iso(row.discovered_at), first: Boolean(row.first) };
}

function specimen(row: RegistryRow): CatalogueSpecies {
  const observation = row.observation ? JSON.parse(row.observation) as HabitatObservation : null;
  const source = JSON.parse(row.data) as Species;
  const base = { ...source, name: providerText(source.name, 100) || source.mint,
    symbol: providerText(source.symbol, 24) || "â€”" };
  return {
    species: observation ? {
      ...base, observedAt: observation.observedAt, swaps24h: observation.transactions24h,
      liquidityUsd: observation.reserveUsd ?? base.liquidityUsd,
    } : base,
    observation,
    registeredAt: iso(row.registered_at),
  };
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS explorers (
    id TEXT PRIMARY KEY, handle TEXT UNIQUE, password TEXT,
    invite TEXT NOT NULL UNIQUE, invited_by TEXT REFERENCES explorers(id)
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS explorers_lineage ON explorers(invited_by)",
  `CREATE TABLE IF NOT EXISTS sessions (
    hash TEXT PRIMARY KEY, explorer_id TEXT NOT NULL REFERENCES explorers(id), expires_at INTEGER NOT NULL
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS sessions_explorer ON sessions(explorer_id)",
  "CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at)",
  `CREATE TABLE IF NOT EXISTS registry (
    mint TEXT PRIMARY KEY, pool TEXT NOT NULL, data TEXT NOT NULL, registered_at INTEGER NOT NULL,
    current_observation TEXT, current_at INTEGER, historical TEXT, historical_at INTEGER
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS directory_order ON registry(registered_at DESC, mint)",
  `CREATE TABLE IF NOT EXISTS surveys (
    habitat TEXT PRIMARY KEY, observed_at INTEGER NOT NULL, signals TEXT NOT NULL
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS observations (
    mint TEXT NOT NULL REFERENCES registry(mint), observed_at INTEGER NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY (mint, observed_at)
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS discoveries (
    mint TEXT NOT NULL REFERENCES registry(mint), explorer_id TEXT NOT NULL REFERENCES explorers(id),
    habitat TEXT NOT NULL, discovered_at INTEGER NOT NULL, PRIMARY KEY (mint, explorer_id)
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS explorer_discoveries ON discoveries(explorer_id)",
  "CREATE INDEX IF NOT EXISTS discovery_history ON discoveries(mint, discovered_at DESC)",
  `CREATE TABLE IF NOT EXISTS first_discoveries (
    mint TEXT PRIMARY KEY, explorer_id TEXT NOT NULL, FOREIGN KEY (mint, explorer_id) REFERENCES discoveries(mint, explorer_id)
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS collections (
    explorer_id TEXT NOT NULL, mint TEXT NOT NULL, collected_at INTEGER NOT NULL,
    PRIMARY KEY (explorer_id, mint), FOREIGN KEY (mint, explorer_id) REFERENCES discoveries(mint, explorer_id)
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS daily_expeditions (
    day TEXT PRIMARY KEY, habitat TEXT NOT NULL, surveyed_at TEXT NOT NULL, signals TEXT NOT NULL
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS daily_captures (
    day TEXT NOT NULL REFERENCES daily_expeditions(day), explorer_id TEXT NOT NULL,
    mint TEXT NOT NULL, PRIMARY KEY (day, explorer_id, mint),
    FOREIGN KEY (explorer_id, mint) REFERENCES collections(explorer_id, mint)
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS daily_captures_explorer ON daily_captures(explorer_id, day)",
  `CREATE TABLE IF NOT EXISTS habitat_captures (
    explorer_id TEXT NOT NULL, mint TEXT NOT NULL, habitat TEXT NOT NULL,
    PRIMARY KEY (explorer_id, mint, habitat),
    FOREIGN KEY (explorer_id, mint) REFERENCES collections(explorer_id, mint)
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS weekly_routes (
    week TEXT PRIMARY KEY, starts_at INTEGER NOT NULL, targets TEXT NOT NULL
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS weekly_captures (
    week TEXT NOT NULL REFERENCES weekly_routes(week), explorer_id TEXT NOT NULL,
    mint TEXT NOT NULL, PRIMARY KEY (week, explorer_id, mint),
    FOREIGN KEY (explorer_id, mint) REFERENCES collections(explorer_id, mint)
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS weekly_captures_explorer ON weekly_captures(explorer_id, week)",
  `CREATE TABLE IF NOT EXISTS sanctuaries (
    explorer_id TEXT PRIMARY KEY REFERENCES explorers(id), habitat TEXT NOT NULL,
    published INTEGER NOT NULL DEFAULT 0
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS sanctuary_residents (
    explorer_id TEXT NOT NULL REFERENCES sanctuaries(explorer_id), mint TEXT NOT NULL,
    slot INTEGER NOT NULL CHECK (slot >= 0 AND slot < ${SANCTUARY_LIMIT}),
    PRIMARY KEY (explorer_id, mint), UNIQUE (explorer_id, slot),
    FOREIGN KEY (explorer_id, mint) REFERENCES collections(explorer_id, mint)
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS collections_explorer_date ON collections(explorer_id, collected_at DESC, mint)",
  `CREATE TABLE IF NOT EXISTS allowances (
    bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS allowance_expiry ON allowances(expires_at)",
  `CREATE TABLE IF NOT EXISTS provider_jobs (
    job TEXT PRIMARY KEY, available_at INTEGER NOT NULL
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS provider_expiry ON provider_jobs(available_at)",
  `CREATE TABLE IF NOT EXISTS policy_acceptance (
    explorer_id TEXT PRIMARY KEY REFERENCES explorers(id), version TEXT NOT NULL, accepted_at INTEGER NOT NULL
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS daily_metrics (
    day TEXT NOT NULL, event TEXT NOT NULL, count INTEGER NOT NULL,
    PRIMARY KEY (day, event)
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS daily_metric_events (
    day TEXT NOT NULL, event TEXT NOT NULL, explorer_id TEXT NOT NULL REFERENCES explorers(id),
    PRIMARY KEY (day, event, explorer_id)
  ) STRICT`,
  // Schema 2: native clients. Bearer tokens are separate from browser sessions so neither can stand in for the other.
  `CREATE TABLE IF NOT EXISTS wild_meta (
    key TEXT PRIMARY KEY, value TEXT NOT NULL
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS mobile_tokens (
    hash TEXT PRIMARY KEY, explorer_id TEXT NOT NULL REFERENCES explorers(id),
    created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS mobile_tokens_explorer ON mobile_tokens(explorer_id)",
  "CREATE INDEX IF NOT EXISTS mobile_tokens_expiry ON mobile_tokens(expires_at)",
  `CREATE TABLE IF NOT EXISTS encounter_grants (
    hash TEXT PRIMARY KEY, explorer_id TEXT NOT NULL REFERENCES explorers(id),
    habitat TEXT NOT NULL, mint TEXT NOT NULL, issued_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL, consumed_at INTEGER
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS encounter_grants_expiry ON encounter_grants(expires_at)",
  // Schema 3: scan encounters, favourites, wallet-saved collections, Seeker perks.
  `CREATE TABLE IF NOT EXISTS grant_sources (
    hash TEXT PRIMARY KEY REFERENCES encounter_grants(hash), source TEXT NOT NULL CHECK (source IN ('world', 'scan'))
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS scan_cache (
    mint TEXT PRIMARY KEY, result TEXT NOT NULL, resolved_at INTEGER NOT NULL
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS favorites (
    explorer_id TEXT NOT NULL, mint TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (explorer_id, mint),
    FOREIGN KEY (explorer_id, mint) REFERENCES collections(explorer_id, mint)
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS explorer_wallets (
    wallet TEXT PRIMARY KEY, explorer_id TEXT NOT NULL UNIQUE REFERENCES explorers(id), linked_at INTEGER NOT NULL
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS auth_challenges (
    hash TEXT PRIMARY KEY, explorer_id TEXT NOT NULL REFERENCES explorers(id), purpose TEXT NOT NULL CHECK (purpose IN ('link', 'unlink')),
    payload TEXT NOT NULL, issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, consumed_at INTEGER
  ) STRICT`,
  "CREATE INDEX IF NOT EXISTS auth_challenges_expiry ON auth_challenges(expires_at)",
  `CREATE TABLE IF NOT EXISTS switch_tickets (
    hash TEXT PRIMARY KEY, from_explorer TEXT NOT NULL REFERENCES explorers(id), wallet TEXT NOT NULL REFERENCES explorer_wallets(wallet),
    expires_at INTEGER NOT NULL, consumed_at INTEGER
  ) STRICT`,
  `CREATE TABLE IF NOT EXISTS wallet_perks (
    wallet TEXT PRIMARY KEY, sgt_mint TEXT, sgt_checked_at INTEGER, companion TEXT, companion_checked_at INTEGER
  ) STRICT`,
  // Run 3: a world first sealed on Solana devnet as a Memo transaction (lib/server/seal.ts). One row per species.
  `CREATE TABLE IF NOT EXISTS world_first_seals (
    mint TEXT PRIMARY KEY REFERENCES first_discoveries(mint), explorer_id TEXT NOT NULL REFERENCES explorers(id),
    wallet TEXT NOT NULL, memo TEXT NOT NULL, message TEXT NOT NULL, prepared_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('prepared', 'submitted', 'sealed')), signature TEXT, sealed_at INTEGER
  ) STRICT`,
];
/** Tables added after schema 3 without a version bump, so a deployment still on 3 keeps opening the shared database. */
const ADDITIVE_TABLES = ["world_first_seals"];

/** Resolves a store location: libsql/https URLs, file: URLs, a plain path, or ":memory:". */
function locate(target: string) {
  if (target === ":memory:") {
    // An in-memory libsql database is a single connection, which cannot model concurrent instances.
    // Tests get a private temporary file instead, removed on close.
    const folder = join(tmpdir(), `wild-memory-${random()}`);
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    return { url: pathToFileURL(join(folder, "wild.db")).href, local: true, cleanup: folder };
  }
  if (/^(libsql|https?|wss?):/.test(target)) return { url: target, local: false, cleanup: null };
  const path = target.startsWith("file://") ? fileURLToPath(target) : target.startsWith("file:") ? target.slice(5) : target;
  const absolute = isAbsolute(path) ? path : resolve(/* turbopackIgnore: true */ process.cwd(), path);
  mkdirSync(dirname(absolute), { recursive: true, mode: 0o700 });
  return { url: pathToFileURL(absolute).href, local: true, cleanup: null };
}

async function migrate(db: Client, local: boolean) {
  const tables = new Set((await all<{ name: string }>(db,
    "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_litestream%' AND name NOT LIKE 'libsql_%'"))
    .map(({ name }) => name));
  let pragmaVersion = 0;
  let application = 0;
  if (local) {
    pragmaVersion = Number((await one<{ user_version: number }>(db, "PRAGMA user_version"))?.user_version ?? 0);
    application = Number((await one<{ application_id: number }>(db, "PRAGMA application_id"))?.application_id ?? 0);
  }
  const metaVersion = tables.has("wild_meta")
    ? Number((await one<{ value: string }>(db, "SELECT value FROM wild_meta WHERE key = 'schema_version'"))?.value ?? 0) : 0;
  const version = Math.max(pragmaVersion, metaVersion, tables.has("explorers") ? 1 : 0);
  if (version > SCHEMA_VERSION || (application && application !== DATABASE_APPLICATION_ID)) {
    throw new Error("This SQLite database is not compatible with this release of WILD.");
  }
  if (tables.size && !tables.has("explorers") && !tables.has("wild_meta")) {
    throw new Error("WILD will not initialize an unrelated database.");
  }
  if (local) {
    for (const pragma of ["PRAGMA journal_mode = WAL", "PRAGMA synchronous = FULL"]) await db.execute(pragma).catch(() => undefined);
  }
  if (version >= SCHEMA_VERSION && metaVersion === SCHEMA_VERSION && ADDITIVE_TABLES.every((table) => tables.has(table))) return;
  // Additive and idempotent: every statement is CREATE ... IF NOT EXISTS, applied atomically.
  await db.batch([
    ...SCHEMA,
    { sql: "INSERT INTO wild_meta VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", args: [String(SCHEMA_VERSION)] },
    { sql: "INSERT INTO wild_meta VALUES ('application_id', ?) ON CONFLICT(key) DO NOTHING", args: [String(DATABASE_APPLICATION_ID)] },
  ], "write");
  if (local) {
    await db.execute(`PRAGMA application_id = ${DATABASE_APPLICATION_ID}`);
    await db.execute(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  }
}

export async function openStore(target: string, authToken?: string) {
  const location = locate(target);
  const db = createClient({ url: location.url, authToken, concurrency: 8 });
  const dailyLimit = configuredLimit(process.env.WILD_PROVIDER_DAILY_LIMIT, 320, PROVIDER_CEILING.day);
  const minuteLimit = configuredLimit(process.env.WILD_PROVIDER_MINUTE_LIMIT, 12, PROVIDER_CEILING.minute);
  try {
    if (location.local) await db.execute("PRAGMA foreign_keys = ON");
    await migrate(db, location.local);
  } catch (error) {
    db.close();
    if (location.cleanup) removeQuietly(location.cleanup);
    throw error;
  }

  // One write transaction at a time per process (a single libsql connection cannot interleave them);
  // correctness across processes and instances comes from the database's own write lock.
  let queue: Promise<unknown> = Promise.resolve();
  async function transaction<T>(work: (tx: Exec) => Promise<T>): Promise<T> {
    const previous = queue;
    let release!: () => void;
    queue = new Promise<void>((done) => { release = done; });
    await previous.catch(() => undefined);
    try {
      for (let attempt = 0; ; attempt++) {
        let tx: Awaited<ReturnType<Client["transaction"]>> | undefined;
        try {
          tx = await db.transaction("write");
          const result = await work(tx);
          await tx.commit();
          return result;
        } catch (error) {
          await tx?.rollback().catch(() => undefined);
          if (busy(error) && attempt < 60) {
            await sleep(15 + Math.random() * 25 + attempt * 5);
            continue;
          }
          throw error;
        } finally {
          tx?.close();
        }
      }
    } finally {
      release();
    }
  }

  let lastAllowanceCleanup = -Infinity;

  async function takeBucket(x: Exec, bucket: string, limit: number, window: number, now: number) {
    const changes = await run(x, `
      INSERT INTO allowances (bucket, count, expires_at) VALUES (?, 1, ?)
      ON CONFLICT(bucket) DO UPDATE SET
        count = CASE WHEN expires_at <= ? THEN 1 ELSE count + 1 END,
        expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
      WHERE expires_at <= ? OR count < ?
    `, bucket, now + window, now, now, now, limit);
    return changes === 1;
  }

  async function aggregate(x: Exec, event: Metric, now: number) {
    const day = expeditionDay(now);
    await run(x, "DELETE FROM daily_metrics WHERE day < ?", expeditionDay(now - 90 * DAY));
    await run(x, `INSERT INTO daily_metrics VALUES (?, ?, 1)
      ON CONFLICT(day, event) DO UPDATE SET count = count + 1`, day, event);
  }

  function recordMetric(id: string, event: Exclude<Metric, "first_captures">, now: number) {
    return transaction(async (tx) => {
      const day = expeditionDay(now);
      await run(tx, "DELETE FROM daily_metric_events WHERE day < ?", expeditionDay(now - DAY));
      if (event === "returning_explorers" && !await one(tx, "SELECT 1 FROM collections WHERE explorer_id = ? AND collected_at < ? LIMIT 1",
        id, Date.parse(day))) return;
      if (await run(tx, "INSERT OR IGNORE INTO daily_metric_events VALUES (?, ?, ?)", day, event, id)) await aggregate(tx, event, now);
    });
  }

  async function updateObservation(x: Exec, mint: string, observation: HabitatObservation, now: number) {
    await run(x, "UPDATE registry SET current_observation = ?, current_at = ? WHERE mint = ? AND (current_at IS NULL OR current_at < ?)",
      JSON.stringify(observation), now, mint, now);
    await run(x, "INSERT OR IGNORE INTO observations VALUES (?, ?, ?)", mint, now, JSON.stringify(observation));
    await run(x, `
      DELETE FROM observations WHERE mint = ? AND (observed_at < ? OR observed_at < (
        SELECT observed_at FROM observations WHERE mint = ? ORDER BY observed_at DESC LIMIT 1 OFFSET 95
      ))
    `, mint, now - OBSERVATION_RETENTION, mint);
  }

  async function survey(habitat: Habitat, now: number, x: Exec = db): Promise<Survey> {
    const snapshot = await one<SurveyRow>(x, "SELECT observed_at, signals FROM surveys WHERE habitat = ?", habitat);
    if (!snapshot || now - snapshot.observed_at >= SURVEY_MAX_AGE) return { habitat, observedAt: null, status: "unavailable", signals: [] };
    return {
      habitat, observedAt: iso(snapshot.observed_at),
      status: now - snapshot.observed_at < SURVEY_TTL ? "live" : "cached",
      signals: JSON.parse(snapshot.signals) as Signal[],
    };
  }

  /** The newest survey for a habitat however old it is, so the field can say when it was last seen. */
  async function lastSurvey(habitat: Habitat, x: Exec = db) {
    const snapshot = await one<SurveyRow>(x, "SELECT observed_at, signals FROM surveys WHERE habitat = ?", habitat);
    return snapshot ? { observedAt: iso(snapshot.observed_at), signals: JSON.parse(snapshot.signals) as Signal[] } : null;
  }

  async function actor(token: string | undefined, now: number, x: Exec = db): Promise<Actor | undefined> {
    if (!token || !tokenPattern.test(token)) return undefined;
    return one<Actor>(x, `
      SELECT explorers.id, explorers.handle, explorers.invite FROM sessions JOIN explorers ON explorers.id = sessions.explorer_id
      WHERE sessions.hash = ? AND sessions.expires_at > ?
    `, digest(token), now);
  }

  async function mobileActor(token: string | undefined, now: number, x: Exec = db): Promise<Actor | undefined> {
    if (!token || !tokenPattern.test(token)) return undefined;
    return one<Actor>(x, `
      SELECT explorers.id, explorers.handle, explorers.invite FROM mobile_tokens t JOIN explorers ON explorers.id = t.explorer_id
      WHERE t.hash = ? AND t.expires_at > ? AND t.revoked_at IS NULL
    `, digest(token), now);
  }

  async function mobileTokenFor(x: Exec, id: string, now: number) {
    const token = random();
    await run(x, "INSERT INTO mobile_tokens VALUES (?, ?, ?, ?, NULL)", digest(token), id, now, now + MOBILE_TOKEN_SECONDS * 1000);
    return { token, expiresAt: iso(now + MOBILE_TOKEN_SECONDS * 1000) };
  }

  async function session(x: Exec, id: string, now: number) {
    const token = random();
    await run(x, "DELETE FROM sessions WHERE expires_at <= ?", now);
    await run(x, "INSERT INTO sessions VALUES (?, ?, ?)", digest(token), id, now + SESSION_SECONDS * 1000);
    return token;
  }

  async function invitation(x: Exec, code: string | undefined): Promise<string | null> {
    if (!code || !tokenPattern.test(code)) return null;
    return (await one<{ id: string }>(x, "SELECT id FROM explorers WHERE invite = ? AND handle IS NOT NULL", code))?.id ?? null;
  }

  async function guest(x: Exec, from: string | undefined): Promise<Actor> {
    const explorer = { id: random(), handle: null, invite: random() };
    await run(x, "INSERT INTO explorers (id, invite, invited_by) VALUES (?, ?, ?)", explorer.id, explorer.invite, await invitation(x, from));
    return explorer;
  }

  async function species(mint: string, x: Exec = db) {
    const row = await one<RegistryRow>(x, "SELECT data, registered_at, current_observation AS observation FROM registry WHERE mint = ?", mint);
    return row ? specimen(row) : undefined;
  }

  const discoverySelect = `SELECT d.mint, e.handle, d.habitat, d.discovered_at, f.explorer_id = d.explorer_id AS first
    FROM discoveries d JOIN explorers e ON e.id = d.explorer_id JOIN first_discoveries f ON f.mint = d.mint`;

  async function first(mint: string, x: Exec = db) {
    const row = await one<DiscoveryRow>(x, `${discoverySelect} WHERE d.mint = ? AND f.explorer_id = d.explorer_id`, mint);
    return row ? discovery(row) : null;
  }

  async function finding(x: Exec, id: string, mint: string): Promise<Finding> {
    const detail = await species(mint, x);
    const firstDiscovery = await first(mint, x);
    const row = await one<DiscoveryRow>(x, `${discoverySelect} WHERE d.mint = ? AND d.explorer_id = ?`, mint, id);
    if (!detail || !row || !firstDiscovery) throw new StoreError("undiscovered");
    const collected = Boolean(await one(x, "SELECT 1 FROM collections WHERE explorer_id = ? AND mint = ?", id, mint));
    return { detail, discovery: discovery(row), first: firstDiscovery, collected };
  }

  async function collection(id: string, limit = 48, offset = 0, search = "", x: Exec = db): Promise<CollectionItem[]> {
    const term = search.toLowerCase();
    const rows = await all<CollectionRow>(x, `
      SELECT s.data, s.registered_at, s.current_observation AS observation, c.collected_at, f.explorer_id = c.explorer_id AS first
      FROM collections c JOIN registry s ON s.mint = c.mint JOIN first_discoveries f ON f.mint = c.mint
      WHERE c.explorer_id = ? AND (? = '' OR s.mint = ? OR instr(lower(json_extract(s.data, '$.name')), ?) > 0 OR instr(lower(json_extract(s.data, '$.symbol')), ?) > 0)
      ORDER BY c.collected_at DESC, c.mint LIMIT ? OFFSET ?
    `, id, term, search, term, term, limit, offset);
    return rows.map((row) => ({ detail: specimen(row), collectedAt: iso(row.collected_at), first: Boolean(row.first) }));
  }

  async function daily(now: number, x: Exec = db): Promise<DailyExpedition | null> {
    const row = await one<DailyRow>(x, "SELECT * FROM daily_expeditions WHERE day = ?", expeditionDay(now));
    return row ? { day: row.day, habitat: row.habitat, surveyedAt: row.surveyed_at, signals: JSON.parse(row.signals) as Signal[] } : null;
  }

  async function weekly(now: number, x: Exec = db): Promise<WeeklyRoute | null> {
    const row = await one<{ week: string; targets: string }>(x, "SELECT week, targets FROM weekly_routes WHERE week = ?", weekKey(now));
    return row ? { week: row.week, targets: JSON.parse(row.targets) as WeeklyTarget[] } : null;
  }

  async function ensureWeekly(now: number) {
    const existing = await weekly(now);
    if (existing) return existing;
    const week = weekKey(now);
    const starts = weekStart(now);
    const candidates = await Promise.all(HABITAT_IDS.map(async (habitat) => {
      const row = await one<SurveyRow>(db, "SELECT observed_at, signals FROM surveys WHERE habitat = ? AND observed_at BETWEEN ? AND ?",
        habitat, starts, now);
      if (!row) return [];
      return (JSON.parse(row.signals) as Signal[])
        .map((signal) => ({ habitat, surveyedAt: iso(row.observed_at), signal, key: digest(`${week}:${habitat}:${signal.mint}`) }))
        .sort((a, b) => a.key.localeCompare(b.key))
        .map(({ habitat: water, surveyedAt, signal }) => ({ habitat: water, surveyedAt, signal }));
    }));
    // A mint anchors at most one leg. Backtrack if two waters share their only viable specimen.
    function assemble(index: number, used: Set<string>): WeeklyTarget[] | null {
      if (index === HABITAT_IDS.length) return [];
      for (const candidate of candidates[index]) {
        if (used.has(candidate.signal.mint)) continue;
        used.add(candidate.signal.mint);
        const remaining = assemble(index + 1, used);
        if (remaining) return [candidate, ...remaining];
        used.delete(candidate.signal.mint);
      }
      return null;
    }
    if (candidates.some((list) => !list.length)) return null;
    const targets = assemble(0, new Set());
    if (!targets) return null;
    // INSERT OR IGNORE: concurrent instances race to pin the same route; the first one wins and everyone reads it back.
    await transaction((tx) => run(tx, "INSERT OR IGNORE INTO weekly_routes VALUES (?, ?, ?)", week, starts, JSON.stringify(targets)));
    return weekly(now);
  }

  async function sanctuary(id: string, x: Exec = db): Promise<Sanctuary> {
    const row = await one<{ habitat: Habitat; published: number }>(x, "SELECT habitat, published FROM sanctuaries WHERE explorer_id = ?", id);
    const residents = await all<RegistryRow>(x, `SELECT r.data, r.registered_at, r.current_observation AS observation
      FROM sanctuary_residents s JOIN registry r ON r.mint = s.mint WHERE s.explorer_id = ? ORDER BY s.slot`, id);
    return { habitat: row?.habitat ?? "reef", published: Boolean(row?.published), residents: residents.map(specimen) };
  }

  /**
   * Standings with the existing scoring rules. The web board lists named explorers only; the app board also lists
   * explorers who saved their collection to a wallet (shown by short wallet address), and marks the viewer's own row.
   */
  async function board(now: number, period: "global" | "weekly", options: { wallets: boolean; me?: string }) {
    const start = period === "weekly" ? weekStart(now) : 0;
    const wallets = options.wallets ? 1 : 0;
    return all<BoardEntry & { you: number }>(db, `
      WITH first_waters AS (
        SELECT c.explorer_id, d.habitat, MIN(c.collected_at) AS first_at
        FROM collections c JOIN discoveries d ON d.mint = c.mint AND d.explorer_id = c.explorer_id
        GROUP BY c.explorer_id, d.habitat
      ), habit_totals AS (
        SELECT explorer_id, count(*) AS habitats FROM first_waters WHERE first_at BETWEEN ? AND ? GROUP BY explorer_id
      ), entries AS (
        SELECT c.explorer_id, count(*) AS finds, count(f.mint) AS firsts
        FROM collections c LEFT JOIN first_discoveries f ON f.mint = c.mint AND f.explorer_id = c.explorer_id
        WHERE c.collected_at BETWEEN ? AND ? GROUP BY c.explorer_id
      ), finished AS (
        SELECT c.explorer_id, c.week FROM weekly_captures c JOIN weekly_routes w ON w.week = c.week
        WHERE w.starts_at BETWEEN ? AND ? GROUP BY c.explorer_id, c.week
        HAVING count(*) = json_array_length(w.targets)
      ), routes AS (
        SELECT explorer_id, count(*) AS routes FROM finished GROUP BY explorer_id
      ), totals AS (
        SELECT COALESCE(e.handle, substr(w.wallet, 1, 4) || '…' || substr(w.wallet, -4)) AS handle,
          COALESCE(n.finds, 0) AS finds, COALESCE(n.firsts, 0) AS firsts,
          COALESCE(h.habitats, 0) AS habitats, COALESCE(r.routes, 0) AS routes, e.id = ? AS you
        FROM explorers e LEFT JOIN entries n ON n.explorer_id = e.id LEFT JOIN explorer_wallets w ON w.explorer_id = e.id
        LEFT JOIN habit_totals h ON h.explorer_id = e.id LEFT JOIN routes r ON r.explorer_id = e.id
        WHERE e.handle IS NOT NULL OR (? = 1 AND w.wallet IS NOT NULL)
      ), scores AS (
        SELECT *, finds * ${POINTS.find} + firsts * ${POINTS.first} + habitats * ${POINTS.habitat} + routes * ${POINTS.weekly} AS score FROM totals
      )
      SELECT handle, finds, firsts, habitats, routes, score, RANK() OVER (ORDER BY score DESC) AS place, you
      FROM scores WHERE score > 0 ORDER BY score DESC, handle LIMIT 50
    `, start, now, start, now, start, now, options.me ?? "", wallets);
  }

  async function leaders(now: number, period: "global" | "weekly"): Promise<BoardEntry[]> {
    return (await board(now, period, { wallets: false })).map(({ you: _you, ...entry }) => entry);
  }

  async function collectionWatch(id: string, now: number): Promise<CollectionWatch> {
    const totals = { fresh: 0, cached: 0, unavailable: 0 };
    const rows = await all<{ status: keyof typeof totals; count: number }>(db, `
      SELECT CASE WHEN r.current_at BETWEEN ? AND ? THEN 'fresh'
                  WHEN r.current_at BETWEEN ? AND ? THEN 'cached' ELSE 'unavailable' END AS status, count(*) AS count
      FROM collections c JOIN registry r ON r.mint = c.mint WHERE c.explorer_id = ? GROUP BY status
    `, now - FRESH_FOR + 1, now, now - DAY + 1, now, id);
    for (const row of rows) totals[row.status] = row.count;
    const candidates = await all<{ mint: string; name: string; current: string; earlier: string | null }>(db, `
      SELECT r.mint, json_extract(r.data, '$.name') AS name, r.current_observation AS current,
        (SELECT o.data FROM observations o WHERE o.mint = r.mint AND o.observed_at <= r.current_at - ?
         AND o.observed_at >= r.current_at - ? ORDER BY o.observed_at DESC LIMIT 1) AS earlier
      FROM collections c JOIN registry r ON r.mint = c.mint
      WHERE c.explorer_id = ? AND r.current_at > ? AND r.current_at <= ? ORDER BY r.current_at DESC LIMIT 100
    `, FRESH_FOR, WEEK, id, now - DAY, now);
    const changes: CollectionWatch["changes"] = [];
    for (const entry of candidates) {
      if (!entry.earlier) continue;
      const current = JSON.parse(entry.current) as HabitatObservation;
      const earlier = JSON.parse(entry.earlier) as HabitatObservation;
      const change = significantChange(current, earlier);
      const status = readingStatus(current.observedAt, now);
      if (change && status !== "unavailable") changes.push({ mint: entry.mint, name: providerText(entry.name, 100) || entry.mint, ...change,
        observedAt: current.observedAt, comparedAt: earlier.observedAt, status });
      if (changes.length === 6) break;
    }
    return { totals, changes, status: totals.fresh ? "fresh" : totals.cached ? "cached" : "unavailable" };
  }

  async function progress(id: string | undefined, now: number, x: Exec = db): Promise<Progress> {
    const today = await daily(now, x);
    const route = await weekly(now, x);
    const habitats: Progress["habitats"] = { shoals: 0, reef: 0, storm: 0, deep: 0 };
    const summary: Progress = {
      total: 0, firsts: 0, expeditions: 0, habitats,
      weekly: { week: weekKey(now), seen: [], goal: route?.targets.length ?? 0, completed: 0 },
      daily: { day: expeditionDay(now), habitat: expeditionHabitat(now), goal: today?.signals.length ?? 0, seen: [] },
    };
    if (!id) return summary;
    summary.total = await count(x, "SELECT count(*) AS n FROM collections WHERE explorer_id = ?", id);
    summary.firsts = await count(x, "SELECT count(*) AS n FROM first_discoveries WHERE explorer_id = ?", id);
    const counts = await all<{ habitat: Habitat; n: number }>(x, `
      SELECT habitat, count(*) as n FROM (
        SELECT d.mint, d.habitat FROM discoveries d JOIN collections c
          ON d.explorer_id = c.explorer_id AND d.mint = c.mint WHERE c.explorer_id = ?
        UNION SELECT mint, habitat FROM habitat_captures WHERE explorer_id = ?
      ) GROUP BY habitat
    `, id, id);
    for (const { habitat, n } of counts) habitats[habitat] = n;
    summary.expeditions = await count(x, `
      SELECT count(*) AS n FROM (
        SELECT e.day FROM daily_captures c JOIN daily_expeditions e ON c.day = e.day
        WHERE c.explorer_id = ? GROUP BY e.day HAVING count(*) = json_array_length(e.signals)
      )
    `, id);
    summary.daily.seen = (await all<{ mint: string }>(x, "SELECT mint FROM daily_captures WHERE day = ? AND explorer_id = ?",
      summary.daily.day, id)).map(({ mint }) => mint);
    summary.weekly.seen = (await all<{ mint: string }>(x, "SELECT mint FROM weekly_captures WHERE week = ? AND explorer_id = ?",
      summary.weekly.week, id)).map(({ mint }) => mint);
    summary.weekly.completed = await count(x, `
      SELECT count(*) AS n FROM (
        SELECT c.week FROM weekly_captures c JOIN weekly_routes w ON w.week = c.week
        WHERE c.explorer_id = ? GROUP BY c.week HAVING count(*) = json_array_length(w.targets)
      )
    `, id);
    return summary;
  }

  /** Whether a habitat currently offers this mint: its survey, today's pinned expedition or this week's route. */
  async function offered(x: Exec, habitat: Habitat, mint: string, now: number, capture: boolean) {
    const expedition = capture ? await daily(now, x) : null;
    const dailyTarget = Boolean(expedition?.habitat === habitat && expedition.signals.some((signal) => signal.mint === mint));
    const route = capture ? await weekly(now, x) : null;
    const weeklyTarget = Boolean(route?.targets.some((target) => target.habitat === habitat && target.signal.mint === mint));
    const surveyed = (await survey(habitat, now, x)).signals.some((signal) => signal.mint === mint);
    return { expedition, route, dailyTarget, weeklyTarget, available: dailyTarget || weeklyTarget || surveyed };
  }

  async function recordDiscovery(x: Exec, existing: Actor | undefined, habitat: Habitat, mint: string, invite: string | undefined,
    now: number, capture: boolean, issueSession: boolean, requireOffer = true) {
    const { expedition, route, dailyTarget, weeklyTarget, available } = await offered(x, habitat, mint, now, capture);
    // A scan grant was validated when the scan resolved; the habitat need not be offering the mint right now.
    if (!available && requireOffer) throw new StoreError("unavailable");
    const explorer = existing ?? await guest(x, invite);
    if (existing && !existing.handle && !await one(x, "SELECT 1 FROM discoveries WHERE explorer_id = ?", existing.id)) {
      const inviter = await invitation(x, invite);
      if (inviter && inviter !== existing.id) await run(x, "UPDATE explorers SET invited_by = ? WHERE id = ? AND invited_by IS NULL", inviter, existing.id);
    }
    // Every award below is an INSERT OR IGNORE against a primary key, so concurrent captures cannot double-count.
    const recorded = await run(x, "INSERT OR IGNORE INTO discoveries VALUES (?, ?, ?, ?)", mint, explorer.id, habitat, now);
    await run(x, "INSERT OR IGNORE INTO first_discoveries VALUES (?, ?)", mint, explorer.id);
    let newCollection = false;
    if (capture) {
      newCollection = await run(x, "INSERT OR IGNORE INTO collections VALUES (?, ?, ?)", explorer.id, mint, now) === 1;
      await run(x, "INSERT OR IGNORE INTO habitat_captures VALUES (?, ?, ?)", explorer.id, mint, habitat);
      if (dailyTarget && expedition) await run(x, "INSERT OR IGNORE INTO daily_captures VALUES (?, ?, ?)", expedition.day, explorer.id, mint);
      if (weeklyTarget && route) await run(x, "INSERT OR IGNORE INTO weekly_captures VALUES (?, ?, ?)", route.week, explorer.id, mint);
    }
    return {
      finding: { ...await finding(x, explorer.id, mint), newDiscovery: recorded === 1 },
      token: existing || !issueSession ? undefined : await session(x, explorer.id, now), id: explorer.id, newCollection,
    };
  }

  async function caught(x: Exec, result: Awaited<ReturnType<typeof recordDiscovery>>, now: number, measure: boolean) {
    const finding: Catch = { ...result.finding, newCollection: result.newCollection, progress: await progress(result.id, now, x) };
    if (measure && finding.newCollection && finding.progress.total === 1) await aggregate(x, "first_captures", now);
    return finding;
  }

  return {
    close() {
      db.close();
      if (location.cleanup) removeQuietly(location.cleanup);
    },
    async ready() {
      const version = Number((await one<{ value: string }>(db, "SELECT value FROM wild_meta WHERE key = 'schema_version'"))?.value ?? 0);
      if (version !== SCHEMA_VERSION) throw new Error("WILD storage is unavailable.");
      return version;
    },
    /** True once any habitat has ever been surveyed, i.e. the world is not empty. */
    async hasRegistry() {
      return Boolean(await one(db, "SELECT 1 FROM registry LIMIT 1"));
    },
    recordMetric,
    async metrics(now: number) {
      const budget = await all(db, "SELECT bucket, count, expires_at AS resetsAt FROM allowances WHERE bucket IN ('provider:minute', 'provider:day') AND expires_at > ?", now);
      const cooldown = await one<{ until: number }>(db, "SELECT available_at AS until FROM provider_jobs WHERE job = 'cooldown' AND available_at > ?", now);
      return { budget, limits: { minute: minuteLimit, day: dailyLimit }, cooldown: cooldown?.until ?? null,
        surveys: await Promise.all(HABITAT_IDS.map(async (id) => { const { status, observedAt } = await survey(id, now); return { habitat: id, status, observedAt }; })),
        events: await all(db, "SELECT day, event, count FROM daily_metrics WHERE day >= ? ORDER BY day DESC, event", expeditionDay(now - 30 * DAY)) };
    },
    async hasCollection(id: string) {
      return Boolean(await one(db, "SELECT 1 FROM collections WHERE explorer_id = ? LIMIT 1", id));
    },
    survey: (habitat: Habitat, now: number) => survey(habitat, now),
    lastSurvey: (habitat: Habitat) => lastSurvey(habitat),
    daily: (now: number) => daily(now),
    weekly: (now: number) => weekly(now),
    ensureWeekly,
    leaders,
    sanctuary: (id: string) => sanctuary(id),
    collectionWatch,
    async publicSanctuary(handle: string): Promise<Sanctuary | null> {
      const rows = await all<{ habitat: Habitat } & (RegistryRow | { data: null; registered_at: null; observation: null })>(db,
        `SELECT s.habitat, r.data, r.registered_at, r.current_observation AS observation
        FROM sanctuaries s JOIN explorers e ON s.explorer_id = e.id
        LEFT JOIN sanctuary_residents f ON f.explorer_id = s.explorer_id LEFT JOIN registry r ON r.mint = f.mint
        WHERE e.handle = ? AND s.published = 1 ORDER BY f.slot`, handle);
      if (!rows.length) return null;
      return { habitat: rows[0].habitat, published: true, residents: rows.flatMap((row) => row.data !== null ? [specimen(row as RegistryRow)] : []) };
    },
    saveSanctuary(token: string | undefined, habitat: Habitat, mints: string[], publish: boolean, now: number) {
      return transaction(async (tx) => {
        const owner = await actor(token, now, tx);
        if (!owner) throw new StoreError("session");
        let owned = true;
        for (const mint of mints) owned &&= Boolean(await one(tx, "SELECT 1 FROM collections WHERE explorer_id = ? AND mint = ?", owner.id, mint));
        if (mints.length > SANCTUARY_LIMIT || mints.length !== new Set(mints).size
          || (publish && !owner.handle) || !owned) throw new StoreError("sanctuary");
        await run(tx, `INSERT INTO sanctuaries VALUES (?, ?, ?)
          ON CONFLICT(explorer_id) DO UPDATE SET habitat = excluded.habitat, published = excluded.published`,
          owner.id, habitat, Number(publish));
        await run(tx, "DELETE FROM sanctuary_residents WHERE explorer_id = ?", owner.id);
        for (const [slot, mint] of mints.entries()) await run(tx, "INSERT INTO sanctuary_residents VALUES (?, ?, ?)", owner.id, mint, slot);
        return sanctuary(owner.id, tx);
      });
    },
    trackedCollection(id: string, now: number) {
      return all<{ mint: string; pool: string }>(db, `SELECT r.mint, r.pool FROM collections c JOIN registry r ON r.mint = c.mint
        WHERE c.explorer_id = ? AND (r.current_at IS NULL OR r.current_at < ?)
        ORDER BY r.current_at, r.mint LIMIT 20`, id, now - FRESH_FOR);
    },
    progress: (id: string | undefined, now: number) => progress(id, now),
    async ensureDaily(candidate: Survey, now: number) {
      const existing = await daily(now);
      if (existing) return existing;
      if (candidate.habitat !== expeditionHabitat(now) || candidate.status !== "live" || !candidate.observedAt || !candidate.signals.length) return null;
      const day = expeditionDay(now);
      const signals = candidate.signals.map((item) => ({ item, rank: digest(day + ":" + item.mint) }))
        .sort((a, b) => a.rank.localeCompare(b.rank)).slice(0, 3).map(({ item }) => item);
      await transaction((tx) => run(tx, "INSERT OR IGNORE INTO daily_expeditions VALUES (?, ?, ?, ?)",
        day, candidate.habitat, candidate.observedAt, JSON.stringify(signals)));
      return daily(now);
    },
    async collectedMints(id: string | undefined, mints: string[]) {
      if (!id || !mints.length) return [];
      const found = new Set((await all<{ mint: string }>(db,
        `SELECT mint FROM collections WHERE explorer_id = ? AND mint IN (${mints.map(() => "?").join(",")})`, id, ...mints))
        .map(({ mint }) => mint));
      return mints.filter((mint) => found.has(mint));
    },
    actor: (token: string | undefined, now: number) => actor(token, now),
    species: (mint: string) => species(mint),
    async speciesMany(mints: string[]) {
      if (!mints.length) return new Map<string, CatalogueSpecies>();
      const rows = await all<RegistryRow & { mint: string }>(db, `SELECT mint, data, registered_at, current_observation AS observation
        FROM registry WHERE mint IN (${mints.map(() => "?").join(",")})`, ...mints);
      return new Map(rows.map((row) => [row.mint, specimen(row)]));
    },
    first: (mint: string) => first(mint),
    collection: (id: string, limit?: number, offset?: number, search?: string) => collection(id, limit, offset, search),
    /** A counted allowance in the database, shared by every instance. */
    async allow(bucket: string, limit: number, window: number, now: number) {
      return transaction(async (tx) => {
        if (now - lastAllowanceCleanup >= 60_000) {
          await run(tx, "DELETE FROM allowances WHERE expires_at <= ?", now);
          lastAllowanceCleanup = now;
        }
        return takeBucket(tx, bucket, limit, window, now);
      });
    },
    saveSurvey(habitat: Habitat, readings: Reading[], now: number) {
      return transaction(async (tx) => {
        await run(tx, "INSERT INTO surveys VALUES (?, ?, ?) ON CONFLICT(habitat) DO UPDATE SET observed_at = excluded.observed_at, signals = excluded.signals",
          habitat, now, JSON.stringify(readings.map(surveySignal)));
        for (const { species: token, observation } of readings) {
          const registered = await run(tx, "INSERT OR IGNORE INTO registry (mint, pool, data, registered_at) VALUES (?, ?, ?, ?)",
            token.mint, token.pool, JSON.stringify(token), now);
          const matchingPool = registered || await one(tx, "SELECT 1 FROM registry WHERE mint = ? AND pool = ?", token.mint, token.pool);
          if (matchingPool) await updateObservation(tx, token.mint, observation, now);
        }
      });
    },
    async browse(limit: number, offset: number, search = "", missingFor?: string) {
      const selection = search.toLowerCase();
      const rows = await all<RegistryRow>(db, `
        SELECT data, registered_at, current_observation AS observation FROM registry r
        WHERE (? = '' OR mint = ? OR instr(lower(json_extract(data, '$.name')), ?) > 0
          OR instr(lower(json_extract(data, '$.symbol')), ?) > 0)
        AND (? IS NULL OR NOT EXISTS (SELECT 1 FROM collections c WHERE c.explorer_id = ? AND c.mint = r.mint))
        ORDER BY registered_at DESC, mint LIMIT ? OFFSET ?
      `, selection, search, selection, selection, missingFor ?? null, missingFor ?? null, limit, offset);
      return rows.map(specimen);
    },
    async guideProgress(explorer: string | undefined, mints: string[]) {
      const total = await count(db, "SELECT count(*) AS n FROM registry");
      if (!explorer) return { total, collected: 0, marked: [] as string[] };
      const collected = await count(db, "SELECT count(*) AS n FROM collections WHERE explorer_id = ?", explorer);
      const marked: string[] = [];
      for (const mint of mints) if (await one(db, "SELECT 1 FROM collections WHERE explorer_id = ? AND mint = ?", explorer, mint)) marked.push(mint);
      return { total, collected, marked };
    },
    async inviter(code: string) {
      const id = await invitation(db, code);
      return id ? (await one<{ handle: string }>(db, "SELECT handle FROM explorers WHERE id = ?", id))?.handle : undefined;
    },
    async history(mint: string, limit: number, offset: number) {
      return (await all<DiscoveryRow>(db, `${discoverySelect} WHERE d.mint = ?
        ORDER BY d.discovered_at DESC, d.rowid DESC LIMIT ? OFFSET ?`, mint, limit, offset)).map(discovery);
    },
    async profile(handle: string, limit: number, offset: number) {
      const explorer = await one<Actor>(db, "SELECT id, handle, invite FROM explorers WHERE handle = ?", handle);
      if (!explorer) return undefined;
      const trail = await all<TrailRow>(db, `
        SELECT d.mint, child.handle, d.habitat, d.discovered_at, f.explorer_id = d.explorer_id AS first,
          json_extract(s.data, '$.name') AS name
        FROM explorers child JOIN discoveries d ON d.explorer_id = child.id JOIN registry s ON s.mint = d.mint
        JOIN first_discoveries f ON f.mint = d.mint WHERE child.invited_by = ?
        ORDER BY d.discovered_at DESC, d.rowid DESC LIMIT 18
      `, explorer.id);
      return { handle, invite: explorer.invite, progress: await progress(explorer.id, Date.now()),
        hasSanctuary: Boolean(await one(db, "SELECT 1 FROM sanctuaries WHERE explorer_id = ? AND published = 1", explorer.id)),
        collection: await collection(explorer.id, limit, offset),
        trail: trail.map((row) => ({ ...discovery(row), name: providerText(row.name, 100) || row.mint })) };
    },
    discover(token: string | undefined, habitat: Habitat, mint: string, invite: string | undefined, now: number) {
      return transaction(async (tx) => {
        const result = await recordDiscovery(tx, await actor(token, now, tx), habitat, mint, invite, now, false, true);
        return { finding: result.finding, token: result.token };
      });
    },
    capture(token: string | undefined, habitat: Habitat, mint: string, invite: string | undefined, now: number, measure = false) {
      return transaction(async (tx) => {
        const result = await recordDiscovery(tx, await actor(token, now, tx), habitat, mint, invite, now, true, true);
        return { finding: await caught(tx, result, now, measure), token: result.token };
      });
    },
    collect(token: string | undefined, mint: string, now: number) {
      return transaction(async (tx) => {
        const explorer = await actor(token, now, tx);
        if (!explorer) throw new StoreError("session");
        await finding(tx, explorer.id, mint);
        await run(tx, "INSERT OR IGNORE INTO collections VALUES (?, ?, ?)", explorer.id, mint, now);
        return finding(tx, explorer.id, mint);
      });
    },
    register(token: string | undefined, handle: string, password: string, from: string | undefined, now: number, policy?: string) {
      return transaction(async (tx) => {
        if (await one(tx, "SELECT 1 FROM explorers WHERE handle = ?", handle)) throw new StoreError("handle");
        const existing = await actor(token, now, tx);
        if (existing?.handle) throw new StoreError("session");
        const explorer = existing ?? await guest(tx, from);
        await run(tx, "UPDATE explorers SET handle = ?, password = ? WHERE id = ?", handle, password, explorer.id);
        await run(tx, "DELETE FROM sessions WHERE explorer_id = ?", explorer.id);
        if (policy) await run(tx, "INSERT INTO policy_acceptance VALUES (?, ?, ?)", explorer.id, policy, now);
        return session(tx, explorer.id, now);
      });
    },
    credential(handle: string) {
      return one<Credential>(db, "SELECT id, password FROM explorers WHERE handle = ?", handle);
    },
    login(id: string, now: number) { return transaction((tx) => session(tx, id, now)); },
    async logout(token: string | undefined) {
      if (token && tokenPattern.test(token)) await transaction((tx) => run(tx, "DELETE FROM sessions WHERE hash = ?", digest(token)));
    },
    async evolution(mint: string, now = Date.now()): Promise<Evolution> {
      const row = await one<{ current_observation: string | null; current_at: number | null; historical: string | null; historical_at: number | null }>(db,
        "SELECT current_observation, current_at, historical, historical_at FROM registry WHERE mint = ?", mint);
      // Nothing older than 24 h is served (CoinGecko API Terms s.6.1).
      const currentFresh = typeof row?.current_at === "number" && now - row.current_at < MARKET_DATA_MAX_AGE;
      const current = currentFresh && typeof row?.current_observation === "string" ? JSON.parse(row.current_observation) as HabitatObservation : null;
      const historical = typeof row?.historical === "string" && typeof row.historical_at === "number" && now - row.historical_at < MARKET_DATA_MAX_AGE
        ? JSON.parse(row.historical) as Historical : null;
      const earlier = currentFresh && typeof row?.current_at === "number" ? (await one<{ data: string }>(db, `
        SELECT data FROM observations WHERE mint = ? AND observed_at <= ? ORDER BY observed_at DESC LIMIT 1
      `, mint, row.current_at - SURVEY_TTL))?.data : undefined;
      return { current, earlier: typeof earlier === "string" ? JSON.parse(earlier) as HabitatObservation : null, historical };
    },
    tracked(now: number, preferred: string) {
      return all<{ mint: string; pool: string }>(db, `
        SELECT mint, pool FROM registry s
        WHERE (s.current_at IS NULL OR s.current_at < ?) AND (s.mint = ? OR EXISTS (SELECT 1 FROM discoveries WHERE mint = s.mint))
        ORDER BY (s.mint = ?) DESC, s.current_at LIMIT 20
      `, now - SURVEY_TTL, preferred, preferred);
    },
    /** Retention sweep run by the daily prewarm: raw readings past the comparison window are deleted. */
    purgeExpired(now: number) {
      return transaction((tx) => run(tx, "DELETE FROM observations WHERE observed_at < ?", now - OBSERVATION_RETENTION));
    },
    /** Pinned pools whose readings are oldest, across the whole registry, for the scheduled refresh. */
    stalePinned(now: number, limit = 20) {
      return all<{ mint: string; pool: string }>(db, `
        SELECT mint, pool FROM registry WHERE current_at IS NULL OR current_at < ?
        ORDER BY EXISTS (SELECT 1 FROM collections c WHERE c.mint = registry.mint) DESC, current_at, mint LIMIT ?
      `, now - SURVEY_TTL, limit);
    },
    saveObservations(readings: Map<string, HabitatObservation>, now: number) {
      return transaction(async (tx) => { for (const [mint, observation] of readings) await updateObservation(tx, mint, observation, now); });
    },
    async historicalDue(mint: string, now: number) {
      return Boolean(await one(db, "SELECT 1 FROM registry WHERE mint = ? AND (historical_at IS NULL OR historical_at < ?)", mint, now - 6 * 3600_000));
    },
    saveHistorical(mint: string, historical: Historical | null, now: number) {
      return transaction((tx) => run(tx, "UPDATE registry SET historical = COALESCE(?, historical), historical_at = ? WHERE mint = ?",
        historical ? JSON.stringify(historical) : null, now, mint));
    },
    reserveProvider(job: string, now: number) {
      return transaction(async (tx) => {
        await run(tx, "DELETE FROM provider_jobs WHERE available_at <= ?", now);
        if (await one(tx, "SELECT 1 FROM provider_jobs WHERE job IN (?, 'cooldown')", job)) return false;
        const exhausted = await one(tx, `
          SELECT 1 FROM allowances WHERE expires_at > ? AND
          ((bucket = 'provider:day' AND count >= ?) OR (bucket = 'provider:minute' AND count >= ?))
        `, now, dailyLimit, minuteLimit);
        if (exhausted) return false;
        await takeBucket(tx, "provider:day", dailyLimit, DAY, now);
        await takeBucket(tx, "provider:minute", minuteLimit, 60_000, now);
        await run(tx, "INSERT INTO provider_jobs VALUES (?, ?)", job, now + 30_000);
        return true;
      });
    },
    finishProvider(job: string, waitUntil: number, retryAt: number | null) {
      return transaction(async (tx) => {
        await run(tx, "UPDATE provider_jobs SET available_at = ? WHERE job = ?", waitUntil, job);
        if (retryAt !== null) await run(tx, `
          INSERT INTO provider_jobs VALUES ('cooldown', ?) ON CONFLICT(job) DO UPDATE SET available_at = MAX(available_at, excluded.available_at)
        `, retryAt);
      });
    },

    // ---- Native clients ---------------------------------------------------------------------------------------------

    /** Starts a guest explorer for a native client and returns its bearer token (only its hash is stored). */
    mobileGuest(now: number, invite?: string) {
      return transaction(async (tx) => {
        const explorer = await guest(tx, invite);
        const token = random();
        await run(tx, "DELETE FROM mobile_tokens WHERE expires_at <= ?", now);
        await run(tx, "INSERT INTO mobile_tokens VALUES (?, ?, ?, ?, NULL)", digest(token), explorer.id, now, now + MOBILE_TOKEN_SECONDS * 1000);
        return { token, expiresAt: iso(now + MOBILE_TOKEN_SECONDS * 1000) };
      });
    },
    mobileActor: (token: string | undefined, now: number) => mobileActor(token, now),
    async revokeMobile(token: string | undefined, now: number) {
      if (!token || !tokenPattern.test(token)) return false;
      return await transaction((tx) => run(tx, "UPDATE mobile_tokens SET revoked_at = ? WHERE hash = ? AND revoked_at IS NULL", now, digest(token))) === 1;
    },
    /**
     * Issues a single-use encounter grant for a mint the habitat offers right now. The grant is the only way a native
     * client can capture: it binds explorer, habitat and mint, expires, and is consumed by exactly one capture.
     */
    issueGrant(token: string | undefined, habitat: Habitat, mint: string, now: number) {
      return transaction(async (tx) => {
        const explorer = await mobileActor(token, now, tx);
        if (!explorer) throw new StoreError("session");
        if (!(await offered(tx, habitat, mint, now, true)).available) throw new StoreError("unavailable");
        const grant = random();
        await run(tx, "DELETE FROM encounter_grants WHERE expires_at <= ?", now - DAY);
        await run(tx, "INSERT INTO encounter_grants VALUES (?, ?, ?, ?, ?, ?, NULL)",
          digest(grant), explorer.id, habitat, mint, now, now + GRANT_LIFETIME);
        return { grant, habitat, mint, issuedAt: iso(now), expiresAt: iso(now + GRANT_LIFETIME), minHoldMs: GRANT_MIN_HOLD };
      });
    },
    /** Consumes a grant and records the capture in the same transaction. A replayed, foreign or expired grant fails. */
    captureGrant(token: string | undefined, grant: unknown, now: number, measure = false) {
      return transaction(async (tx) => {
        const explorer = await mobileActor(token, now, tx);
        if (!explorer) throw new StoreError("session");
        if (typeof grant !== "string" || !tokenPattern.test(grant)) throw new StoreError("grant");
        const hash = digest(grant);
        const held = await one<{ habitat: Habitat; mint: string; issued_at: number }>(tx,
          "SELECT habitat, mint, issued_at FROM encounter_grants WHERE hash = ? AND explorer_id = ? AND consumed_at IS NULL AND expires_at > ?",
          hash, explorer.id, now);
        if (!held) throw new StoreError("grant");
        if (now - held.issued_at < GRANT_MIN_HOLD) throw new StoreError("early");
        // Conditional consume: of any number of racing captures, exactly one changes this row.
        if (await run(tx, "UPDATE encounter_grants SET consumed_at = ? WHERE hash = ? AND consumed_at IS NULL", now, hash) !== 1) {
          throw new StoreError("grant");
        }
        const source = (await one<{ source: string }>(tx, "SELECT source FROM grant_sources WHERE hash = ?", hash))?.source ?? "world";
        const result = await recordDiscovery(tx, explorer, held.habitat, held.mint, undefined, now, true, false, source !== "scan");
        return { ...await caught(tx, result, now, measure), source };
      });
    },
    async mobileCollection(id: string, limit: number, offset: number) {
      const items = await collection(id, limit, offset);
      if (!items.length) return [];
      const mints = items.map((item) => item.detail.species.mint);
      const marks = new Map((await all<{ mint: string; habitat: Habitat; favorite: number }>(db, `
        SELECT d.mint, d.habitat, EXISTS (SELECT 1 FROM favorites f WHERE f.explorer_id = d.explorer_id AND f.mint = d.mint) AS favorite
        FROM discoveries d WHERE d.explorer_id = ? AND d.mint IN (${mints.map(() => "?").join(",")})`, id, ...mints))
        .map((row) => [row.mint, row]));
      return items.map((item) => ({ ...item, habitat: marks.get(item.detail.species.mint)?.habitat ?? "reef",
        favorite: Boolean(marks.get(item.detail.species.mint)?.favorite) }));
    },
    mobileBoard: (now: number, period: "global" | "weekly", me: string) => board(now, period, { wallets: true, me }),

    /** Stars a collected species (or clears the star). Only your own collected species can be starred. */
    setFavorite(id: string, mint: string, on: boolean, now: number) {
      return transaction(async (tx) => {
        if (!on) {
          await run(tx, "DELETE FROM favorites WHERE explorer_id = ? AND mint = ?", id, mint);
          return false;
        }
        if (!await one(tx, "SELECT 1 FROM collections WHERE explorer_id = ? AND mint = ?", id, mint)) throw new StoreError("undiscovered");
        await run(tx, "INSERT OR IGNORE INTO favorites VALUES (?, ?, ?)", id, mint, now);
        return true;
      });
    },

    /** The reading closest to when you caught a species (if still inside the retention window) and the current one. */
    async sinceCaught(id: string, mint: string, now: number) {
      const row = await one<{ collected_at: number; current: string | null; current_at: number | null }>(db, `
        SELECT c.collected_at, r.current_observation AS current, r.current_at FROM collections c JOIN registry r ON r.mint = c.mint
        WHERE c.explorer_id = ? AND c.mint = ?`, id, mint);
      if (!row) return null;
      const then = await one<{ data: string }>(db, `SELECT data FROM observations WHERE mint = ? AND observed_at >= ?
        ORDER BY observed_at LIMIT 1`, mint, row.collected_at - SURVEY_TTL);
      const current = row.current && typeof row.current_at === "number" && now - row.current_at < MARKET_DATA_MAX_AGE
        ? JSON.parse(row.current) as HabitatObservation : null;
      return { caughtAt: iso(row.collected_at), atCatch: then ? JSON.parse(then.data) as HabitatObservation : null, current };
    },

    // ---- Scan to discover -----------------------------------------------------------------------------------------

    async cachedScan(mint: string, now: number, maxAge: number) {
      const row = await one<{ result: string; resolved_at: number }>(db, "SELECT result, resolved_at FROM scan_cache WHERE mint = ?", mint);
      return row && now - row.resolved_at < maxAge ? { result: JSON.parse(row.result) as unknown, resolvedAt: row.resolved_at } : null;
    },
    cacheScan(mint: string, result: unknown, now: number) {
      return transaction(async (tx) => {
        await run(tx, "DELETE FROM scan_cache WHERE resolved_at < ?", now - DAY);
        await run(tx, `INSERT INTO scan_cache VALUES (?, ?, ?)
          ON CONFLICT(mint) DO UPDATE SET result = excluded.result, resolved_at = excluded.resolved_at`, mint, JSON.stringify(result), now);
      });
    },
    /** Registers a scanned token (if new) with its eligible pinned pool and records the reading. Never collects. */
    registerScanned(token: Species, observation: HabitatObservation, now: number) {
      return transaction(async (tx) => {
        const registered = await run(tx, "INSERT OR IGNORE INTO registry (mint, pool, data, registered_at) VALUES (?, ?, ?, ?)",
          token.mint, token.pool, JSON.stringify(token), now);
        const pinned = await one<{ pool: string }>(tx, "SELECT pool FROM registry WHERE mint = ?", token.mint);
        if (registered || pinned?.pool === token.pool) await updateObservation(tx, token.mint, observation, now);
        return { pool: pinned?.pool ?? token.pool, registered: registered === 1 };
      });
    },
    /** A single-use grant for a server-resolved scan. Same lifetime, hold and consumption rules as world encounters. */
    issueScanGrant(token: string | undefined, habitat: Habitat, mint: string, now: number) {
      return transaction(async (tx) => {
        const explorer = await mobileActor(token, now, tx);
        if (!explorer) throw new StoreError("session");
        if (!await one(tx, "SELECT 1 FROM registry WHERE mint = ?", mint)) throw new StoreError("unavailable");
        const grant = random();
        await run(tx, "INSERT INTO encounter_grants VALUES (?, ?, ?, ?, ?, ?, NULL)",
          digest(grant), explorer.id, habitat, mint, now, now + GRANT_LIFETIME);
        await run(tx, "INSERT INTO grant_sources VALUES (?, 'scan')", digest(grant));
        return { grant, habitat, mint, issuedAt: iso(now), expiresAt: iso(now + GRANT_LIFETIME), minHoldMs: GRANT_MIN_HOLD };
      });
    },

    // ---- Save your collection to a wallet --------------------------------------------------------------------------

    /** Stores a sign-in challenge (keyed by the nonce's hash) for this explorer. */
    issueChallenge(token: string | undefined, purpose: "link" | "unlink", nonce: string, payload: unknown, now: number) {
      return transaction(async (tx) => {
        const explorer = await mobileActor(token, now, tx);
        if (!explorer) throw new StoreError("session");
        await run(tx, "DELETE FROM auth_challenges WHERE expires_at <= ?", now - DAY);
        await run(tx, "INSERT INTO auth_challenges VALUES (?, ?, ?, ?, ?, ?, NULL)",
          digest(nonce), explorer.id, purpose, JSON.stringify(payload), now, now + CHALLENGE_LIFETIME);
        return explorer.id;
      });
    },
    /** The stored payload for a nonce this explorer was issued, if unused and unexpired. Does not consume it. */
    async challenge(token: string | undefined, nonce: unknown, now: number) {
      const explorer = await mobileActor(token, now);
      if (!explorer) throw new StoreError("session");
      if (typeof nonce !== "string" || !/^[A-Za-z0-9]{16,64}$/.test(nonce)) throw new StoreError("challenge");
      const row = await one<{ purpose: "link" | "unlink"; payload: string }>(db, `SELECT purpose, payload FROM auth_challenges
        WHERE hash = ? AND explorer_id = ? AND consumed_at IS NULL AND expires_at > ?`, digest(nonce), explorer.id, now);
      if (!row) throw new StoreError("challenge");
      return { explorer, purpose: row.purpose, payload: JSON.parse(row.payload) as unknown };
    },
    /**
     * Applies a verified wallet signature. Exactly one outcome, decided atomically after consuming the nonce:
     *  linked   - a guest saves its collection to a wallet nobody has used (keeps its catches);
     *  restored - an explorer with nothing caught signs in with a wallet that already holds a collection: this device
     *             switches to that explorer (the album survives reinstall and moves between phones);
     *  conflict - this explorer has its own catches and the wallet already holds another collection: nothing changes;
     *             a single-use switch ticket lets the player choose to switch (no merge, no reassignment);
     *  unlinked - unlink purpose, signed by the wallet linked to this explorer.
     */
    applySignature(token: string | undefined, nonce: string, wallet: string, now: number) {
      return transaction(async (tx) => {
        const explorer = await mobileActor(token, now, tx);
        if (!explorer) throw new StoreError("session");
        const challengeRow = await one<{ purpose: "link" | "unlink" }>(tx, `SELECT purpose FROM auth_challenges
          WHERE hash = ? AND explorer_id = ? AND consumed_at IS NULL AND expires_at > ?`, digest(nonce), explorer.id, now);
        if (!challengeRow) throw new StoreError("challenge");
        if (await run(tx, "UPDATE auth_challenges SET consumed_at = ? WHERE hash = ? AND consumed_at IS NULL", now, digest(nonce)) !== 1) {
          throw new StoreError("challenge");
        }
        const mine = await one<{ wallet: string }>(tx, "SELECT wallet FROM explorer_wallets WHERE explorer_id = ?", explorer.id);
        const holder = await one<{ explorer_id: string }>(tx, "SELECT explorer_id FROM explorer_wallets WHERE wallet = ?", wallet);
        if (challengeRow.purpose === "unlink") {
          if (mine?.wallet !== wallet) throw new StoreError("wallet");
          await run(tx, "DELETE FROM switch_tickets WHERE wallet = ?", wallet);
          await run(tx, "DELETE FROM explorer_wallets WHERE wallet = ?", wallet);
          return { outcome: "unlinked" as const, wallet };
        }
        if (holder?.explorer_id === explorer.id) return { outcome: "linked" as const, wallet };
        if (!holder) {
          if (mine) throw new StoreError("wallet"); // this collection is already saved to a different wallet
          await run(tx, "INSERT INTO explorer_wallets VALUES (?, ?, ?)", wallet, explorer.id, now);
          return { outcome: "linked" as const, wallet };
        }
        const theirs = await count(tx, "SELECT count(*) AS n FROM collections WHERE explorer_id = ?", holder.explorer_id);
        const ours = await count(tx, "SELECT count(*) AS n FROM collections WHERE explorer_id = ?", explorer.id);
        if (ours === 0 && !mine) {
          const issued = await mobileTokenFor(tx, holder.explorer_id, now);
          if (token) await run(tx, "UPDATE mobile_tokens SET revoked_at = ? WHERE hash = ? AND revoked_at IS NULL", now, digest(token));
          return { outcome: "restored" as const, wallet, collected: theirs, ...issued };
        }
        const ticket = random();
        await run(tx, "INSERT INTO switch_tickets VALUES (?, ?, ?, ?, NULL)", digest(ticket), explorer.id, wallet, now + CHALLENGE_LIFETIME);
        return { outcome: "conflict" as const, wallet, collected: theirs, ticket };
      });
    },
    /** Redeems a switch ticket: this device now plays as the wallet's explorer. The previous guest is left untouched. */
    redeemSwitch(token: string | undefined, ticket: unknown, now: number) {
      return transaction(async (tx) => {
        const explorer = await mobileActor(token, now, tx);
        if (!explorer) throw new StoreError("session");
        if (typeof ticket !== "string" || !tokenPattern.test(ticket)) throw new StoreError("challenge");
        const row = await one<{ wallet: string }>(tx, `SELECT wallet FROM switch_tickets
          WHERE hash = ? AND from_explorer = ? AND consumed_at IS NULL AND expires_at > ?`, digest(ticket), explorer.id, now);
        if (!row || await run(tx, "UPDATE switch_tickets SET consumed_at = ? WHERE hash = ? AND consumed_at IS NULL", now, digest(ticket)) !== 1) {
          throw new StoreError("challenge");
        }
        const holder = await one<{ explorer_id: string }>(tx, "SELECT explorer_id FROM explorer_wallets WHERE wallet = ?", row.wallet);
        if (!holder) throw new StoreError("wallet");
        await run(tx, "UPDATE mobile_tokens SET revoked_at = ? WHERE hash = ? AND revoked_at IS NULL", now, digest(token!));
        return { wallet: row.wallet, ...await mobileTokenFor(tx, holder.explorer_id, now) };
      });
    },
    /** The first discovery of a species with the raw explorer id and time, for building its seal. */
    async firstRecord(mint: string) {
      return (await one<{ explorer_id: string; discovered_at: number }>(db, `SELECT d.explorer_id, d.discovered_at FROM first_discoveries f
        JOIN discoveries d ON d.mint = f.mint AND d.explorer_id = f.explorer_id WHERE f.mint = ?`, mint)) ?? null;
    },
    async sealOf(mint: string) {
      return (await one<SealRow>(db, "SELECT * FROM world_first_seals WHERE mint = ?", mint)) ?? null;
    },
    /** Stores (or refreshes) the unsigned seal message. A submitted or sealed row is never replaced. */
    prepareSeal(row: Omit<SealRow, "status" | "signature" | "sealed_at">) {
      return transaction(async (tx) => {
        await run(tx, `INSERT INTO world_first_seals VALUES (?, ?, ?, ?, ?, ?, ?, 'prepared', NULL, NULL)
          ON CONFLICT(mint) DO UPDATE SET wallet = excluded.wallet, memo = excluded.memo, message = excluded.message,
          prepared_at = excluded.prepared_at, expires_at = excluded.expires_at WHERE world_first_seals.status = 'prepared'`,
          row.mint, row.explorer_id, row.wallet, row.memo, row.message, row.prepared_at, row.expires_at);
        return (await one<SealRow>(tx, "SELECT * FROM world_first_seals WHERE mint = ?", row.mint))!;
      });
    },
    /** prepared -> submitted, exactly once per message: a second submit of the same seal loses the race. */
    async claimSeal(mint: string, message: string, signature: string, now: number) {
      return await run(db, `UPDATE world_first_seals SET status = 'submitted', signature = ?
        WHERE mint = ? AND message = ? AND status = 'prepared' AND expires_at > ?`, signature, mint, message, now) === 1;
    },
    async releaseSeal(mint: string) {
      await run(db, "UPDATE world_first_seals SET status = 'prepared', signature = NULL WHERE mint = ? AND status = 'submitted'", mint);
    },
    async confirmSeal(mint: string, now: number) {
      await run(db, "UPDATE world_first_seals SET status = 'sealed', sealed_at = ? WHERE mint = ? AND status = 'submitted'", now, mint);
    },
    async walletOf(id: string) {
      return (await one<{ wallet: string; linked_at: number }>(db, "SELECT wallet, linked_at FROM explorer_wallets WHERE explorer_id = ?", id)) ?? null;
    },
    async perks(wallet: string) {
      return (await one<{ sgt_mint: string | null; sgt_checked_at: number | null; companion: string | null; companion_checked_at: number | null }>(db,
        "SELECT sgt_mint, sgt_checked_at, companion, companion_checked_at FROM wallet_perks WHERE wallet = ?", wallet)) ?? null;
    },
    savePerks(wallet: string, perks: { sgtMint?: string | null; companion?: unknown | null }, now: number) {
      return transaction(async (tx) => {
        await run(tx, "INSERT OR IGNORE INTO wallet_perks (wallet) VALUES (?)", wallet);
        if (perks.sgtMint !== undefined) await run(tx, "UPDATE wallet_perks SET sgt_mint = ?, sgt_checked_at = ? WHERE wallet = ?", perks.sgtMint, now, wallet);
        if (perks.companion !== undefined) await run(tx, "UPDATE wallet_perks SET companion = ?, companion_checked_at = ? WHERE wallet = ?",
          perks.companion === null ? null : JSON.stringify(perks.companion), now, wallet);
      });
    },
  };

}

export type WildStore = Awaited<ReturnType<typeof openStore>>;
export type SealRow = {
  mint: string; explorer_id: string; wallet: string; memo: string; message: string; prepared_at: number; expires_at: number;
  status: "prepared" | "submitted" | "sealed"; signature: string | null; sealed_at: number | null;
};

function configuredTarget() {
  if (process.env.TURSO_DATABASE_URL) return process.env.TURSO_DATABASE_URL;
  if (process.env.WILD_DB_PATH) return process.env.WILD_DB_PATH;
  return "file:./data/wild.db";
}

let store: Promise<WildStore> | undefined;
export const getStore = () => store ??= openStore(configuredTarget(), process.env.TURSO_AUTH_TOKEN || undefined)
  .catch((error) => { store = undefined; throw error; });
