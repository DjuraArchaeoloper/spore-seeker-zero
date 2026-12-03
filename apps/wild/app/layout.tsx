import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Footer, Topbar } from "./Shell";
import "./wild.css";

export const metadata: Metadata = {
  title: { default: "SPØR WILD · Field Atlas", template: "%s · SPØR WILD" },
  description: "Explore a living ecosystem of alien species shaped by real Solana currents.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><Topbar />{children}<Footer /></body></html>;
}
