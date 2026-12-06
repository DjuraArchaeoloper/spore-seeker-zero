import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  return {
    poweredByHeader: false,
    ...(process.env.WILD_STANDALONE === "1" ? {
      output: "standalone",
      outputFileTracingRoot: fileURLToPath(new URL("../../", import.meta.url)),
    } : {}),
    transpilePackages: ["@spore/shared"],
    // libsql ships native bindings per platform; keep it out of the server bundle.
    serverExternalPackages: ["@libsql/client", "libsql"],
    ...(phase === PHASE_DEVELOPMENT_SERVER ? {
      pageExtensions: ["dev.tsx", "tsx", "ts", "jsx", "js"],
    } : {}),
    async headers() {
      return [
        { source: "/:path*", headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ] },
        { source: "/menagerie/:cutout", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      ];
    },
    images: {
      deviceSizes: [384, 480, 640, 768, 960, 1200],
      imageSizes: [64, 96, 128, 192, 256],
      minimumCacheTTL: 86400,
    },
  };
}
