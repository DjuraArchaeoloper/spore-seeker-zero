import Link from "next/link";
import { notFound } from "next/navigation";
import { sharingMetadata } from "../../../../lib/server/metadata";
import { getStore } from "../../../../lib/server/store";
import { handleOf } from "../../../../lib/server/auth";
import { Icon } from "../../../Icons";
import { Share } from "../../../Share";
import { SanctuaryHabitat } from "../../../sanctuary/Habitat";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  if (!handleOf(handle) || !await (await getStore()).publicSanctuary(handle)) return { title: "Explorer Sanctuary", robots: { index: false } };
  return sharingMetadata(`/explorers/${handle}/sanctuary`, `@${handle}’s Sanctuary`, "Visit a living habitat of collected species in SPØR WILD.", true);
}

export default async function PublicSanctuary({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  if (!handleOf(handle)) notFound();
  const sanctuary = await (await getStore()).publicSanctuary(handle);
  if (!sanctuary) notFound();
  return <main className="wrap registry sanctuary">
    <Link className="quiet-link back-link" href={`/explorers/${handle}`}><Icon name="left" size={16} /> @{handle}’s expedition</Link>
    <div className="page-head sanctuary-head">
      <div><p className="overline"><Icon name="leaf" size={16} /> @{handle}’s shared habitat</p><h1>Sanctuary</h1></div>
      <Share label="Share sanctuary" path={`/explorers/${handle}/sanctuary`} />
    </div>
    <SanctuaryHabitat sanctuary={sanctuary} />
    <Link className="secondary" href="/sanctuary">Open my sanctuary <Icon name="right" size={17} /></Link>
  </main>;
}
