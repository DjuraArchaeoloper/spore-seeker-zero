import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "SPØR WILD", short_name: "SPØR WILD",
    description: "Catch real Solana token creatures, build your collection and compete with friends.",
    start_url: "/", scope: "/", display: "standalone",
    background_color: "#17102c", theme_color: "#17102c",
    icons: [
      { src: "/share/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/share/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/share/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
