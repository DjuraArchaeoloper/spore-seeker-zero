import { getStore } from "../../../lib/server/store";
import { opsAuthorized } from "../../../lib/server/security";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!opsAuthorized(request)) return new Response(null, { status: 404, headers });
  const store = getStore();
  return Response.json({ schema: store.ready(), ...store.metrics(Date.now()) }, { headers });
}
