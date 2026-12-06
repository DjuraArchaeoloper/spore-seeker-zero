import Link from "next/link";
import { cookies } from "next/headers";
import { getStore } from "../../lib/server/store";
import { sessionCookie } from "../../lib/server/security";
import { Pagination } from "../Shell";
import { Guide } from "./Guide";
import { Icon } from "../Icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Find the missing" };
const LIMIT = 24;

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ page?: string; q?: string; filter?: string }> }) {
  const { page: raw = "", q, filter } = await searchParams;
  const page = /^\d{1,5}$/.test(raw) ? Math.max(1, Number(raw)) : 1;
  const search = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const store = await getStore();
  const token = sessionCookie(await cookies());
  const explorer = await store.actor(token, Date.now());
  const missing = filter === "missing";
  const items = await store.browse(LIMIT + 1, (page - 1) * LIMIT, search, missing ? explorer?.id : undefined);
  const progress = await store.guideProgress(explorer?.id, items.slice(0, LIMIT).map(({ species }) => species.mint));
  return <main className="wrap registry guide">
    <div className="page-head guide-heading">
      <div className="cabinet-title"><h1>Find the missing</h1>
        <div className="guide-progress"><span><b>{progress.collected}</b> / {progress.total} in your collection</span>
          {progress.total > 0 && <progress value={progress.collected} max={progress.total} aria-label="Species collected" />}
        </div>
      </div>
      <div className="guide-controls">
        <form action="/species" className="guide-search" role="search">
          {missing && <input name="filter" type="hidden" value="missing" />}
          <label className="sr-only" htmlFor="guide-query">Find a species</label>
          <input id="guide-query" name="q" type="search" placeholder="Name or symbol" defaultValue={search} maxLength={80} />
          <button aria-label="Search species"><Icon name="crosshair" size={20} /></button>
        </form>
      </div>
    </div>
    <nav className="guide-modes" aria-label="Creature guide view">
      <Link href={search ? `/species?q=${encodeURIComponent(search)}` : "/species"} aria-current={!missing ? "page" : undefined}>All species</Link>
      <Link href={`/species?filter=missing${search ? "&q=" + encodeURIComponent(search) : ""}`} aria-current={missing ? "page" : undefined}>Missing from your collection</Link>
    </nav>
    {search && <p className="search-result">Field plates matching “{search}” <Link href={missing ? "/species?filter=missing" : "/species"}>Clear search</Link></p>}
    {items.length ? <Guide items={items.slice(0, LIMIT)} marked={progress.marked} key={`${search}:${page}:${missing}`} />
      : <div className="empty"><h2>{search ? "No matching species" : missing ? "Every known species recorded" : "A new field guide"}</h2><Link className="secondary" href={search || missing ? "/species" : "/"}>{search || missing ? "See all species" : "Explore the Wilds"}</Link></div>}
    <Pagination path="/species" page={page} more={items.length > LIMIT} search={search} filter={missing ? "missing" : undefined} />
  </main>;
}
