import { isHabitat } from "../../../lib/ecosystem";
import { getSurvey } from "../../../lib/server/provider";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const habitat = new URL(request.url).searchParams.get("habitat") ?? "shoals";
  if (!isHabitat(habitat)) return Response.json({ error: "Unknown habitat." }, { status: 404 });
  const survey = await getSurvey(habitat);
  return Response.json(survey, {
    status: survey.status === "unavailable" ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
