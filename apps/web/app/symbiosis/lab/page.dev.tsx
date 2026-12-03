import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function SymbiosisLab({ searchParams }: {
  searchParams: Promise<{ sheet?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { sheet } = await searchParams;
  const { SimulationLab } = await import("./SimulationLab");
  return <SimulationLab initialView={sheet === "conditions" || sheet === "treatments" ? sheet : "specimen"} />;
}
