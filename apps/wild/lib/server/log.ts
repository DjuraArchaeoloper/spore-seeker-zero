export function log(level: "info" | "warn" | "error", event: string, facts: Record<string, string | number | boolean> = {}) {
  console[level](JSON.stringify({ service: "wild", time: new Date().toISOString(), level, event, ...facts }));
}
