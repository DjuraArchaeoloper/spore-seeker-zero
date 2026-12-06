import { publicMode } from "../lib/server/security";
import { sharingMetadata } from "../lib/server/metadata";
import { isHabitat } from "../lib/ecosystem";
import { getStore } from "../lib/server/store";
import { Wild } from "./Wild";

export function generateMetadata() {
  return { ...sharingMetadata("/", "SPØR WILD", "Every Solana token is a creature. Catch, collect and compete. Free to play, no wallet needed."),
    title: { absolute: "SPØR WILD" } };
}

export default async function Page({ searchParams }: {
  searchParams: Promise<{ habitat?: string; spore?: string }>;
}) {
  const query = await searchParams;
  const habitat = isHabitat(query.habitat) ? query.habitat : "shoals";
  const inviter = typeof query.spore === "string" && /^[A-Za-z0-9_-]{32}$/.test(query.spore)
    ? await (await getStore()).inviter(query.spore) : undefined;
  return <Wild initialHabitat={habitat} inviter={inviter} direct={isHabitat(query.habitat)} requireEntry={publicMode()} />;
}
