import type { Metadata } from "next";
import { siteOrigin } from "./security";

export function sharingMetadata(path: string, title: string, description: string, privateIndex = false): Metadata {
  const origin = siteOrigin();
  const canonical = origin ? new URL(path, origin) : undefined;
  const image = origin ? new URL("/share/wild-v3.jpg", origin) : undefined;
  const pictures = image ? [{ url: image, width: 1200, height: 630, alt: "SPØR WILD. Every Solana token is a creature to catch." }] : undefined;
  return {
    title, description,
    alternates: canonical ? { canonical } : undefined,
    openGraph: { type: "website", siteName: "SPØR WILD", title, description, url: canonical, images: pictures },
    twitter: { card: "summary_large_image", title, description, images: pictures },
    robots: privateIndex ? { index: false, follow: true } : undefined,
  };
}
