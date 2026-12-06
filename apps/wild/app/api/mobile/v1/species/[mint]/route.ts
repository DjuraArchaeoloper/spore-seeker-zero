import { species } from "../../../../../../lib/server/mobile-api";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const GET = async (request: Request, context: { params: Promise<{ mint: string }> }) => species(request, (await context.params).mint);
