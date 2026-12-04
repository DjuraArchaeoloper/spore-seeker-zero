import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  return {
    transpilePackages: ["@spore/shared"],
    ...(phase === PHASE_DEVELOPMENT_SERVER ? {
      pageExtensions: ["dev.tsx", "tsx", "ts", "jsx", "js"],
    } : {}),
    async headers() {
      return [{
        source: "/menagerie/:cutout",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      }];
    },
    images: {
      deviceSizes: [384, 480, 640, 768, 960, 1200],
      imageSizes: [64, 96, 128, 192, 256],
      minimumCacheTTL: 86400,
    },
  };
}
