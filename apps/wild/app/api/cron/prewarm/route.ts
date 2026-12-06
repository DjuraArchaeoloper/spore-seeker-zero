import { timingSafeEqual } from "node:crypto";
import { prewarm } from "../../../../lib/server/provider";
import { log } from "../../../../lib/server/log";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const provided = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 32) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(provided);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * Scheduled by vercel.json. Surveys every habitat that is not live and refreshes the stalest pinned pools, inside the
 * same database-counted CoinGecko budget as on-demand play, so the first player of the day meets a populated world.
 */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!authorized(request)) return new Response(null, { status: 404, headers });
  try {
    const result = await prewarm();
    log("info", "cron.prewarm", { durationMs: result.durationMs, live: result.habitats.filter(({ status }) => status === "live").length });
    return Response.json(result, { headers });
  } catch (error) {
    log("error", "cron.prewarm_failed", { reason: error instanceof Error ? error.name : "unknown" });
    return Response.json({ error: "Prewarm failed." }, { status: 503, headers });
  }
}
