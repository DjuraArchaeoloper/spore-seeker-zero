import { notFound } from "next/navigation";
import { getStore } from "../../../lib/server/store";
import { handleOf } from "../../../lib/server/auth";
import { DiscoveryRow, Pagination, SpeciesTile } from "../../Shell";
import { Share } from "../../Share";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ handle: string }>; searchParams: Promise<{ page?: string }> };
const LIMIT = 24;

export async function generateMetadata({ params }: Props) {
  const { handle } = await params;
  return { title: handleOf(handle) ? `@${handle}’s field log` : "Explorer" };
}

export default async function ExplorerPage({ params, searchParams }: Props) {
  const [{ handle }, query] = await Promise.all([params, searchParams]);
  if (!handleOf(handle)) notFound();
  const page = /^\d{1,5}$/.test(query.page ?? "") ? Math.max(1, Number(query.page)) : 1;
  const profile = getStore().profile(handle, LIMIT + 1, (page - 1) * LIMIT);
  if (!profile) notFound();
  return <main className="wrap registry">
    <div className="page-head">
      <div><p className="kicker mono">Public field log</p><h1>@{profile.handle}<span>.</span></h1><p>Verified specimens and the discoveries that grew from this expedition.</p></div>
      <div className="actions">
        <Share label="Copy spore invitation" path={`/?spore=${profile.invite}`} />
        <a className="quiet-link" href={`/?spore=${profile.invite}`}>Follow this spore</a>
      </div>
    </div>
    <section aria-labelledby="field-collected">
      <h2 id="field-collected">Collected species</h2>
      {profile.collection.length ? <div className="species-grid">{profile.collection.slice(0, LIMIT).map(({ detail, first }) =>
        <SpeciesTile detail={detail} first={first} key={detail.species.mint} />)}</div>
        : <p className="note">No specimens collected yet.</p>}
      <Pagination path={`/explorers/${handle}`} page={page} more={profile.collection.length > LIMIT} />
    </section>
    <section className="history" aria-labelledby="spore-trail">
      <p className="kicker mono">Exploration lineage</p><h2 id="spore-trail">Spore trail</h2>
      <p className="note">When an invited explorer scans a species, their find branches from this trail.</p>
      {profile.trail.length ? <ul className="history-list">{profile.trail.map((record, index) =>
        <DiscoveryRow record={record} name={record.name} key={index} />)}</ul>
        : <p className="note">The trail is waiting for its first branch.</p>}
    </section>
  </main>;
}
