import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isCanonicalSolanaAddress } from "@spore/shared/habitat";
import { creatureLayers } from "../../../../web/app/symbiosis/creatureLayers";
import { HABITATS, RARITY_RULE } from "../../../lib/ecosystem";
import { getStore } from "../../../lib/server/store";
import { DiscoveryCredit, DiscoveryRow, Pagination, when } from "../../Shell";
import { Evolution } from "../../Evolution";
import { Share } from "../../Share";
import { describe } from "../../Specimen";
import { Icon } from "../../Icons";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ mint: string }>; searchParams: Promise<{ page?: string }> };
const LIMIT = 24;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { mint } = await params;
  if (!isCanonicalSolanaAddress(mint)) return {};
  const detail = getStore().species(mint);
  if (!detail) return {};
  const name = detail.species.name;
  const description = `Meet ${name}, a living species in SPØR WILD.`;
  const origin = process.env.WILD_PUBLIC_ORIGIN;
  const art = creatureLayers[describe(mint).family].body.src;
  return { title: name, description, openGraph: {
    title: `${name} · SPØR WILD`, description,
    ...(origin ? { url: new URL(`/species/${mint}`, origin), images: [new URL(art, origin)] } : {}),
  } };
}

export default async function SpeciesPage({ params, searchParams }: Props) {
  const [{ mint }, query] = await Promise.all([params, searchParams]);
  if (!isCanonicalSolanaAddress(mint)) notFound();
  const store = getStore();
  const detail = store.species(mint);
  if (!detail) notFound();
  const page = /^\d{1,5}$/.test(query.page ?? "") ? Math.max(1, Number(query.page)) : 1;
  const history = store.history(mint, LIMIT + 1, (page - 1) * LIMIT);
  const first = store.first(mint);
  const { species } = detail;
  return <main className="wrap registry creature-page">
    <Link className="quiet-link back-link" href="/species"><Icon name="left" size={16} /> Back to the Field Guide</Link>
    <div className="page-head specimen-head">
      <div><p className="overline">Living field plate</p><h1 dir="auto">{species.name}</h1>
        <p dir="auto">{species.symbol}{first ? ` · ${HABITATS[first.habitat].name}` : ""}</p>
      </div>
      <Share label="Share this species" path={`/species/${mint}`} />
    </div>
    <Evolution detail={detail} initial={store.evolution(mint)} habitat={first?.habitat ?? "reef"} />
    <section className="discovery-banner" aria-labelledby="finder-title">
      <span className="finder-medal"><Icon name="brand" size={42} /></span>
      <div><p className="overline">First contact</p><h2 id="finder-title">{first ? <DiscoveryCredit record={first} /> : "Waiting to be found"}</h2>
        {first && <p>{HABITATS[first.habitat].name} <span>·</span> <time dateTime={first.discoveredAt}>{when(first.discoveredAt)}</time></p>}
      </div>
    </section>
    <section className="history" aria-labelledby="history-title">
      <h2 id="history-title">Discovery history</h2>
      {history.length ? <ul className="history-list">{history.slice(0, LIMIT).map((record, index) => <DiscoveryRow record={record} key={index} />)}</ul>
        : <p className="note">Verified encounters will appear here.</p>}
      <Pagination path={`/species/${mint}`} page={page} more={history.length > LIMIT} />
    </section>
    <details className="species-provenance">
      <summary>Species provenance and rarity</summary>
      <p className="note">{RARITY_RULE} It does not measure investment quality.</p>
      <a className="mint-link" href={`https://solscan.io/token/${mint}`} target="_blank" rel="noreferrer">{mint} <Icon name="external" size={14} /></a>
    </details>
  </main>;
}
