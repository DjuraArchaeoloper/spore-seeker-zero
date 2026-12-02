import { connectToDatabase } from "../../../../../src/db/mongoose";
import { getCronSecret } from "../../../../../src/env";
import { isBearerSecretAuthorized } from "../../../../../src/http/bearerSecret";
import { jsonError, jsonOk } from "../../../../../src/http/responses";
import { maintainHabitats } from "../../../../../src/symbiosis/maintenance";
import { habitatConfig } from "../../../../../src/symbiosis/store";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    if (!isBearerSecretAuthorized(request, getCronSecret())) {
      return jsonError(401, "unauthorized", "Unauthorized.");
    }
    const config = habitatConfig();
    if (!config) return jsonOk({ ran: false });

    await connectToDatabase();
    const report = await maintainHabitats(config, process.env.COINGECKO_API_KEY?.trim());
    return jsonOk(report, report.failures?.length ? 503 : 200);
  } catch {
    return jsonError(503, "server_misconfigured", "Habitat maintenance is unavailable.");
  }
}
