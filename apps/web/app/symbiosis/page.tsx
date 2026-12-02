import type { Metadata } from "next";
import Link from "next/link";
import type { ObservatoryOrganism, ObservatoryResponse } from "@spore/shared";
import { SpecimenPlate } from "./SpecimenPlate";
import styles from "./observatory.module.css";

export const metadata: Metadata = {
  title: "Symbiosis Observatory · SPØR",
  description: "Explore the Solana habitats and bloodlines of finalized SPØR organisms.",
};

const PRODUCTION_API = "https://api.sporseekerzero.fun";

async function loadObservatory(specimen: string | null) {
  try {
    const origin = new URL(process.env.SPORE_OBSERVATORY_API_ORIGIN?.trim() || PRODUCTION_API);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
    if ((origin.protocol !== "https:" && !(loopback && origin.protocol === "http:")) ||
      origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) return null;

    const endpoint = new URL("/api/habitats", origin);
    if (specimen) endpoint.searchParams.set("specimen", specimen);
    const response = await fetch(endpoint, {
      signal: AbortSignal.timeout(4_000),
      redirect: "error",
      ...(specimen ? { cache: "no-store" as const } : { next: { revalidate: 30 } }),
    });
    if (response.status === 404) return "missing";
    if (!response.ok) return null;
    return await response.json() as ObservatoryResponse;
  } catch {
    return null;
  }
}

export default async function ObservatoryPage({ searchParams }: {
  searchParams: Promise<{ specimen?: string | string[] }>;
}) {
  const { specimen } = await searchParams;
  const valid = specimen === undefined || (typeof specimen === "string" && /^\d{1,20}$/.test(specimen));
  const data = valid ? await loadObservatory(specimen ?? null) : "missing";
  const selected = data && data !== "missing" ? data.selected : null;
  const chain = data && data !== "missing" ? data.chain : null;

  return (
    <main className={styles.observatory}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>SPØR</Link>
        {chain ? <span className={styles.label}>SOLANA {chain.toUpperCase()}</span> : null}
      </header>
      <div className={styles.intro}>
        <h1>Symbiosis</h1>
        <p>Every new organism can discover a Solana pool. Its environment shapes how it moves, glows, and breathes.</p>
      </div>
      {selected ? <SpecimenPlate key={selected.number} specimen={selected} checkedAt={Date.now()} /> : (
        <div className={styles.empty}>
          <h2>{data === "missing" ? "Specimen unavailable" : data ? "No finalized specimens yet" : "Observatory temporarily unavailable"}</h2>
          <Link href="/symbiosis">{data === "missing" ? "Return to the observatory" : "Reload observatory"}</Link>
        </div>
      )}
      {selected && data && data !== "missing" ? (
        <div className={styles.records}>
          <section aria-labelledby="bloodline">
            <h2 id="bloodline">Bloodline</h2>
            {data.parent ? <SpecimenLink specimen={data.parent} relation="Parent" /> : <p>No parent recorded</p>}
            {data.children.length ? data.children.map((child) => (
              <SpecimenLink key={child.number} specimen={child} relation="Offspring" />
            )) : <p>No direct offspring recorded</p>}
          </section>
          <section aria-labelledby="catalogue">
            <h2 id="catalogue">Recent specimens</h2>
            {data.specimens.length ? data.specimens.map((entry) => (
              <SpecimenLink key={entry.number} specimen={entry} current={entry.number === selected.number} />
            )) : <p>New discoveries will appear here.</p>}
          </section>
        </div>
      ) : null}
      <footer className={styles.footer}>
        Solana verifies server-era settlement and hosts each birth certificate. SPØR finalizes the genome and bloodline.
      </footer>
    </main>
  );
}

function SpecimenLink({ specimen, relation, current }: {
  specimen: ObservatoryOrganism;
  relation?: string;
  current?: boolean;
}) {
  return (
    <Link href={`/symbiosis?specimen=${specimen.number}`} prefetch={false}
      aria-current={current ? "page" : undefined} className={styles.specimenLink}>
      <span>{relation ? <small>{relation}</small> : null} #{specimen.number.padStart(6, "0")}</span>
      <span>{specimen.habitat?.state === "assigned" ? specimen.habitat.pool.label : `Gen ${specimen.generation}`}</span>
    </Link>
  );
}
