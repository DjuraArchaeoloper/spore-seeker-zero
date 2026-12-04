import Link from "next/link";
import { cookies } from "next/headers";
import { EXPLORER_COOKIE, getStore } from "../../lib/server/store";
import { Pagination } from "../Shell";
import { Guide } from "./Guide";
import { Icon } from "../Icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Field Guide" };
const LIMIT = 24;

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const { page: raw = "", q } = await searchParams;
  const page = /^\d{1,5}$/.test(raw) ? Math.max(1, Number(raw)) : 1;
  const search = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const store = getStore();
  const items = store.browse(LIMIT + 1, (page - 1) * LIMIT, search);
  const token = (await cookies()).get(EXPLORER_COOKIE)?.value;
  const explorer = store.actor(token, Date.now());
  const progress = store.guideProgress(explorer?.id, items.slice(0, LIMIT).map(({ species }) => species.mint));
  return <main className="wrap registry guide">
    <div className="page-head guide-heading">
      <div><p className="overline"><Icon name="map" size={16} /> Species archive</p><h1>Field <em>Guide</em></h1>
      </div>
      <div className="guide-controls">
        <div className="guide-progress"><span><b>{progress.collected}</b> / {progress.total} recorded in your journal</span>
          {progress.total > 0 && <progress value={progress.collected} max={progress.total} aria-label="Species collected" />}
        </div>
        <form action="/species" className="guide-search" role="search">
          <label className="sr-only" htmlFor="guide-query">Find a species</label>
          <input id="guide-query" name="q" type="search" placeholder="Search by name or symbol" defaultValue={search} maxLength={80} />
          <button aria-label="Search species"><Icon name="crosshair" size={20} /></button>
        </form>
      </div>
    </div>
    {search && <p className="search-result">Field plates matching “{search}” <Link href="/species">Clear search</Link></p>}
    {items.length ? <Guide items={items.slice(0, LIMIT)} marked={progress.marked} key={`${search}:${page}`} />
      : <div className="empty"><h2>{search ? "No matching species" : "A new field guide"}</h2><Link className="secondary" href={search ? "/species" : "/"}>{search ? "See all species" : "Explore the Wilds"}</Link></div>}
    <Pagination path="/species" page={page} more={items.length > LIMIT} search={search} />
  </main>;
}
