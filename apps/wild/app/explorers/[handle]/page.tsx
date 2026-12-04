import Link from "next/link";
import { explorerRank } from "../../../lib/living";
import { notFound } from "next/navigation";
import { sharingMetadata } from "../../../lib/server/metadata";
import { getStore } from "../../../lib/server/store";
import { handleOf } from "../../../lib/server/auth";
import { DiscoveryRow, Pagination, SpeciesTile } from "../../Shell";
import { Share } from "../../Share";
import { Icon } from "../../Icons";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ handle: string }>; searchParams: Promise<{ page?: string }> };
const LIMIT = 24;

export async function generateMetadata({ params }: Props) {
  const { handle } = await params;
  if (!handleOf(handle) || !getStore().profile(handle, 1, 0)) return { title: "Expedition", robots: { index: false } };
  return sharingMetadata(`/explorers/${handle}`, `@${handle}’s Expedition`, "Follow this explorer’s discoveries and shared spore trail in SPØR WILD.", true);
}

export default async function ExplorerPage({ params, searchParams }: Props) {
  const [{ handle }, query] = await Promise.all([params, searchParams]);
  if (!handleOf(handle)) notFound();
  const page = /^\d{1,5}$/.test(query.page ?? "") ? Math.max(1, Number(query.page)) : 1;
  const profile = getStore().profile(handle, LIMIT + 1, (page - 1) * LIMIT);
  if (!profile) notFound();
  return <main className="wrap registry expedition-page">
    <section className="expedition-banner">
      <div className="expedition-inscription">
        <p className="overline"><Icon name="brand" size={16} /> A shared expedition</p>
        <h1>@{profile.handle}</h1>
        <p className="public-rank"><Icon name="laurel" size={17} /> {explorerRank(profile.progress).name}</p>
        <p>Carry this explorer’s spore into the Wilds. What you find can become part of their story.</p>
        <div className="actions">
          <a className="primary" href={`/?spore=${profile.invite}`}><Icon name="radar" size={18} /> Follow this spore</a>
          {profile.hasSanctuary && <Link className="secondary" href={`/explorers/${handle}/sanctuary`}><Icon name="leaf" size={17} /> Visit sanctuary</Link>}
          <Share label="Share invitation" path={`/?spore=${profile.invite}`} />
        </div>
      </div>
    </section>
    <section className="expedition-trail history" aria-labelledby="spore-trail">
      <p className="overline">What grew from here</p><h2 id="spore-trail">Spore trail</h2>
      {profile.trail.length ? <ul className="history-list lineage-list">{profile.trail.map((record, index) =>
        <DiscoveryRow record={record} name={record.name} key={index} />)}</ul>
        : <p className="note">This trail is waiting for its first branch.</p>}
    </section>
    <section aria-labelledby="field-collected" className="collection-section">
      <div className="section-line"><h2 id="field-collected">Collected species</h2></div>
      {profile.collection.length ? <div className="species-grid">{profile.collection.slice(0, LIMIT).map(({ detail, first }) =>
        <SpeciesTile detail={detail} first={first} key={detail.species.mint} />)}</div>
        : <p className="note">The journal is still empty.</p>}
      <Pagination path={`/explorers/${handle}`} page={page} more={profile.collection.length > LIMIT} />
    </section>
  </main>;
}
