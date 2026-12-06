import { getStore } from "../../../lib/server/store";
import { opsAuthorized } from "../../../lib/server/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!opsAuthorized(request)) return new Response(null, { status: 404, headers });
  const store = await getStore();
  return Response.json({ schema: await store.ready(), ...await store.metrics(Date.now()) }, { headers });
}
