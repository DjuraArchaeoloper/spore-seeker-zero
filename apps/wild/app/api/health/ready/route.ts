import { getStore } from "../../../../lib/server/store";
import { validateDeployment } from "../../../../lib/server/security";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    validateDeployment();
    await (await getStore()).ready();
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
