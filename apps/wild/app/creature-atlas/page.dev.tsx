import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Atlas } from "../../creatures/Atlas";
import "../../creatures/atlas.css";

export const metadata: Metadata = {
  title: "The Creature Atlas",
  robots: { index: false, follow: false },
};

export default function CreatureAtlasPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Atlas />;
}
