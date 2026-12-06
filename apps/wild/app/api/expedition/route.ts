import { NextRequest } from "next/server";
import { surveyWeekly } from "../../../lib/server/provider";
import { getStore } from "../../../lib/server/store";
import { sessionCookie } from "../../../lib/server/security";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const route = await surveyWeekly();
  const now = Date.now();
  const store = await getStore();
  const actor = await store.actor(sessionCookie(request.cookies), now);
  const progress = (await store.progress(actor?.id, now)).weekly;
  return Response.json({ route: route?.week === progress.week ? route : null, progress }, {
    headers: { "Cache-Control": "no-store" },
  });
}
