import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "SPØR WILD", short_name: "SPØR WILD",
    description: "Explore living habitats and collect the life you discover.",
    start_url: "/", scope: "/", display: "standalone",
    background_color: "#09120f", theme_color: "#09120f",
    icons: [
      { src: "/share/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/share/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/share/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
