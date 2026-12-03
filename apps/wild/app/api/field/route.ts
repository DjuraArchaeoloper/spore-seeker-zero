import { NextRequest } from "next/server";
import { isHabitat } from "../../../lib/ecosystem";
import type { DiveSurvey } from "../../../lib/play";
import { getSurvey } from "../../../lib/server/provider";
import { EXPLORER_COOKIE, getStore } from "../../../lib/server/store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const habitat = request.nextUrl.searchParams.get("habitat") ?? "shoals";
  if (!isHabitat(habitat)) return Response.json({ error: "Unknown habitat." }, { status: 404 });
  const survey = await getSurvey(habitat);
  const store = getStore();
  const now = Date.now();
  const expedition = store.ensureDaily(survey, now);
  const actor = store.actor(request.cookies.get(EXPLORER_COOKIE)?.value, now);
  const dailySignals = expedition?.habitat === habitat ? expedition.signals : [];
  const signals = [...new Map([...survey.signals, ...dailySignals].map((signal) => [signal.mint, signal])).values()];
  const shortfall = survey.status === "unavailable" && dailySignals.length > 0;
  const field: DiveSurvey = {
    ...survey, signals, expedition,
    status: shortfall ? "cached" : survey.status,
    observedAt: shortfall ? expedition?.surveyedAt ?? null : survey.observedAt,
    collected: store.collectedMints(actor?.id, signals.map(({ mint }) => mint)),
    progress: store.progress(actor?.id, now),
  };
  return Response.json(field, {
    status: field.status === "unavailable" ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
