import { createHash, randomBytes } from "node:crypto";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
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
export const SESSION_SECONDS = 30 * 24 * 3600;

type Actor = { id: string; handle: string | null; invite: string };
type Credential = { id: string; password: string };
type RegistryRow = { data: string; registered_at: number; observation: string | null };
type DiscoveryRow = { mint: string; handle: string | null; habitat: Habitat; discovered_at: number; first: number };
type CollectionRow = RegistryRow & { collected_at: number; first: number };
type TrailRow = DiscoveryRow & { name: string };
type SurveyRow = { observed_at: number; signals: string };
type DailyRow = { day: string; habitat: Habitat; surveyed_at: string; signals: string };
export const SCHEMA_VERSION = 1;
export const DATABASE_APPLICATION_ID = 0x53505744;
type Metric = "first_captures" | "returning_explorers" | "species_shares" | "sanctuary_shares" | "spore_shares";
function configuredLimit(value: string | undefined, max: number) {
  return /^\d+$/.test(value ?? "") ? Math.min(max, Math.max(1, Number(value))) : max;
}

const iso = (date: number) => new Date(date).toISOString();
const random = () => randomBytes(24).toString("base64url");
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export class StoreError extends Error {
  readonly code: "unavailable" | "undiscovered" | "handle" | "session" | "sanctuary";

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
  const source = JSON.parse(row.data) as Species;
  const base = { ...source, name: providerText(source.name, 100) || source.mint,
    symbol: providerText(source.symbol, 24) || "—" };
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
  const dailyLimit = configuredLimit(process.env.WILD_PROVIDER_DAILY_LIMIT, 320);
  const minuteLimit = configuredLimit(process.env.WILD_PROVIDER_MINUTE_LIMIT, 12);
  try {
    db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");
    const version = Number(db.prepare("PRAGMA user_version").get()?.user_version);
    const application = Number(db.prepare("PRAGMA application_id").get()?.application_id);
    if (version > SCHEMA_VERSION || (application && application !== DATABASE_APPLICATION_ID)) {
      throw new Error("This SQLite database is not compatible with this release of WILD.");
    }
    if (application === 0 && db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").get() &&
        !db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'explorers'").get()) {
      throw new Error("WILD will not initialize an unrelated database.");
    }
    db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;");
    if (version < SCHEMA_VERSION) transaction(() => db.exec(`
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
    CREATE TABLE IF NOT EXISTS weekly_routes (
      week TEXT PRIMARY KEY, starts_at INTEGER NOT NULL, targets TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS weekly_captures (
      week TEXT NOT NULL REFERENCES weekly_routes(week), explorer_id TEXT NOT NULL,
      mint TEXT NOT NULL, PRIMARY KEY (week, explorer_id, mint),
      FOREIGN KEY (explorer_id, mint) REFERENCES collections(explorer_id, mint)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS weekly_captures_explorer ON weekly_captures(explorer_id, week);
    CREATE TABLE IF NOT EXISTS sanctuaries (
      explorer_id TEXT PRIMARY KEY REFERENCES explorers(id), habitat TEXT NOT NULL,
      published INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sanctuary_residents (
      explorer_id TEXT NOT NULL REFERENCES sanctuaries(explorer_id), mint TEXT NOT NULL,
      slot INTEGER NOT NULL CHECK (slot >= 0 AND slot < ${SANCTUARY_LIMIT}),
      PRIMARY KEY (explorer_id, mint), UNIQUE (explorer_id, slot),
      FOREIGN KEY (explorer_id, mint) REFERENCES collections(explorer_id, mint)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS collections_explorer_date ON collections(explorer_id, collected_at DESC, mint);
    CREATE TABLE IF NOT EXISTS allowances (
      bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS allowance_expiry ON allowances(expires_at);
    CREATE TABLE IF NOT EXISTS provider_jobs (
      job TEXT PRIMARY KEY, available_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS provider_expiry ON provider_jobs(available_at);
    CREATE TABLE IF NOT EXISTS policy_acceptance (
      explorer_id TEXT PRIMARY KEY REFERENCES explorers(id), version TEXT NOT NULL, accepted_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS daily_metrics (
      day TEXT NOT NULL, event TEXT NOT NULL, count INTEGER NOT NULL,
      PRIMARY KEY (day, event)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS daily_metric_events (
      day TEXT NOT NULL, event TEXT NOT NULL, explorer_id TEXT NOT NULL REFERENCES explorers(id),
      PRIMARY KEY (day, event, explorer_id)
    ) STRICT;
    PRAGMA application_id = ${DATABASE_APPLICATION_ID};
    PRAGMA user_version = ${SCHEMA_VERSION};
    `));
  } catch (error) {
    db.close();
    throw error;
  }

  let lastAllowanceCleanup = -Infinity;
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

  function aggregate(event: Metric, now: number) {
    const day = expeditionDay(now);
    db.prepare("DELETE FROM daily_metrics WHERE day < ?").run(expeditionDay(now - 90 * DAY));
    db.prepare(`INSERT INTO daily_metrics VALUES (?, ?, 1)
      ON CONFLICT(day, event) DO UPDATE SET count = count + 1`).run(day, event);
  }

  function recordMetric(id: string, event: Exclude<Metric, "first_captures">, now: number) {
    return transaction(() => {
      const day = expeditionDay(now);
      db.prepare("DELETE FROM daily_metric_events WHERE day < ?").run(expeditionDay(now - DAY));
      if (event === "returning_explorers" && !db.prepare("SELECT 1 FROM collections WHERE explorer_id = ? AND collected_at < ? LIMIT 1")
        .get(id, Date.parse(day))) return;
      if (db.prepare("INSERT OR IGNORE INTO daily_metric_events VALUES (?, ?, ?)").run(day, event, id).changes) aggregate(event, now);
    });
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

  function collection(id: string, limit = 48, offset = 0, search = ""): CollectionItem[] {
    const term = search.toLowerCase();
    const rows = db.prepare(`
      SELECT s.data, s.registered_at, s.current_observation AS observation, c.collected_at, f.explorer_id = c.explorer_id AS first
      FROM collections c JOIN registry s ON s.mint = c.mint JOIN first_discoveries f ON f.mint = c.mint
      WHERE c.explorer_id = ? AND (? = '' OR s.mint = ? OR instr(lower(json_extract(s.data, '$.name')), ?) > 0 OR instr(lower(json_extract(s.data, '$.symbol')), ?) > 0)
      ORDER BY c.collected_at DESC, c.mint LIMIT ? OFFSET ?
    `).all(id, term, search, term, term, limit, offset) as CollectionRow[];
    return rows.map((row) => ({ detail: specimen(row), collectedAt: iso(row.collected_at), first: Boolean(row.first) }));
  }

  function daily(now: number): DailyExpedition | null {
    const row = db.prepare("SELECT * FROM daily_expeditions WHERE day = ?").get(expeditionDay(now)) as DailyRow | undefined;
    return row ? { day: row.day, habitat: row.habitat, surveyedAt: row.surveyed_at, signals: JSON.parse(row.signals) as Signal[] } : null;
  }

  function weekly(now: number): WeeklyRoute | null {
    const row = db.prepare("SELECT week, targets FROM weekly_routes WHERE week = ?").get(weekKey(now));
    return row ? { week: row.week as string, targets: JSON.parse(row.targets as string) as WeeklyTarget[] } : null;
  }

  function ensureWeekly(now: number) {
    const existing = weekly(now);
    if (existing) return existing;
    const week = weekKey(now);
    const starts = weekStart(now);
    const candidates = HABITAT_IDS.map((habitat) => {
      const row = db.prepare("SELECT observed_at, signals FROM surveys WHERE habitat = ? AND observed_at BETWEEN ? AND ?")
        .get(habitat, starts, now) as SurveyRow | undefined;
      if (!row) return [];
      return (JSON.parse(row.signals) as Signal[])
        .map((signal) => ({ habitat, surveyedAt: iso(row.observed_at), signal, key: digest(`${week}:${habitat}:${signal.mint}`) }))
        .sort((a, b) => a.key.localeCompare(b.key))
        .map(({ habitat: water, surveyedAt, signal }) => ({ habitat: water, surveyedAt, signal }));
    });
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
    db.prepare("INSERT OR IGNORE INTO weekly_routes VALUES (?, ?, ?)").run(week, starts, JSON.stringify(targets));
    return weekly(now);
  }

  function sanctuary(id: string): Sanctuary {
    const row = db.prepare("SELECT habitat, published FROM sanctuaries WHERE explorer_id = ?").get(id);
    const residents = db.prepare(`SELECT r.data, r.registered_at, r.current_observation AS observation
      FROM sanctuary_residents s JOIN registry r ON r.mint = s.mint WHERE s.explorer_id = ? ORDER BY s.slot`).all(id) as RegistryRow[];
    return { habitat: row?.habitat as Habitat ?? "reef", published: Boolean(row?.published), residents: residents.map(specimen) };
  }

  function leaders(now: number, period: "global" | "weekly"): BoardEntry[] {
    const start = period === "weekly" ? weekStart(now) : 0;
    return db.prepare(`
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
        SELECT e.handle, COALESCE(n.finds, 0) AS finds, COALESCE(n.firsts, 0) AS firsts,
          COALESCE(h.habitats, 0) AS habitats, COALESCE(r.routes, 0) AS routes
        FROM explorers e LEFT JOIN entries n ON n.explorer_id = e.id
        LEFT JOIN habit_totals h ON h.explorer_id = e.id LEFT JOIN routes r ON r.explorer_id = e.id WHERE e.handle IS NOT NULL
      ), scores AS (
        SELECT *, finds * ${POINTS.find} + firsts * ${POINTS.first} + habitats * ${POINTS.habitat} + routes * ${POINTS.weekly} AS score FROM totals
      )
      SELECT handle, finds, firsts, habitats, routes, score, RANK() OVER (ORDER BY score DESC) AS place
      FROM scores WHERE score > 0 ORDER BY score DESC, handle LIMIT 50
    `).all(start, now, start, now, start, now) as BoardEntry[];
  }

  function collectionWatch(id: string, now: number): CollectionWatch {
    const totals = { fresh: 0, cached: 0, unavailable: 0 };
    const rows = db.prepare(`
      SELECT CASE WHEN r.current_at BETWEEN ? AND ? THEN 'fresh'
                  WHEN r.current_at BETWEEN ? AND ? THEN 'cached' ELSE 'unavailable' END AS status, count(*) AS count
      FROM collections c JOIN registry r ON r.mint = c.mint WHERE c.explorer_id = ? GROUP BY status
    `).all(now - FRESH_FOR + 1, now, now - DAY + 1, now, id) as { status: keyof typeof totals; count: number }[];
    for (const row of rows) totals[row.status] = row.count;
    const candidates = db.prepare(`
      SELECT r.mint, json_extract(r.data, '$.name') AS name, r.current_observation AS current,
        (SELECT o.data FROM observations o WHERE o.mint = r.mint AND o.observed_at <= r.current_at - ?
         AND o.observed_at >= r.current_at - ? ORDER BY o.observed_at DESC LIMIT 1) AS earlier
      FROM collections c JOIN registry r ON r.mint = c.mint
      WHERE c.explorer_id = ? AND r.current_at > ? AND r.current_at <= ? ORDER BY r.current_at DESC LIMIT 100
    `).all(FRESH_FOR, WEEK, id, now - DAY, now) as { mint: string; name: string; current: string; earlier: string | null }[];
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

  function progress(id: string | undefined, now: number): Progress {
    const today = daily(now);
    const route = weekly(now);
    const habitats: Progress["habitats"] = { shoals: 0, reef: 0, storm: 0, deep: 0 };
    const summary: Progress = {
      total: 0, firsts: 0, expeditions: 0, habitats,
      weekly: { week: weekKey(now), seen: [], goal: route?.targets.length ?? 0, completed: 0 },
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
    summary.weekly.seen = (db.prepare("SELECT mint FROM weekly_captures WHERE week = ? AND explorer_id = ?")
      .all(summary.weekly.week, id) as { mint: string }[]).map(({ mint }) => mint);
    summary.weekly.completed = Number(db.prepare(`
      SELECT count(*) AS n FROM (
        SELECT c.week FROM weekly_captures c JOIN weekly_routes w ON w.week = c.week
        WHERE c.explorer_id = ? GROUP BY c.week HAVING count(*) = json_array_length(w.targets)
      )
    `).get(id)?.n ?? 0);
    return summary;
  }

  function recordDiscovery(token: string | undefined, habitat: Habitat, mint: string, invite: string | undefined, now: number, capture: boolean) {
    const expedition = capture ? daily(now) : null;
    const dailyTarget = expedition?.habitat === habitat && expedition.signals.some((signal) => signal.mint === mint);
    const route = capture ? weekly(now) : null;
    const weeklyTarget = route?.targets.some((target) => target.habitat === habitat && target.signal.mint === mint);
    if (!dailyTarget && !weeklyTarget && !survey(habitat, now).signals.some((signal) => signal.mint === mint)) throw new StoreError("unavailable");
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
      if (weeklyTarget && route) db.prepare("INSERT OR IGNORE INTO weekly_captures VALUES (?, ?, ?)").run(route.week, explorer.id, mint);
    }
    return {
      finding: { ...finding(explorer.id, mint), newDiscovery: recorded.changes === 1 },
      token: existing ? undefined : session(explorer.id, now), id: explorer.id, newCollection,
    };
  }

  return {
    close: () => db.close(),
    ready() {
      const version = Number(db.prepare("PRAGMA user_version").get()?.user_version);
      if (version !== SCHEMA_VERSION || !db.prepare("SELECT EXISTS (SELECT 1 FROM registry)").get()) throw new Error("WILD storage is unavailable.");
      return version;
    },
    recordMetric,
    metrics(now: number) {
      const budget = db.prepare("SELECT bucket, count, expires_at AS resetsAt FROM allowances WHERE bucket IN ('provider:minute', 'provider:day') AND expires_at > ?").all(now);
      const cooldown = db.prepare("SELECT available_at AS until FROM provider_jobs WHERE job = 'cooldown' AND available_at > ?").get(now);
      return { budget, limits: { minute: minuteLimit, day: dailyLimit }, cooldown: cooldown?.until ?? null,
        surveys: HABITAT_IDS.map((id) => { const { status, observedAt } = survey(id, now); return { habitat: id, status, observedAt }; }),
        events: db.prepare("SELECT day, event, count FROM daily_metrics WHERE day >= ? ORDER BY day DESC, event").all(expeditionDay(now - 30 * DAY)) };
    },
    hasCollection(id: string) {
      return Boolean(db.prepare("SELECT 1 FROM collections WHERE explorer_id = ? LIMIT 1").get(id));
    },
    survey,
    daily,
    weekly,
    ensureWeekly,
    leaders,
    sanctuary,
    collectionWatch,
    publicSanctuary(handle: string): Sanctuary | null {
      const rows = db.prepare(`SELECT s.habitat, r.data, r.registered_at, r.current_observation AS observation
        FROM sanctuaries s JOIN explorers e ON s.explorer_id = e.id
        LEFT JOIN sanctuary_residents f ON f.explorer_id = s.explorer_id LEFT JOIN registry r ON r.mint = f.mint
        WHERE e.handle = ? AND s.published = 1 ORDER BY f.slot`).all(handle) as
        ({ habitat: Habitat } & (RegistryRow | { data: null; registered_at: null; observation: null }))[];
      if (!rows.length) return null;
      return { habitat: rows[0].habitat, published: true, residents: rows.flatMap((row) => row.data !== null ? [specimen(row)] : []) };
    },
    saveSanctuary(token: string | undefined, habitat: Habitat, mints: string[], publish: boolean, now: number) {
      return transaction(() => {
        const owner = actor(token, now);
        if (!owner) throw new StoreError("session");
        const found = db.prepare("SELECT 1 FROM collections WHERE explorer_id = ? AND mint = ?");
        if (mints.length > SANCTUARY_LIMIT || mints.length !== new Set(mints).size
          || (publish && !owner.handle) || mints.some((mint) => !found.get(owner.id, mint))) throw new StoreError("sanctuary");
        db.prepare(`INSERT INTO sanctuaries VALUES (?, ?, ?)
          ON CONFLICT(explorer_id) DO UPDATE SET habitat = excluded.habitat, published = excluded.published`)
          .run(owner.id, habitat, Number(publish));
        db.prepare("DELETE FROM sanctuary_residents WHERE explorer_id = ?").run(owner.id);
        const add = db.prepare("INSERT INTO sanctuary_residents VALUES (?, ?, ?)");
        mints.forEach((mint, slot) => add.run(owner.id, mint, slot));
        return sanctuary(owner.id);
      });
    },
    trackedCollection(id: string, now: number) {
      return db.prepare(`SELECT r.mint, r.pool FROM collections c JOIN registry r ON r.mint = c.mint
        WHERE c.explorer_id = ? AND (r.current_at IS NULL OR r.current_at < ?)
        ORDER BY r.current_at, r.mint LIMIT 20`).all(id, now - FRESH_FOR) as { mint: string; pool: string }[];
    },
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
      if (now - lastAllowanceCleanup >= 60_000) {
        db.prepare("DELETE FROM allowances WHERE expires_at <= ?").run(now);
        lastAllowanceCleanup = now;
      }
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
    browse(limit: number, offset: number, search = "", missingFor?: string) {
      const selection = search.toLowerCase();
      const rows = db.prepare(`
        SELECT data, registered_at, current_observation AS observation FROM registry r
        WHERE (? = '' OR mint = ? OR instr(lower(json_extract(data, '$.name')), ?) > 0
          OR instr(lower(json_extract(data, '$.symbol')), ?) > 0)
        AND (? IS NULL OR NOT EXISTS (SELECT 1 FROM collections c WHERE c.explorer_id = ? AND c.mint = r.mint))
        ORDER BY registered_at DESC, mint LIMIT ? OFFSET ?
      `).all(selection, search, selection, selection, missingFor ?? null, missingFor ?? null, limit, offset) as RegistryRow[];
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
      return { handle, invite: explorer.invite, progress: progress(explorer.id, Date.now()),
        hasSanctuary: Boolean(db.prepare("SELECT 1 FROM sanctuaries WHERE explorer_id = ? AND published = 1").get(explorer.id)), collection: collection(explorer.id, limit, offset),
        trail: trail.map((row) => ({ ...discovery(row), name: providerText(row.name, 100) || row.mint })) };
    },
    discover(token: string | undefined, habitat: Habitat, mint: string, invite: string | undefined, now: number) {
      return transaction(() => {
        const result = recordDiscovery(token, habitat, mint, invite, now, false);
        return { finding: result.finding, token: result.token };
      });
    },
    capture(token: string | undefined, habitat: Habitat, mint: string, invite: string | undefined, now: number, measure = false) {
      return transaction(() => {
        const result = recordDiscovery(token, habitat, mint, invite, now, true);
        const caught: Catch = { ...result.finding, newCollection: result.newCollection, progress: progress(result.id, now) };
        if (measure && caught.newCollection && caught.progress.total === 1) aggregate("first_captures", now);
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
    register(token: string | undefined, handle: string, password: string, from: string | undefined, now: number, policy?: string) {
      return transaction(() => {
        if (db.prepare("SELECT 1 FROM explorers WHERE handle = ?").get(handle)) throw new StoreError("handle");
        const existing = actor(token, now);
        if (existing?.handle) throw new StoreError("session");
        const explorer = existing ?? guest(from);
        db.prepare("UPDATE explorers SET handle = ?, password = ? WHERE id = ?").run(handle, password, explorer.id);
        db.prepare("DELETE FROM sessions WHERE explorer_id = ?").run(explorer.id);
        if (policy) db.prepare("INSERT INTO policy_acceptance VALUES (?, ?, ?)").run(explorer.id, policy, now);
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
          ((bucket = 'provider:day' AND count >= ?) OR (bucket = 'provider:minute' AND count >= ?))
        `).get(now, dailyLimit, minuteLimit);
        if (exhausted) return false;
        takeBucket("provider:day", dailyLimit, DAY, now);
        takeBucket("provider:minute", minuteLimit, 60_000, now);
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
