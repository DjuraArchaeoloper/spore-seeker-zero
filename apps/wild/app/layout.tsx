import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Footer, Topbar } from "./Shell";
import "./wild.css";
import "./game.css";
import "./living.css";

export const metadata: Metadata = {
  title: { default: "SPØR WILD · The Wilds", template: "%s · SPØR WILD" },
  description: "Every token is a species. Dive into alien waters and collect the life you discover.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><Topbar />{children}<Footer /></body></html>;
}
