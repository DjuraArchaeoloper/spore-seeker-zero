import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isCanonicalSolanaAddress } from "@spore/shared/habitat";
import { ParityPlate } from "../../creatures/ParityPlate";

export const metadata: Metadata = { title: "Parity plate", robots: { index: false, follow: false } };

/** Development only: /parity?mint=<mint>&size=300&px=<device pixels>. Used for web-vs-Seeker parity screenshots. */
export default async function ParityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { mint, size, px } = await searchParams;
  if (!isCanonicalSolanaAddress(mint)) notFound();
  const units = Math.min(600, Math.max(50, Number(size) || 300));
  const pixels = Math.min(2400, Math.max(50, Number(px) || units));
  return <ParityPlate mint={mint} size={units} px={pixels} />;
}
