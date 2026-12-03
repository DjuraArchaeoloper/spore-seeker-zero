import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isCanonicalSolanaAddress } from "@spore/shared/habitat";
import { creatureLayers } from "../../../../web/app/symbiosis/creatureLayers";
import { RARITY_RULE } from "../../../lib/ecosystem";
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
  const description = `Meet ${name}, a living Solana species in SPØR WILD.`;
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
  return <main className="wrap registry">
    <Link className="quiet-link back-link" href="/species"><Icon name="left" size={16} /> Species catalogue</Link>
    <div className="page-head specimen-head">
      <div><p className="kicker mono">SOLANA SPECIES</p>
        <h1 dir="auto">{species.name}<span>.</span></h1>
        <p className="token-symbol" dir="auto">${species.symbol}</p>
      </div>
      <Share label="Copy species link" path={`/species/${mint}`} />
    </div>
    <Evolution detail={detail} initial={store.evolution(mint)} />
    <section className="registry-panel" aria-labelledby="registry-data">
      <div>
        <p className="kicker mono">Provenance</p><h2 id="registry-data">Species record</h2>
        <a className="mint-link" href={`https://solscan.io/token/${mint}`} target="_blank" rel="noreferrer">{mint} <Icon name="external" size={14} /></a>
        <p className="note">{RARITY_RULE} It does not measure investment quality.</p>
      </div>
      <div className="first-card">
        <p className="kicker mono">First contact</p>
        {first ? <><h3><DiscoveryCredit record={first} /></h3><time dateTime={first.discoveredAt}>{when(first.discoveredAt)}</time></>
          : <p>No explorer has verified a discovery yet.</p>}
      </div>
    </section>
    <section className="history" aria-labelledby="history-title">
      <h2 id="history-title">Discovery history</h2>
      {history.length ? <ul className="history-list">{history.slice(0, LIMIT).map((record, index) => <DiscoveryRow record={record} key={index} />)}</ul>
        : <p className="note">Verified encounters will appear here.</p>}
      <Pagination path={`/species/${mint}`} page={page} more={history.length > LIMIT} />
    </section>
  </main>;
}
