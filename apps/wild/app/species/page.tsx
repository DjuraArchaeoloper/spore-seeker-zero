import Link from "next/link";
import { getStore } from "../../lib/server/store";
import { Pagination, SpeciesTile } from "../Shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Species catalogue" };
const LIMIT = 24;

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const raw = (await searchParams).page ?? "";
  const page = /^\d{1,5}$/.test(raw) ? Math.max(1, Number(raw)) : 1;
  const items = getStore().browse(LIMIT + 1, (page - 1) * LIMIT);
  return <main className="wrap registry">
    <div className="page-head"><div>
      <p className="kicker mono">The shared registry</p><h1>Species catalogue<span>.</span></h1>
      <p>Solana species recorded across the habitats of WILD.</p>
    </div></div>
    {items.length ? <div className="species-grid">{items.slice(0, LIMIT).map((item) => <SpeciesTile key={item.species.mint} detail={item} />)}</div>
      : <div className="empty"><h2>No species in this view</h2><Link className="secondary" href="/">Explore the atlas</Link></div>}
    <Pagination path="/species" page={page} more={items.length > LIMIT} />
  </main>;
}
