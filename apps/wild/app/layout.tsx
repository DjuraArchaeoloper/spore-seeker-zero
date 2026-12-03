import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Footer, Topbar } from "./Shell";
import "./wild.css";

export const metadata: Metadata = {
  title: { default: "SPØR WILD · The Wilds", template: "%s · SPØR WILD" },
  description: "Follow a trail, meet a new species, and bring its story home.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><Topbar />{children}<Footer /></body></html>;
}
