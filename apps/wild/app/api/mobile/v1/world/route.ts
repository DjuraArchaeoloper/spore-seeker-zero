import { after } from "next/server";
import { world } from "../../../../../lib/server/mobile-api";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const GET = (request: Request) => world(request, after);
