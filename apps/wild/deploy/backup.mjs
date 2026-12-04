import { randomUUID } from "node:crypto";
import { chmod, link, mkdir, readdir, realpath, stat, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

const DAY = 86_400_000;
const APP_ID = 0x53505744;
const SCHEMA = 1;
const prefix = "wild-";
const pattern = /^wild-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z\.sqlite$/;

function check(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec("PRAGMA busy_timeout=5000");
    const app = db.prepare("PRAGMA application_id").get().application_id;
    const version = db.prepare("PRAGMA user_version").get().user_version;
    const matchingTables = db.prepare(
      "SELECT count(*) AS n FROM sqlite_schema WHERE type = 'table' AND name IN ('explorers','registry','discoveries','collections','first_discoveries')",
    ).get().n;
    if (matchingTables !== 5 || (app !== APP_ID && (app !== 0 || version !== 0)) || version > SCHEMA) {
      throw new Error("Unrecognized or incompatible WILD database.");
    }
    if (db.prepare("PRAGMA quick_check").get().quick_check !== "ok" || db.prepare("PRAGMA foreign_key_check").get()) {
      throw new Error("SQLite integrity or foreign-key check failed.");
    }
    return { schema: version };
  } finally { db.close(); }
}

async function snapshot(source, destination, online) {
  const input = await realpath(source);
  const output = resolve(destination);
  if (input === output) throw new Error("Use a new destination.");
  await mkdir(dirname(output), { recursive: true, mode: 0o700 });
  const staged = output + "." + randomUUID() + ".partial";
  // The recovery source is checked before copying. Online WILD is checked at the snapshot boundary.
  if (!online) check(input);
  const db = new DatabaseSync(input, { readOnly: true });
  try {
    db.exec("PRAGMA busy_timeout=5000");
    await backup(db, staged, { rate: 200 });
    const verified = check(staged);
    await chmod(staged, 0o600);
    await link(staged, output); // A second backup or restore never replaces an existing file.
    return { ...verified, bytes: (await stat(output)).size };
  } finally {
    db.close();
    await unlink(staged).catch((error) => { if (error.code !== "ENOENT") throw error; });
  }
}

const [action, first, second] = process.argv.slice(2);
try {
  process.umask(0o077);
  if (action === "check" && first && !second) {
    console.log(JSON.stringify({ event: "backup.checked", ...check(first) }));
  } else if (action === "restore" && first && second) {
    console.log(JSON.stringify({ event: "backup.restored", ...await snapshot(first, second, false) }));
  } else if ((action === "backup" || action === "rotate") && first && !second && process.env.WILD_DB_PATH) {
    const name = prefix + new Date().toISOString().replace(/[:.]/g, "-") + ".sqlite";
    const target = action === "rotate" ? join(first, name) : first;
    const result = await snapshot(process.env.WILD_DB_PATH, target, true);
    if (action === "rotate") for (const entry of await readdir(first, { withFileTypes: true })) {
      if (!entry.isFile() || !pattern.test(entry.name)) continue;
      const pathname = join(first, entry.name);
      if ((await stat(pathname)).mtimeMs < Date.now() - 14 * DAY) await unlink(pathname);
    }
    console.log(JSON.stringify({ event: "backup.created", ...result }));
  } else {
    throw new Error("Use: check BACKUP | restore BACKUP NEW_DB | backup PATH | rotate BACKUP_DIR");
  }
} catch (error) {
  console.error(JSON.stringify({ event: "backup.failed", reason: error instanceof Error && "code" in error ? error.code : "validation" }));
  process.exitCode = 1;
}
