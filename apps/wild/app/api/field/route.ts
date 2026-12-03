import { getField } from "../../../lib/field";

export const dynamic = "force-dynamic";

export async function GET() {
  const field = await getField();
  const headers = { "Cache-Control": "no-store" };

  return field
    ? Response.json(field, { headers })
    : Response.json({ error: "The signal is down." }, { status: 503, headers });
}
