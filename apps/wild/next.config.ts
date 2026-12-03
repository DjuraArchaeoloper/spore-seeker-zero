import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@spore/shared"],
  images: {
    deviceSizes: [384, 480, 640, 768, 960, 1200],
    imageSizes: [64, 96, 128, 192, 256],
    minimumCacheTTL: 86400,
  },
};

export default config;
