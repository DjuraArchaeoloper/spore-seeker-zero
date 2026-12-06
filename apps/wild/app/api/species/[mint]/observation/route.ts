import { isCanonicalSolanaAddress } from "@spore/shared/habitat";
import { refreshEvolution } from "../../../../../lib/server/provider";
import { getStore } from "../../../../../lib/server/store";

export const dynamic = "force-dynamic";

export async function GET(_: Request, context: { params: Promise<{ mint: string }> }) {
  const { mint } = await context.params;
  if (!isCanonicalSolanaAddress(mint) || !(await getStore()).species(mint)) {
    return Response.json({ error: "Unknown species." }, { status: 404 });
  }
  return Response.json(await refreshEvolution(mint), { headers: { "Cache-Control": "no-store" } });
}
