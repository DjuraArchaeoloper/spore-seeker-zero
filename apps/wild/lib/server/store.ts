import { createHash, randomBytes } from "node:crypto";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { HabitatObservation } from "@spore/shared/habitat";
import type {
  CatalogueSpecies, CollectionItem, Discovery, Evolution, Finding, Habitat, Historical, Reading, Signal, Survey,
} from "../ecosystem.ts";
import { expeditionDay, expeditionHabitat, type Catch, type DailyExpedition, type Progress } from "../play.ts";
import { surveySignal } from "../field.ts";
import type { Species } from "../species.ts";

export const SURVEY_TTL = 30 * 60_000;
export const SURVEY_MAX_AGE = 24 * 60 * 60_000;
export const EXPLORER_COOKIE = "spor_wild_session";
export const SESSION_SECONDS = 30 * 24 * 3600;

type Actor = { id: string; handle: string | null; invite: string };
type Credential = { id: string; password: string };
type RegistryRow = { data: string; registered_at: number; observation: string | null };
type DiscoveryRow = { mint: string; handle: string | null; habitat: Habitat; discovered_at: number; first: number };
type CollectionRow = RegistryRow & { collected_at: number; first: number };
type TrailRow = DiscoveryRow & { name: string };
type SurveyRow = { observed_at: number; signals: string };
type DailyRow = { day: string; habitat: Habitat; surveyed_at: string; signals: string };
const iso = (date: number) => new Date(date).toISOString();
const random = () => randomBytes(24).toString("base64url");
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export class StoreError extends Error {
  readonly code: "unavailable" | "undiscovered" | "handle" | "session";

  constructor(code: StoreError["code"]) {
    super(code);
    this.code = code;
  }
}

function discovery(row: DiscoveryRow): Discovery {
  return { mint: row.mint, handle: row.handle, habitat: row.habitat, discoveredAt: iso(row.discovered_at), first: Boolean(row.first) };
}

function specimen(row: RegistryRow): CatalogueSpecies {
  const observation = row.observation ? JSON.parse(row.observation) as HabitatObservation : null;
  const base = JSON.parse(row.data) as Species;
  return {
    species: observation ? {
      ...base, observedAt: observation.observedAt, swaps24h: observation.transactions24h,
      liquidityUsd: observation.reserveUsd ?? base.liquidityUsd,
    } : base,
    observation,
    registeredAt: iso(row.registered_at),
  };
}

export function openStore(path: string) {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    closeSync(openSync(path, "a", 0o600));
  }
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS explorers (
      id TEXT PRIMARY KEY, handle TEXT UNIQUE, password TEXT,
      invite TEXT NOT NULL UNIQUE, invited_by TEXT REFERENCES explorers(id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS explorers_lineage ON explorers(invited_by);
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY, explorer_id TEXT NOT NULL REFERENCES explorers(id), expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sessions_explorer ON sessions(explorer_id);
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS registry (
      mint TEXT PRIMARY KEY, pool TEXT NOT NULL, data TEXT NOT NULL, registered_at INTEGER NOT NULL,
      current_observation TEXT, current_at INTEGER, historical TEXT, historical_at INTEGER
    ) STRICT;
    CREATE INDEX IF NOT EXISTS directory_order ON registry(registered_at DESC, mint);
    CREATE TABLE IF NOT EXISTS surveys (
      habitat TEXT PRIMARY KEY, observed_at INTEGER NOT NULL, signals TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS observations (
      mint TEXT NOT NULL REFERENCES registry(mint), observed_at INTEGER NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY (mint, observed_at)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS discoveries (
      mint TEXT NOT NULL REFERENCES registry(mint), explorer_id TEXT NOT NULL REFERENCES explorers(id),
      habitat TEXT NOT NULL, discovered_at INTEGER NOT NULL, PRIMARY KEY (mint, explorer_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS explorer_discoveries ON discoveries(explorer_id);
    CREATE INDEX IF NOT EXISTS discovery_history ON discoveries(mint, discovered_at DESC);
    CREATE TABLE IF NOT EXISTS first_discoveries (
      mint TEXT PRIMARY KEY, explorer_id TEXT NOT NULL, FOREIGN KEY (mint, explorer_id) REFERENCES discoveries(mint, explorer_id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS collections (
      explorer_id TEXT NOT NULL, mint TEXT NOT NULL, collected_at INTEGER NOT NULL,
      PRIMARY KEY (explorer_id, mint), FOREIGN KEY (mint, explorer_id) REFERENCES discoveries(mint, explorer_id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS daily_expeditions (
      day TEXT PRIMARY KEY, habitat TEXT NOT NULL, surveyed_at TEXT NOT NULL, signals TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS daily_captures (
      day TEXT NOT NULL REFERENCES daily_expeditions(day), explorer_id TEXT NOT NULL,
      mint TEXT NOT NULL, PRIMARY KEY (day, explorer_id, mint),
      FOREIGN KEY (explorer_id, mint) REFERENCES collections(explorer_id, mint)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS daily_captures_explorer ON daily_captures(explorer_id, day);
    CREATE TABLE IF NOT EXISTS habitat_captures (
      explorer_id TEXT NOT NULL, mint TEXT NOT NULL, habitat TEXT NOT NULL,
      PRIMARY KEY (explorer_id, mint, habitat),
      FOREIGN KEY (explorer_id, mint) REFERENCES collections(explorer_id, mint)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS allowances (
      bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS allowance_expiry ON allowances(expires_at);
    CREATE TABLE IF NOT EXISTS provider_jobs (
      job TEXT PRIMARY KEY, available_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS provider_expiry ON provider_jobs(available_at);
  `);

  function transaction<T>(run: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = run();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function takeBucket(bucket: string, limit: number, window: number, now: number) {
    const result = db.prepare(`
      INSERT INTO allowances (bucket, count, expires_at) VALUES (?, 1, ?)
      ON CONFLICT(bucket) DO UPDATE SET
        count = CASE WHEN expires_at <= ? THEN 1 ELSE count + 1 END,
        expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
      WHERE expires_at <= ? OR count < ?
    `).run(bucket, now + window, now, now, now, limit);
    return result.changes === 1;
  }

  function updateObservation(mint: string, observation: HabitatObservation, now: number) {
    db.prepare("UPDATE registry SET current_observation = ?, current_at = ? WHERE mint = ? AND (current_at IS NULL OR current_at < ?)")
      .run(JSON.stringify(observation), now, mint, now);
    db.prepare("INSERT OR IGNORE INTO observations VALUES (?, ?, ?)").run(mint, now, JSON.stringify(observation));
    db.prepare(`
      DELETE FROM observations WHERE mint = ? AND observed_at < (
        SELECT observed_at FROM observations WHERE mint = ? ORDER BY observed_at DESC LIMIT 1 OFFSET 95
      )
    `).run(mint, mint);
  }

  function survey(habitat: Habitat, now: number): Survey {
    const snapshot = db.prepare("SELECT observed_at, signals FROM surveys WHERE habitat = ?").get(habitat) as SurveyRow | undefined;
    if (!snapshot || now - snapshot.observed_at >= SURVEY_MAX_AGE) return { habitat, observedAt: null, status: "unavailable", signals: [] };
    return {
      habitat, observedAt: iso(snapshot.observed_at),
      status: now - snapshot.observed_at < SURVEY_TTL ? "live" : "cached",
      signals: JSON.parse(snapshot.signals) as Signal[],
    };
  }

  function actor(token: string | undefined, now: number): Actor | undefined {
    if (!token || !/^[A-Za-z0-9_-]{32}$/.test(token)) return undefined;
    return db.prepare(`
      SELECT explorers.id, explorers.handle, explorers.invite FROM sessions JOIN explorers ON explorers.id = sessions.explorer_id
      WHERE sessions.hash = ? AND sessions.expires_at > ?
    `).get(digest(token), now) as Actor | undefined;
  }

  function session(id: string, now: number) {
    const token = random();
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
    db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(digest(token), id, now + SESSION_SECONDS * 1000);
    return token;
  }

  function invitation(code: string | undefined): string | null {
    if (!code || !/^[A-Za-z0-9_-]{32}$/.test(code)) return null;
    return (db.prepare("SELECT id FROM explorers WHERE invite = ? AND handle IS NOT NULL").get(code)?.id as string | undefined) ?? null;
  }

  function guest(from: string | undefined): Actor {
    const explorer = { id: random(), handle: null, invite: random() };
    db.prepare("INSERT INTO explorers (id, invite, invited_by) VALUES (?, ?, ?)").run(explorer.id, explorer.invite, invitation(from));
    return explorer;
  }

  function species(mint: string) {
    const row = db.prepare("SELECT data, registered_at, current_observation AS observation FROM registry WHERE mint = ?")
      .get(mint) as RegistryRow | undefined;
    return row ? specimen(row) : undefined;
  }

  const discoverySelect = `SELECT d.mint, e.handle, d.habitat, d.discovered_at, f.explorer_id = d.explorer_id AS first
    FROM discoveries d JOIN explorers e ON e.id = d.explorer_id JOIN first_discoveries f ON f.mint = d.mint`;

  function first(mint: string) {
    const row = db.prepare(`${discoverySelect} WHERE d.mint = ? AND f.explorer_id = d.explorer_id`).get(mint) as DiscoveryRow | undefined;
    return row ? discovery(row) : null;
  }

  function finding(id: string, mint: string): Finding {
    const detail = species(mint);
    const firstDiscovery = first(mint);
    const row = db.prepare(`${discoverySelect} WHERE d.mint = ? AND d.explorer_id = ?`).get(mint, id) as DiscoveryRow | undefined;
    if (!detail || !row || !firstDiscovery) throw new StoreError("undiscovered");
    const collected = Boolean(db.prepare("SELECT 1 FROM collections WHERE explorer_id = ? AND mint = ?").get(id, mint));
    return { detail, discovery: discovery(row), first: firstDiscovery, collected };
  }

  function collection(id: string, limit = 48, offset = 0): CollectionItem[] {
    const rows = db.prepare(`
      SELECT s.data, s.registered_at, s.current_observation AS observation, c.collected_at, f.explorer_id = c.explorer_id AS first
      FROM collections c JOIN registry s ON s.mint = c.mint JOIN first_discoveries f ON f.mint = c.mint
      WHERE c.explorer_id = ? ORDER BY c.collected_at DESC, c.mint LIMIT ? OFFSET ?
    `).all(id, limit, offset) as CollectionRow[];
    return rows.map((row) => ({ detail: specimen(row), collectedAt: iso(row.collected_at), first: Boolean(row.first) }));
  }

  function daily(now: number): DailyExpedition | null {
    const row = db.prepare("SELECT * FROM daily_expeditions WHERE day = ?").get(expeditionDay(now)) as DailyRow | undefined;
    return row ? { day: row.day, habitat: row.habitat, surveyedAt: row.surveyed_at, signals: JSON.parse(row.signals) as Signal[] } : null;
  }

  function progress(id: string | undefined, now: number): Progress {
    const today = daily(now);
    const habitats: Progress["habitats"] = { shoals: 0, reef: 0, storm: 0, deep: 0 };
    const summary: Progress = {
      total: 0, firsts: 0, expeditions: 0, habitats,
      daily: { day: expeditionDay(now), habitat: expeditionHabitat(now), goal: today?.signals.length ?? 0, seen: [] },
    };
    if (!id) return summary;
    summary.total = Number(db.prepare("SELECT count(*) AS n FROM collections WHERE explorer_id = ?").get(id)?.n ?? 0);
    summary.firsts = Number(db.prepare("SELECT count(*) AS n FROM first_discoveries WHERE explorer_id = ?").get(id)?.n ?? 0);
    const counts = db.prepare(`
      SELECT habitat, count(*) as n FROM (
        SELECT d.mint, d.habitat FROM discoveries d JOIN collections c
          ON d.explorer_id = c.explorer_id AND d.mint = c.mint WHERE c.explorer_id = ?
        UNION SELECT mint, habitat FROM habitat_captures WHERE explorer_id = ?
      ) GROUP BY habitat
    `).all(id, id) as { habitat: Habitat; n: number }[];
    for (const { habitat, n } of counts) habitats[habitat] = n;
    summary.expeditions = Number(db.prepare(`
      SELECT count(*) AS n FROM (
        SELECT e.day FROM daily_captures c JOIN daily_expeditions e ON c.day = e.day
        WHERE c.explorer_id = ? GROUP BY e.day HAVING count(*) = json_array_length(e.signals)
      )
    `).get(id)?.n ?? 0);
    summary.daily.seen = (db.prepare("SELECT mint FROM daily_captures WHERE day = ? AND explorer_id = ?")
      .all(summary.daily.day, id) as { mint: string }[]).map(({ mint }) => mint);
    return summary;
  }

  function recordDiscovery(token: string | undefined, habitat: Habitat, mint: string, invite: string | undefined, now: number, capture: boolean) {
    const expedition = capture ? daily(now) : null;
    const dailyTarget = expedition?.habitat === habitat && expedition.signals.some((signal) => signal.mint === mint);
    if (!dailyTarget && !survey(habitat, now).signals.some((signal) => signal.mint === mint)) throw new StoreError("unavailable");
    const existing = actor(token, now);
    const explorer = existing ?? guest(invite);
    if (existing && !existing.handle && !db.prepare("SELECT 1 FROM discoveries WHERE explorer_id = ?").get(existing.id)) {
      const inviter = invitation(invite);
      if (inviter && inviter !== existing.id) db.prepare("UPDATE explorers SET invited_by = ? WHERE id = ? AND invited_by IS NULL").run(inviter, existing.id);
    }
    const recorded = db.prepare("INSERT OR IGNORE INTO discoveries VALUES (?, ?, ?, ?)").run(mint, explorer.id, habitat, now);
    db.prepare("INSERT OR IGNORE INTO first_discoveries VALUES (?, ?)").run(mint, explorer.id);
    let newCollection = false;
    if (capture) {
      newCollection = db.prepare("INSERT OR IGNORE INTO collections VALUES (?, ?, ?)").run(explorer.id, mint, now).changes === 1;
      db.prepare("INSERT OR IGNORE INTO habitat_captures VALUES (?, ?, ?)").run(explorer.id, mint, habitat);
      if (dailyTarget && expedition) db.prepare("INSERT OR IGNORE INTO daily_captures VALUES (?, ?, ?)").run(expedition.day, explorer.id, mint);
    }
    return {
      finding: { ...finding(explorer.id, mint), newDiscovery: recorded.changes === 1 },
      token: existing ? undefined : session(explorer.id, now), id: explorer.id, newCollection,
    };
  }

  return {
    close: () => db.close(),
    survey,
    daily,
    progress,
    ensureDaily(candidate: Survey, now: number) {
      const existing = daily(now);
      if (existing) return existing;
      if (candidate.habitat !== expeditionHabitat(now) || candidate.status !== "live" || !candidate.observedAt || !candidate.signals.length) return null;
      const day = expeditionDay(now);
      const signals = candidate.signals.map((item) => ({ item, rank: digest(day + ":" + item.mint) }))
        .sort((a, b) => a.rank.localeCompare(b.rank)).slice(0, 3).map(({ item }) => item);
      db.prepare("INSERT OR IGNORE INTO daily_expeditions VALUES (?, ?, ?, ?)")
        .run(day, candidate.habitat, candidate.observedAt, JSON.stringify(signals));
      return daily(now);
    },
    collectedMints(id: string | undefined, mints: string[]) {
      if (!id) return [];
      const lookup = db.prepare("SELECT 1 FROM collections WHERE explorer_id = ? AND mint = ?");
      return mints.filter((mint) => lookup.get(id, mint));
    },
    actor,
    species,
    first,
    collection,
    allow(bucket: string, limit: number, window: number, now: number) {
      db.prepare("DELETE FROM allowances WHERE expires_at <= ?").run(now);
      return takeBucket(bucket, limit, window, now);
    },
    saveSurvey(habitat: Habitat, readings: Reading[], now: number) {
      transaction(() => {
        db.prepare("INSERT INTO surveys VALUES (?, ?, ?) ON CONFLICT(habitat) DO UPDATE SET observed_at = excluded.observed_at, signals = excluded.signals")
          .run(habitat, now, JSON.stringify(readings.map(surveySignal)));
        for (const { species: token, observation } of readings) {
          const registered = db.prepare("INSERT OR IGNORE INTO registry (mint, pool, data, registered_at) VALUES (?, ?, ?, ?)")
            .run(token.mint, token.pool, JSON.stringify(token), now);
          const matchingPool = registered.changes || db.prepare("SELECT 1 FROM registry WHERE mint = ? AND pool = ?").get(token.mint, token.pool);
          if (matchingPool) updateObservation(token.mint, observation, now);
        }
      });
    },
    browse(limit: number, offset: number, search = "") {
      const selection = search.toLowerCase();
      const rows = db.prepare(`
        SELECT data, registered_at, current_observation AS observation FROM registry
        WHERE ? = '' OR mint = ? OR instr(lower(json_extract(data, '$.name')), ?) > 0
          OR instr(lower(json_extract(data, '$.symbol')), ?) > 0
        ORDER BY registered_at DESC, mint LIMIT ? OFFSET ?
      `).all(selection, search, selection, selection, limit, offset) as RegistryRow[];
      return rows.map(specimen);
    },
    guideProgress(explorer: string | undefined, mints: string[]) {
      const total = Number(db.prepare("SELECT count(*) AS n FROM registry").get()?.n ?? 0);
      if (!explorer) return { total, collected: 0, marked: [] as string[] };
      const collected = Number(db.prepare("SELECT count(*) AS n FROM collections WHERE explorer_id = ?").get(explorer)?.n ?? 0);
      const lookup = db.prepare("SELECT 1 FROM collections WHERE explorer_id = ? AND mint = ?");
      return { total, collected, marked: mints.filter((mint) => lookup.get(explorer, mint)) };
    },
    inviter(code: string) {
      const id = invitation(code);
      return id ? db.prepare("SELECT handle FROM explorers WHERE id = ?").get(id)?.handle as string : undefined;
    },
    history(mint: string, limit: number, offset: number) {
      return (db.prepare(`${discoverySelect} WHERE d.mint = ?
        ORDER BY d.discovered_at DESC, d.rowid DESC LIMIT ? OFFSET ?`).all(mint, limit, offset) as DiscoveryRow[]).map(discovery);
    },
    profile(handle: string, limit: number, offset: number) {
      const explorer = db.prepare("SELECT id, handle, invite FROM explorers WHERE handle = ?").get(handle) as Actor | undefined;
      if (!explorer) return undefined;
      const trail = db.prepare(`
        SELECT d.mint, child.handle, d.habitat, d.discovered_at, f.explorer_id = d.explorer_id AS first,
          json_extract(s.data, '$.name') AS name
        FROM explorers child JOIN discoveries d ON d.explorer_id = child.id JOIN registry s ON s.mint = d.mint
        JOIN first_discoveries f ON f.mint = d.mint WHERE child.invited_by = ?
        ORDER BY d.discovered_at DESC, d.rowid DESC LIMIT 18
      `).all(explorer.id) as TrailRow[];
      return { handle, invite: explorer.invite, collection: collection(explorer.id, limit, offset),
        trail: trail.map((row) => ({ ...discovery(row), name: row.name })) };
    },
    discover(token: string | undefined, habitat: Habitat, mint: string, invite: string | undefined, now: number) {
      return transaction(() => {
        const result = recordDiscovery(token, habitat, mint, invite, now, false);
        return { finding: result.finding, token: result.token };
      });
    },
    capture(token: string | undefined, habitat: Habitat, mint: string, invite: string | undefined, now: number) {
      return transaction(() => {
        const result = recordDiscovery(token, habitat, mint, invite, now, true);
        const caught: Catch = { ...result.finding, newCollection: result.newCollection, progress: progress(result.id, now) };
        return { finding: caught, token: result.token };
      });
    },
    collect(token: string | undefined, mint: string, now: number) {
      return transaction(() => {
        const explorer = actor(token, now);
        if (!explorer) throw new StoreError("session");
        finding(explorer.id, mint);
        db.prepare("INSERT OR IGNORE INTO collections VALUES (?, ?, ?)").run(explorer.id, mint, now);
        return finding(explorer.id, mint);
      });
    },
    register(token: string | undefined, handle: string, password: string, from: string | undefined, now: number) {
      return transaction(() => {
        if (db.prepare("SELECT 1 FROM explorers WHERE handle = ?").get(handle)) throw new StoreError("handle");
        const existing = actor(token, now);
        if (existing?.handle) throw new StoreError("session");
        const explorer = existing ?? guest(from);
        db.prepare("UPDATE explorers SET handle = ?, password = ? WHERE id = ?").run(handle, password, explorer.id);
        db.prepare("DELETE FROM sessions WHERE explorer_id = ?").run(explorer.id);
        return session(explorer.id, now);
      });
    },
    credential(handle: string) {
      return db.prepare("SELECT id, password FROM explorers WHERE handle = ?").get(handle) as Credential | undefined;
    },
    login(id: string, now: number) { return transaction(() => session(id, now)); },
    logout(token: string | undefined) {
      if (token && /^[A-Za-z0-9_-]{32}$/.test(token)) db.prepare("DELETE FROM sessions WHERE hash = ?").run(digest(token));
    },
    evolution(mint: string): Evolution {
      const row = db.prepare("SELECT current_observation, current_at, historical FROM registry WHERE mint = ?").get(mint);
      const current = typeof row?.current_observation === "string" ? JSON.parse(row.current_observation) as HabitatObservation : null;
      const historical = typeof row?.historical === "string" ? JSON.parse(row.historical) as Historical : null;
      const earlier = typeof row?.current_at === "number" ? db.prepare(`
        SELECT data FROM observations WHERE mint = ? AND observed_at <= ? ORDER BY observed_at DESC LIMIT 1
      `).get(mint, row.current_at - SURVEY_TTL)?.data : undefined;
      return { current, earlier: typeof earlier === "string" ? JSON.parse(earlier) as HabitatObservation : null, historical };
    },
    tracked(now: number, preferred: string) {
      return db.prepare(`
        SELECT mint, pool FROM registry s
        WHERE (s.current_at IS NULL OR s.current_at < ?) AND (s.mint = ? OR EXISTS (SELECT 1 FROM discoveries WHERE mint = s.mint))
        ORDER BY (s.mint = ?) DESC, s.current_at LIMIT 20
      `).all(now - SURVEY_TTL, preferred, preferred) as { mint: string; pool: string }[];
    },
    saveObservations(readings: Map<string, HabitatObservation>, now: number) {
      transaction(() => { for (const [mint, observation] of readings) updateObservation(mint, observation, now); });
    },
    historicalDue(mint: string, now: number) {
      return Boolean(db.prepare("SELECT 1 FROM registry WHERE mint = ? AND (historical_at IS NULL OR historical_at < ?)")
        .get(mint, now - 6 * 3600_000));
    },
    saveHistorical(mint: string, historical: Historical | null, now: number) {
      db.prepare("UPDATE registry SET historical = COALESCE(?, historical), historical_at = ? WHERE mint = ?")
        .run(historical ? JSON.stringify(historical) : null, now, mint);
    },
    reserveProvider(job: string, now: number) {
      return transaction(() => {
        db.prepare("DELETE FROM provider_jobs WHERE available_at <= ?").run(now);
        if (db.prepare("SELECT 1 FROM provider_jobs WHERE job IN (?, 'cooldown')").get(job)) return false;
        const exhausted = db.prepare(`
          SELECT 1 FROM allowances WHERE expires_at > ? AND
          ((bucket = 'provider:day' AND count >= 320) OR (bucket = 'provider:minute' AND count >= 12))
        `).get(now);
        if (exhausted) return false;
        takeBucket("provider:day", 320, 86_400_000, now);
        takeBucket("provider:minute", 12, 60_000, now);
        db.prepare("INSERT INTO provider_jobs VALUES (?, ?)").run(job, now + 30_000);
        return true;
      });
    },
    finishProvider(job: string, waitUntil: number, retryAt: number | null) {
      transaction(() => {
        db.prepare("UPDATE provider_jobs SET available_at = ? WHERE job = ?").run(waitUntil, job);
        if (retryAt !== null) db.prepare(`
          INSERT INTO provider_jobs VALUES ('cooldown', ?) ON CONFLICT(job) DO UPDATE SET available_at = MAX(available_at, excluded.available_at)
        `).run(retryAt);
      });
    },
  };
}

let store: ReturnType<typeof openStore> | undefined;
export const getStore = () => store ??= openStore(resolve(/* turbopackIgnore: true */ process.env.WILD_DB_PATH || "data/wild.sqlite"));
