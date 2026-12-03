import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./wild.css";

export const metadata: Metadata = {
  title: "SPØR WILD · First Contact",
  description: "Find and collect alien species in a living field of real Solana tokens.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
