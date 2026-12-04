"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { rarity, type CollectionItem, type Explorer } from "../../lib/ecosystem";
import { POLICY_VERSION } from "../../lib/policy";
import { COLLECTION_KEY, readCollection, type Collected } from "../../lib/species";
import { expedition, invitationFromLocation } from "../client";
import { Icon } from "../Icons";
import { Share } from "../Share";
import { SpeciesTile } from "../Shell";
import { Portrait, Thumbnail } from "../Specimen";
import { describe } from "../dive/anatomy";

import type { Progress } from "../../lib/play";
import { ExpeditionProgress, RankStrip } from "./Progress";
import { Watch } from "./Watch";
import { habitatArt } from "../world";
import { SpecimenCode, SpecimenEdition } from "../SpecimenEdition";

type FieldLogData = { progress: Progress; explorer: Explorer | null; collection: CollectionItem[]; more: boolean; firstCatchRequired: boolean };

export function FieldLog() {
  const [data, setData] = useState<FieldLogData | null>(null);
  const [legacy, setLegacy] = useState<Collected[]>([]);
  const [mode, setMode] = useState<"register" | "login">("register");
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const accountEntry = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    try { setLegacy(readCollection(localStorage.getItem(COLLECTION_KEY))); } catch { /* storage may be blocked */ }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/explorer?page=${page}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result = await response.json() as FieldLogData;
        if (!controller.signal.aborted) setData(result);
      } catch {
        if (!controller.signal.aborted) setError("The journal couldn’t be opened.");
      }
    }
    void load();
    return () => controller.abort();
  }, [page, attempt]);

  const showAccount = Boolean(data && !data.explorer?.handle);
  useEffect(() => {
    if (!showAccount) return;
    function openFromLink() {
      if (window.location.hash === "#explorer-account" && accountEntry.current) {
        accountEntry.current.open = true;
        accountEntry.current.scrollIntoView({ block: "start" });
      }
    }
    openFromLink();
    window.addEventListener("hashchange", openFromLink);
    return () => window.removeEventListener("hashchange", openFromLink);
  }, [showAccount]);

  async function account(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    const form = new FormData(event.currentTarget);
    setWorking(true);
    setError("");
    try {
      await expedition({ action: mode, handle: form.get("handle"), password: form.get("password"), policy: form.has("terms") ? POLICY_VERSION : undefined, invite: invitationFromLocation() });
      setData(null);
      setPage(1);
      setAttempt((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not open the expedition.");
    } finally { setWorking(false); }
  }

  async function logout() {
    setWorking(true);
    setError("");
    try {
      await expedition({ action: "logout" });
      setData(null);
      setPage(1);
      setMode("login");
      setAttempt((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not sign out.");
    } finally { setWorking(false); }
  }

  const explorer = data?.explorer;
  const needsFirstCatch = Boolean(data?.firstCatchRequired && !data.progress.total && mode === "register");
  const latest = data?.collection[0];
  const featured = page === 1 && latest ? latest : null;
  const featuredForm = featured ? describe(featured.detail.species.mint) : null;
  const newReading = featured?.detail.observation && Date.parse(featured.detail.observation.observedAt) > Date.parse(featured.collectedAt);
  const featuredEdition = featured?.first ? "first" : rarity(featured?.detail.observation?.transactions24h ?? null) === "Elusive" ? "elusive" : "standard";
  const specimens = data?.collection.slice(featured ? 1 : 0) ?? [];
  return <main className="wrap registry journal">
    <div className="page-head journal-heading">
      <div className="cabinet-title"><h1>My collection</h1>
        {data && <p className="cabinet-count"><Icon name="journal" size={16} /><b>{data.progress.total}</b> {data.progress.total === 1 ? "creature" : "creatures"} collected{explorer?.handle && <span>· @{explorer.handle}</span>}</p>}
      </div>
      <div className="actions cabinet-actions"><Link href="/sanctuary" className="secondary"><Icon name="leaf" size={17} /> My Sanctuary</Link>
        <Link href="/" className="primary"><Icon name="current" size={17} /> Catch another</Link></div>
    </div>
    {error && <div className="journal-error" role="alert"><span>{error}</span>
      {!data && <button className="secondary" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Try again</button>}
    </div>}
    {data && <nav className="journal-index" aria-label="Journal sections">
      <a href="#specimens">My creatures</a><Link href="/species">Find the missing</Link><a href="#milestones">Achievements</a>
      {data.progress.total > 0 && <a href="#changes">Living record</a>}
      <Link href="/species?filter=missing">Find missing species <Icon name="right" size={15} /></Link>
    </nav>}
    <section id="specimens" className="collection-section journal-collection" aria-labelledby="verified-finds">
      <h2 className="sr-only" id="verified-finds">Your creatures</h2>
      <div className="specimen-drawer" data-featured={Boolean(featured && featuredForm)}>
      {featured && featuredForm && <article className="journal-feature" data-family={featuredForm.family} data-first={featured.first} data-edition={featuredEdition}>
        <div className="journal-feature-art">
          <img className="sleeve-scene" src={habitatArt("deep", "chart")} alt="" />
          <span className="sleeve-aperture" aria-hidden="true" />
          <Portrait encounter={featuredForm} label={featured.detail.species.name + " organism"} observation={featured.detail.observation} />
        </div>
        <div className="journal-feature-copy">
          <SpecimenEdition edition={featuredEdition} label={featuredEdition === "standard" ? "Latest addition" : undefined} />
          <h3 dir="auto">{featured.detail.species.name}</h3>
          <p dir="auto">{featured.detail.species.symbol} · {featuredForm.shape}{newReading ? " · New reading" : ""}</p>
          <div className="featured-tail"><Link className="secondary" href={`/species/${featured.detail.species.mint}`}>View specimen <Icon name="forward" size={17} /></Link>
            <SpecimenCode mint={featured.detail.species.mint} />
          </div>
        </div>
      </article>}
      {specimens.length > 0 && <div className="species-grid">{specimens.map(({ detail, first, collectedAt }) =>
        <SpeciesTile detail={detail} first={first} collectedAt={collectedAt} key={detail.species.mint} />)}</div>}
      </div>
      {data && data.collection.length === 0 && <div className="empty first-page">
        <span className="finder-medal"><Icon name="collection" size={31} /></span>
        <h3>Your first creature awaits</h3>
        <Link href="/" className="primary">Catch your first creature <Icon name="right" size={16} /></Link>
      </div>}
      {!data && !error && <div className="empty journal-loading" role="status"><i className="sonar" aria-hidden="true" /> Opening your journal…</div>}
      {data && (page > 1 || data.more) && <div className="pagination">
        {page > 1 && <button className="secondary" onClick={() => setPage(page - 1)}>Previous page</button>}
        {data.more && <button className="secondary" onClick={() => setPage(page + 1)}>Next page</button>}
      </div>}
    </section>
    {data && <><RankStrip record={data.progress} /><ExpeditionProgress record={data.progress} /></>}
    {data && data.progress.total > 0 && <Watch total={data.progress.total} revision={attempt} />}
    {data && (explorer?.handle ? (
      <section className="journal-expedition" id="explorer-account">
        <div><p className="overline">From your expedition</p><h2>Send a spore</h2><p>Invite a friend. Their discoveries become part of your shared trail.</p></div>
        <div className="actions">
          {explorer.invite && <Share label="Share a spore" path={`/?spore=${explorer.invite}`} />}
          <Link className="quiet-link" href={`/explorers/${explorer.handle}`}>Open public expedition <Icon name="right" size={15} /></Link>
          <button className="text-button" disabled={working} onClick={() => void logout()}>Sign out</button>
        </div>
      </section>
    ) : (
      <details ref={accountEntry} className="journal-account" id="explorer-account">
        <summary><Icon name="brand" size={20} /> Make this expedition yours <span>Keep your guest finds and invite friends</span></summary>
        <div className="account-panel">
          <div><h2>{mode === "register" ? "Name your expedition" : "Return to an expedition"}</h2>
            <p>{mode === "register" ? "Capture your first specimen to name your expedition. Your handle, discoveries, collection, and standings are public once named." : "Sign in to open your existing account. To keep this guest journal, create an account for it."}</p>
          </div>
          {needsFirstCatch ? <div className="actions">
            <Link className="primary" href="/">Find a creature</Link>
            <button className="text-button" onClick={() => setMode("login")}>Sign in instead</button>
          </div> : <form onSubmit={account} className="account-form">
            <label>Explorer handle<input name="handle" autoComplete="username" required minLength={3} maxLength={24} autoCapitalize="none" /></label>
            <label>Passphrase<input name="password" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={12} maxLength={128} /></label>
            {mode === "register" && <label className="account-terms"><input type="checkbox" name="terms" required />
              <span>I accept the <Link target="_blank" href="/policies">player terms and privacy notice</Link>.</span></label>}
            <div className="actions"><button className="primary" disabled={working}>{working ? "Opening…" : mode === "register" ? "Create explorer account" : "Sign in"}</button>
              <button type="button" className="text-button" disabled={working} onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>
                {mode === "register" ? "Sign in instead" : "Create an account instead"}
              </button>
            </div>
          </form>}
        </div>
      </details>
    ))}
    {legacy.length > 0 && <section className="legacy" aria-labelledby="legacy-title">
      <p className="overline">First Contact archive</p><h2 id="legacy-title">Local finds</h2>
      <p className="note">These original finds are saved in this browser, without a verified discovery claim.</p>
      <ul>{legacy.map(({ species }) => <li key={species.mint}><Thumbnail encounter={describe(species.mint)} /><span dir="auto">{species.name}</span></li>)}</ul>
    </section>}
    <p className="note ownership">Your journal records species. It does not confer ownership of tokens.</p>
  </main>;
}
