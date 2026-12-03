import Link from "next/link";
import { COINGECKO_ATTRIBUTION_URL } from "@spore/shared/habitat";
import type { CatalogueSpecies, Discovery } from "../lib/ecosystem";
import { HABITATS, rarity } from "../lib/ecosystem";
import { Icon } from "./Icons";
import { describe, Thumbnail } from "./Specimen";

export function Topbar() {
  return <header className="topbar"><div className="wrap masthead">
    <Link className="brand" href="/" aria-label="SPØR WILD home">
      <Icon name="brand" size={24} /><b>SPØR<span>/</span>WILD</b>
    </Link>
    <nav aria-label="Main navigation">
      <Link href="/">Explore</Link>
      <Link href="/species">Catalogue</Link>
      <Link href="/collection"><Icon name="collection" size={16} /> Field log</Link>
    </nav>
  </div></header>;
}

export function Footer() {
  return <footer className="wrap footer mono"><span>SPØR WILD / THE LIVING ECOSYSTEM</span>
    <a href={COINGECKO_ATTRIBUTION_URL} target="_blank" rel="noreferrer">Data by CoinGecko <Icon name="external" size={13} /></a>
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
      {record.first && <small className="first-mark">First contact</small>}
    </span>
    <span>{HABITATS[record.habitat].name}</span><time dateTime={record.discoveredAt}>{when(record.discoveredAt)}</time>
  </li>;
}

export function SpeciesTile({ detail, first = false }: { detail: CatalogueSpecies; first?: boolean }) {
  const { species, observation } = detail;
  return <Link className="species-tile" href={`/species/${species.mint}`}>
    <span className="tile-art"><Thumbnail encounter={describe(species.mint)} sizes="(max-width: 650px) 42vw, 250px" /></span>
    <span className="tile-text">
      <span className="mono">{first ? "First contact" : rarity(observation?.transactions24h ?? null)}</span>
      <strong dir="auto">{species.name}</strong><span dir="auto">${species.symbol}</span>
    </span>
  </Link>;
}

export function Pagination({ path, page, more }: { path: string; page: number; more: boolean }) {
  if (page <= 1 && !more) return null;
  return <nav className="pagination" aria-label="Result pages">
    {page > 1 && <Link href={`${path}?page=${page - 1}`}>Previous page</Link>}
    {more && <Link href={`${path}?page=${page + 1}`}>Next page</Link>}
  </nav>;
}
