import Link from "next/link";
import { COINGECKO_ATTRIBUTION_URL } from "@spore/shared/habitat";
import type { CatalogueSpecies, Discovery } from "../lib/ecosystem";
import { HABITATS, rarity } from "../lib/ecosystem";
import { Icon } from "./Icons";
import { Thumbnail } from "./Specimen";
import { describe } from "./dive/anatomy";
import { GameNav } from "./GameNav";
import { SporeSeal, Wordmark } from "./Wordmark";

export function Topbar() {
  return <header className="topbar"><div className="wrap masthead">
    <Link className="brand" href="/" aria-label="SPØR WILD home">
      <SporeSeal size={33} /><Wordmark />
    </Link>
    <GameNav />
  </div></header>;
}

export function Footer() {
  return <footer className="wrap footer"><Link className="brand" href="/" aria-label="SPØR WILD home"><Wordmark /></Link>
    <div><Link href="/policies">Terms and privacy</Link>
      <a href={COINGECKO_ATTRIBUTION_URL} target="_blank" rel="noreferrer">Data provided by CoinGecko <Icon name="external" size={13} /></a></div>
  </footer>;
}

export const when = (value: string) => new Intl.DateTimeFormat("en", {
  dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
}).format(new Date(value)) + " UTC";

export function DiscoveryCredit({ record }: { record: Discovery }) {
  return record.handle
    ? <Link href={`/explorers/${record.handle}`}>@{record.handle}</Link> : <span>Guest explorer</span>;
}

export function DiscoveryRow({ record, name }: { record: Discovery; name?: string }) {
  return <li className="history-row">
    <span>
      {name && <Link className="trail-species" href={`/species/${record.mint}`}>{name}</Link>}
      <DiscoveryCredit record={record} />
      {record.first && <small className="first-mark">First finder</small>}
    </span>
    <span>{HABITATS[record.habitat].name}</span><time dateTime={record.discoveredAt}>{when(record.discoveredAt)}</time>
  </li>;
}

export function SpeciesTile({ detail, first = false, collectedAt }: {
  detail: CatalogueSpecies; first?: boolean; collectedAt?: string;
}) {
  const { species, observation } = detail;
  const encounter = describe(species.mint);
  const classification = rarity(observation?.transactions24h ?? null);
  const edition = first ? "first" : classification === "Elusive" ? "elusive" : "standard";
  const hasReading = collectedAt && observation && Date.parse(observation.observedAt) > Date.parse(collectedAt);
  return <Link className="species-tile" data-family={encounter.family} data-first={first} data-edition={edition} href={`/species/${species.mint}`}>
    <span className="tile-art"><Thumbnail encounter={encounter} />
      {edition !== "standard" && <span className="tile-seal"><Icon name={first ? "brand" : "radar"} size={15} /></span>}
      {hasReading && <span className="tile-reading"><i /> New reading</span>}
    </span>
    <span className="tile-text">
      <span className="mono">{first ? "First finder" : classification}{encounter.iridescent ? " · Iridescent" : ""}</span>
      <strong dir="auto">{species.name}</strong><span dir="auto">{species.symbol}</span>
    </span>
  </Link>;
}

export function Pagination({ path, page, more, search, filter }: { path: string; page: number; more: boolean; search?: string; filter?: string }) {
  if (page <= 1 && !more) return null;
  const target = (index: number) => {
    const params = new URLSearchParams({ page: String(index) });
    if (search) params.set("q", search);
    if (filter) params.set("filter", filter);
    return `${path}?${params}`;
  };
  return <nav className="pagination" aria-label="Result pages">
    {page > 1 && <Link href={target(page - 1)}><Icon name="left" size={14} /> Previous page</Link>}
    {more && <Link href={target(page + 1)}>Next page <Icon name="right" size={14} /></Link>}
  </nav>;
}
