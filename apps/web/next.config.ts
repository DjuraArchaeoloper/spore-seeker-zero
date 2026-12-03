import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  return {
    transpilePackages: ["@spore/shared"],
    // Development-only entry points never enter the production route graph.
    ...(phase === PHASE_DEVELOPMENT_SERVER ? {
      pageExtensions: ["dev.tsx", "tsx", "ts", "jsx", "js"],
    } : {}),
  };
}
