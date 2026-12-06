export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.WILD_DEPLOYMENT !== "public") return;
  const { validateDeployment } = await import("./lib/server/security");
  const { getStore } = await import("./lib/server/store");
  const { log } = await import("./lib/server/log");
  validateDeployment();
  await (await getStore()).ready();
  log("info", "runtime.started", { storage: process.env.TURSO_DATABASE_URL?.startsWith("libsql:") ? "turso" : "libsql-file" });
}
