import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Footer, Topbar } from "./Shell";
import "./wild.css";
import "./game.css";
import "./living.css";
import "./cabinet.css";
import "./catch.css";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#17102c" };

export const metadata: Metadata = {
  title: { default: "SPØR WILD · The Wilds", template: "%s · SPØR WILD" },
  description: "Every Solana token is a creature. Catch real species, build your collection and compete with friends. Free to play, no wallet needed.",
  applicationName: "SPØR WILD",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "SPØR WILD", statusBarStyle: "black-translucent" },
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><Topbar />{children}<Footer /></body></html>;
}
