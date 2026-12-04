import { after, NextRequest, NextResponse } from "next/server";
import { isHabitat } from "../../../lib/ecosystem";
import type { DiveSurvey } from "../../../lib/play";
import { getSurvey } from "../../../lib/server/provider";
import { getStore, SESSION_SECONDS } from "../../../lib/server/store";

import { clientBucket, fieldBinding, fieldCookieName, issueSighting, metricsAllowed, needsSessionMigration, newBinding, publicMode, sessionCookie, setSession, siteOrigin } from "../../../lib/server/security";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const habitat = request.nextUrl.searchParams.get("habitat") ?? "shoals";
  if (!isHabitat(habitat)) return Response.json({ error: "Unknown habitat." }, { status: 404 });
  const store = getStore();
  if (publicMode() && !store.allow(`field:${clientBucket(request)}`, 150, 60_000, Date.now())) {
    return Response.json({ error: "The habitat is busy." }, { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
  }
  const survey = await getSurvey(habitat, after);
  const now = Date.now();
  const expedition = store.ensureDaily(survey, now);
  const weekly = store.ensureWeekly(now);
  const weeklyTarget = weekly?.targets.find((target) => target.habitat === habitat);
  const session = sessionCookie(request.cookies);
  const actor = store.actor(session, now);
  if (actor && metricsAllowed(request.headers)) store.recordMetric(actor.id, "returning_explorers", now);
  const priorBinding = fieldBinding(request);
  const binding = priorBinding ?? newBinding();
  const dailySignals = expedition?.habitat === habitat ? expedition.signals : [];
  const signals = [...new Map([...survey.signals, ...dailySignals, ...(weeklyTarget ? [weeklyTarget.signal] : [])].map((signal) => [signal.mint, signal])).values()];
  const shortfall = survey.status === "unavailable" && signals.length > 0;
  const field: DiveSurvey = {
    ...survey, signals, sightings: Object.fromEntries(signals.map(({ mint }) => [mint, issueSighting(binding, habitat, mint, now)])),
    expedition, weeklyTarget: weeklyTarget?.signal ?? null,
    status: shortfall ? "cached" : survey.status,
    observedAt: shortfall ? weeklyTarget?.surveyedAt ?? expedition?.surveyedAt ?? null : survey.observedAt,
    collected: store.collectedMints(actor?.id, signals.map(({ mint }) => mint)),
    progress: store.progress(actor?.id, now),
  };
  const response = NextResponse.json(field, {
    status: field.status === "unavailable" ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
  if (signals.length && !priorBinding) response.cookies.set(fieldCookieName(), binding, {
    httpOnly: true, sameSite: "lax", secure: publicMode(), path: "/", maxAge: 24 * 3600,
  });
  const origin = siteOrigin();
  return actor && session && origin && needsSessionMigration(request) ? setSession(response, session, origin, SESSION_SECONDS) : response;
}
