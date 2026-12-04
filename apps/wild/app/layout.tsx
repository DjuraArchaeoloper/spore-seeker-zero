import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Footer, Topbar } from "./Shell";
import "./wild.css";
import "./game.css";
import "./living.css";
import "./cabinet.css";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#090e2d" };

export const metadata: Metadata = {
  title: { default: "SPØR WILD · The Wilds", template: "%s · SPØR WILD" },
  description: "Every token is a species. Dive into alien waters and collect the life you discover.",
  applicationName: "SPØR WILD",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "SPØR WILD", statusBarStyle: "black-translucent" },
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><Topbar />{children}<Footer /></body></html>;
}
